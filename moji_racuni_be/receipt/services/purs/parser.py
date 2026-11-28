"""
Parser računa sa PURS-a: JSON odgovor (`GET /v/?vl=...` sa `Accept: application/json`) -> dataclass-e.

Preduzeće, prodajno mesto, PFR broj, vreme, ukupan iznos i stavke (naziv, količina, jedinična
cena) se čitaju iz strukturiranih polja JSON-a. PDV oznaka stavke i ukupan porez postoje samo u
žurnalu (tekst računa koji stiže u istom JSON-u), pa se čitaju iz njega:
- oznaka stoji u zagradi posle naziva stavke, npr. "PIVO/KOM  (Ђ)", a red sa cenom ispod;
- stopa oznake je u tabeli poreza istog računa ("Ђ  О-ПДВ  20,00%  48,97").

Funkcije su čiste (bez mreže i baze); greške su ReceiptImportError podklase.
"""
import datetime as dt
import logging
import re
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from moji_racuni_be.transliteration import cyrillic_to_latin
from receipt.models import Item
from receipt.services.local_time import to_local_wall_time

from .exceptions import InvalidReceiptUrl, ReceiptNotAvailable, ReceiptParseError, UnsupportedReceiptType

logger = logging.getLogger(__name__)

Unit = Item.MeasurementUnit

#* Kategorija prodajnog mesta: vrsta računa i vrsta transakcije, kao na PURS stranici računa
RECEIPT_CATEGORY = "Promet\nProdaja"

#* invoiceType / transactionType iz JSON-a (broj ili ime iz PURS API-ja) -> naziv na PURS stranici
INVOICE_TYPES = {0: "Promet", 1: "Predračun", 2: "Kopija", 3: "Obuka", 4: "Avans"}
INVOICE_TYPE_NAMES = {"Normal": 0, "ProForma": 1, "Copy": 2, "Training": 3, "Advance": 4}
TRANSACTION_TYPES = {0: "Prodaja", 1: "Refundacija"}
TRANSACTION_TYPE_NAMES = {"Sale": 0, "Refund": 1}

#* Rezervno mapiranje PDV oznaka kada oznake nema u tabeli poreza računa
FALLBACK_LABEL_RATES = {"Ђ": Decimal(20), "Е": Decimal(10), "А": Decimal(0), "Г": Decimal(0)}
#* Latinična slova koja izgledaju kao ćirilične oznake -> ćirilica
_LABEL_LOOKALIKES = str.maketrans({"A": "А", "E": "Е", "G": "Г", "Đ": "Ђ"})

#* Oznaka jedinice mere (mala slova, latinica, bez tačke na kraju) -> MeasurementUnit
UNIT_ALIASES = {
    "kom": Unit.KOM,
    "pce": Unit.KOM,
    "pcs": Unit.KOM,
    "kg": Unit.KG,
    "l": Unit.L,
    "lit": Unit.L,
    "ltr": Unit.L,
    "kut": Unit.KUT,
    "m": Unit.M,
    "g": Unit.G,
    "gr": Unit.G,
    "ml": Unit.ML,
    "pak": Unit.PAK,
}
#* Jedinica bez zagrade ili kose crte na kraju naziva ("jabuke kg") se prepoznaje samo za ove oznake
_BARE_UNITS = {"kom", "kg", "kut"}

_UNIT_PATTERNS = (
    re.compile(r"(?P<name>.*?)\s*\[\s*(?P<unit>[^\[\]\s]+)\s*\]"),  # "jabuke [kg ]"
    re.compile(r"(?P<name>.*?)\s*\(\s*(?P<unit>[^()\s]+)\s*\)"),  # "jabuke (kg)"
    re.compile(r"(?P<name>.*?)\s*/\s*(?P<unit>[^/\s]+)"),  # "jabuke / kg", "pivo/kom"
)
_BARE_UNIT_PATTERN = re.compile(r"(?P<name>.*\S)\s+(?P<unit>\S+)")
#* Šifra artikla ispred (bar 4 cifre, opciono slovo ispred) ili iza naziva (bar 5 cifara)
_LEADING_CODE = re.compile(r"^[a-z]?\d{4,}(?:\s+-\s+|\s*[-,]\s*|\s+)(?=\S)")
_TRAILING_CODE = re.compile(r"(?<=\S)(?:\s+-\s+|\s*[-,]\s*|\s+)\d{5,}$")

_ITEMS_HEADER = re.compile(r"Назив\s+Цена\s+Кол\.\s+Укупно")
_TAX_HEADER = re.compile(r"Ознака\s+Име\s+Стопа\s+Порез")
_SEPARATOR = re.compile(r"-{10,}")
_AMOUNT = r"-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}"
_QUANTITY = r"-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?"
_PRICE_LINE = re.compile(rf"\s*(?P<price>{_AMOUNT})\s+(?P<quantity>{_QUANTITY})\s+(?P<total>{_AMOUNT})\s*")
_TAX_ROW = re.compile(rf"(?P<label>\S+)\s+.*?\s(?P<rate>\d+(?:,\d+)?)%\s+(?P<amount>{_AMOUNT})")
_TOTAL_VAT_LINE = re.compile(rf"Укупан износ пореза:\s*(?P<amount>{_AMOUNT})")
_LABEL_AT_END = re.compile(r"\((?P<labels>[^()]+)\)\s*$")
_INVOICE_NUMBER = re.compile(r"\S{1,64}")
_TIN = re.compile(r"\d{9}")

MONEY_STEP = Decimal("0.01")
QUANTITY_STEP = Decimal("0.001")
#* Granice kolona (DecimalField max_digits=9): iznos sa 2 decimale, količina sa 3
MAX_MONEY = Decimal("9999999.99")
MAX_QUANTITY = Decimal("999999.999")


@dataclass(frozen=True)
class ParsedCompany:
    tin: int
    name: str


@dataclass(frozen=True)
class ParsedUnit:
    name: str
    address: str
    place: str
    municipality: str
    category: str


@dataclass(frozen=True)
class ParsedItem:
    name: str
    measurement_unit: str
    vat_type: int
    price: Decimal
    quantity: Decimal


@dataclass(frozen=True)
class ParsedReceipt:
    invoice_number: str
    date: dt.datetime
    total_price: Decimal
    total_vat: Decimal
    company: ParsedCompany
    unit: ParsedUnit
    items: tuple[ParsedItem, ...]


def parse_receipt(data):
    """JSON računa (dict, vidi client.fetch_receipt) -> ParsedReceipt."""
    request, result, journal = _receipt_parts(data)
    try:
        _check_receipt_type(request)
        items = request["items"]
        if not isinstance(items, list) or not items:
            raise ReceiptParseError()
        lines = re.split(r"\r?\n", journal)
        vat_types = _item_vat_types(lines, items)
        return ParsedReceipt(
            invoice_number=parse_invoice_number(data),
            date=_parse_sdc_time(result["sdcTime"]),
            total_price=_money(result["totalAmount"]),
            total_vat=_total_vat(lines),
            company=ParsedCompany(tin=_parse_tin(request["taxId"]), name=_title(request["businessName"])),
            unit=ParsedUnit(
                name=_title(request["locationName"]),
                address=_title(request["address"], required=False),
                place=_title(request["city"], required=False),
                municipality=_title(request["administrativeUnit"], required=False),
                category=RECEIPT_CATEGORY,
            ),
            items=tuple(_parse_item(item, vat_type) for item, vat_type in zip(items, vat_types, strict=True)),
        )
    except (KeyError, IndexError, TypeError, ValueError, ArithmeticError) as e:
        logger.warning("Račun sa PURS-a nema očekivanu strukturu", exc_info=True)
        raise ReceiptParseError() from e


def parse_invoice_number(data):
    """PFR broj računa ("Затражио-Потписао-Бројач")."""
    _, result, _ = _receipt_parts(data)
    try:
        invoice_number = result["invoiceNumber"]
    except (KeyError, TypeError) as e:
        raise ReceiptParseError() from e
    if not isinstance(invoice_number, str) or not _INVOICE_NUMBER.fullmatch(invoice_number.strip()):
        raise ReceiptParseError()
    return invoice_number.strip()


def _receipt_parts(data):
    if not isinstance(data, dict) or not {"invoiceRequest", "invoiceResult", "journal"} <= data.keys():
        raise ReceiptParseError()
    if data.get("isValid") is False:
        raise InvalidReceiptUrl("Poreska uprava ovaj račun ne potvrđuje kao validan.")
    request, result, journal = data["invoiceRequest"], data["invoiceResult"], data["journal"]
    #* Polja postoje, ali su prazna: PURS ima link, ali još nema podatke o računu
    if not request or not result or not journal:
        raise ReceiptNotAvailable()
    if not isinstance(request, dict) or not isinstance(result, dict) or not isinstance(journal, str):
        raise ReceiptParseError()
    return request, result, journal


def _check_receipt_type(request):
    invoice_type = _enum_value(request["invoiceType"], INVOICE_TYPE_NAMES)
    transaction_type = _enum_value(request["transactionType"], TRANSACTION_TYPE_NAMES)
    if (invoice_type, transaction_type) == (0, 0):
        return
    if invoice_type in INVOICE_TYPES and transaction_type in TRANSACTION_TYPES:
        kind = f"{INVOICE_TYPES[invoice_type]} – {TRANSACTION_TYPES[transaction_type]}"
        raise UnsupportedReceiptType(f"{UnsupportedReceiptType.default_detail} Ovaj račun je: {kind}.")
    raise UnsupportedReceiptType()


def _enum_value(value, names):
    if isinstance(value, str):
        return names.get(value, value)
    return value


# ----------------------------------------------------------
#  Polja iz JSON-a
# ----------------------------------------------------------

def _title(value, required=True):
    if value is None and not required:
        return ""
    if not isinstance(value, str) or (required and not value.strip()):
        raise ReceiptParseError()
    return cyrillic_to_latin(" ".join(value.split()).title())


def _parse_tin(value):
    tin = str(value).strip()
    if not _TIN.fullmatch(tin):
        raise ReceiptParseError()
    return int(tin)


def _parse_sdc_time(value):
    """sdcTime (ISO 8601, UTC) -> lokalno vreme označeno kao UTC (vidi local_time.py)."""
    if not isinstance(value, str):
        raise ReceiptParseError()
    moment = dt.datetime.fromisoformat(value.strip())
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=dt.timezone.utc)
    return to_local_wall_time(moment)


def _number(value):
    #* JSON broj (Decimal ili int); bool je podklasa int-a, a tekst nije broj
    if isinstance(value, bool) or not isinstance(value, (int, Decimal, float)):
        raise ReceiptParseError()
    number = Decimal(str(value)) if isinstance(value, float) else Decimal(value)
    if not number.is_finite():
        raise ReceiptParseError()
    return number


def _money(value):
    return _bounded(_number(value).quantize(MONEY_STEP, rounding=ROUND_HALF_UP), MAX_MONEY)


def _quantity(value):
    return _bounded(_number(value).quantize(QUANTITY_STEP, rounding=ROUND_HALF_UP), MAX_QUANTITY)


def _bounded(number, limit):
    if abs(number) > limit:
        raise ReceiptParseError()
    return number


# ----------------------------------------------------------
#  Stavke: naziv i jedinica mere
# ----------------------------------------------------------

def _parse_item(item, vat_type):
    if not isinstance(item, dict):
        raise ReceiptParseError()
    quantity = _quantity(item["quantity"])
    name, unit = clean_item_name(item["name"])
    if unit is None:
        #* Jedinica nije navedena u nazivu: ceo broj -> komad, inače roba na meru
        unit = Unit.KOM if quantity == quantity.to_integral_value() else Unit.KG
    return ParsedItem(
        name=name,
        measurement_unit=str(unit),
        vat_type=vat_type,
        price=_money(item["unitPrice"]),
        quantity=quantity,
    )


def clean_item_name(raw_name):
    """
    Naziv stavke -> (naziv malim slovima latinicom, bez jedinice mere i šifre artikla; jedinica ili None).

    Prepoznaje se jedinica na kraju naziva: "[kg ]", "(kom)", "/ kom", "/KOM" i goli "kom", "kg" ili
    "kut" kada ispred nije broj ("brašno 1 kg" je pakovanje, ne jedinica).
    """
    if not isinstance(raw_name, str):
        raise ReceiptParseError()
    full_text = " ".join(cyrillic_to_latin(raw_name.lower()).split())
    text, unit = _split_unit(full_text)
    if not text:
        #* Naziv je samo jedinica mere ("[kg]")
        text, unit = full_text, None
    without_code = _TRAILING_CODE.sub("", _LEADING_CODE.sub("", text, count=1)).strip()
    #* Naziv koji je samo šifra ostaje kakav jeste
    name = without_code or text
    if not name:
        raise ReceiptParseError()
    return name, unit


def _split_unit(text):
    for pattern in _UNIT_PATTERNS:
        match = pattern.fullmatch(text)
        if match and (unit := UNIT_ALIASES.get(match["unit"].rstrip("."))):
            return match["name"].rstrip(" -,/"), unit
    match = _BARE_UNIT_PATTERN.fullmatch(text)
    if match:
        token = match["unit"].rstrip(".")
        if token in _BARE_UNITS and not match["name"][-1].isdigit():
            return match["name"], UNIT_ALIASES[token]
    return text, None


# ----------------------------------------------------------
#  Žurnal: PDV oznake stavki, tabela poreza, ukupan porez
# ----------------------------------------------------------

def _section(lines, header):
    """Redovi između zaglavlja (npr. "Назив Цена Кол. Укупно") i prvog reda od crtica."""
    start = next((i for i, line in enumerate(lines) if header.fullmatch(line.strip())), None)
    if start is None:
        raise ReceiptParseError()
    for end in range(start + 1, len(lines)):
        if _SEPARATOR.fullmatch(lines[end].strip()):
            return lines[start + 1:end]
    raise ReceiptParseError()


def _parse_amount(text):
    """Iznos iz žurnala ("1.234,56") -> Decimal."""
    return Decimal(text.replace(".", "").replace(",", "."))


def _tax_rates(lines):
    """Tabela poreza računa: {oznaka: stopa}; bez tabele {} (važi rezervno mapiranje oznaka)."""
    try:
        rows = _section(lines, _TAX_HEADER)
    except ReceiptParseError:
        return {}
    rates = {}
    for line in rows:
        match = _TAX_ROW.fullmatch(line.strip())
        if match:
            rates[_normalize_label(match["label"])] = _parse_amount(match["rate"])
    return rates


def _total_vat(lines):
    for line in lines:
        match = _TOTAL_VAT_LINE.fullmatch(line.strip())
        if match:
            return _bounded(_parse_amount(match["amount"]), MAX_MONEY)
    #* Bez reda sa ukupnim porezom: zbir tabele poreza
    amounts = [
        _parse_amount(match["amount"])
        for line in _section(lines, _TAX_HEADER)
        if (match := _TAX_ROW.fullmatch(line.strip()))
    ]
    if not amounts:
        raise ReceiptParseError()
    return _bounded(sum(amounts), MAX_MONEY)


def _normalize_label(label):
    return label.strip().upper().translate(_LABEL_LOOKALIKES)


def _journal_item_labels(lines, items):
    """
    PDV oznake stavki iz žurnala, redom kao stavke u JSON-u.

    Stavka u žurnalu je jedan ili više redova naziva (dugačak naziv se lomi na 40 znakova, pa se
    redovi spajaju bez razmaka) i red sa cenom, količinom i ukupnim iznosom. Ukupan iznos svake
    stavke mora da odgovara stavci iz JSON-a na istom mestu.
    """
    blocks = []
    name_lines = []
    for line in _section(lines, _ITEMS_HEADER):
        match = _PRICE_LINE.fullmatch(line)
        if match:
            blocks.append(("".join(name_lines), _parse_amount(match["total"])))
            name_lines = []
        else:
            name_lines.append(line)
    if "".join(name_lines).strip() or len(blocks) != len(items):
        raise ReceiptParseError()

    labels = []
    for (text, total), item in zip(blocks, items):
        match = _LABEL_AT_END.search(text)
        if not match or total != _money(item["totalPrice"]):
            raise ReceiptParseError()
        labels.append([_normalize_label(label) for label in match["labels"].split(",")])
    return labels


def _item_vat_types(lines, items):
    rates = _tax_rates(lines)
    try:
        item_labels = _journal_item_labels(lines, items)
    except ReceiptParseError:
        #* Oznake stavki ne mogu da se pročitaju, ali račun ima samo jednu stopu: ona važi za sve stavke
        if len(set(rates.values())) == 1:
            logger.warning("PDV oznake stavki nisu pročitane; koristi se jedina stopa računa")
            return [_vat_type(next(iter(rates.values())))] * len(items)
        raise
    return [_vat_type(_label_rate(labels, rates)) for labels in item_labels]


def _label_rate(labels, rates):
    resolved = set()
    for label in labels:
        rate = rates.get(label, FALLBACK_LABEL_RATES.get(label))
        if rate is None:
            logger.warning("Nepoznata PDV oznaka stavke: %r", label)
            raise ReceiptParseError()
        resolved.add(rate)
    if len(resolved) != 1:
        raise ReceiptParseError()
    return resolved.pop()


def _vat_type(rate):
    if rate != rate.to_integral_value() or int(rate) not in Item.VatType.values:
        logger.warning("Nepoznata PDV stopa: %s%%", rate)
        raise ReceiptParseError()
    return int(rate)
