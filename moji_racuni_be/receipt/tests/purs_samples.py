"""
Sintetički odgovori PURS-a za testove uvoza računa (izmišljeni podaci, struktura kao kod stvarnog
odgovora na `GET /v/?vl=...` sa `Accept: application/json`).

- purs_receipt(...) -> dict sa float vrednostima (kao json.loads bez parse_float);
- as_client_json(data) -> isti dict kao što ga vraća client.fetch_receipt (decimalni brojevi su Decimal);
- FakeResponse / FakePurs -> zamena za requests.get.
"""
import json
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

RECEIPT_URL = "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g+aWprbA/1234=="
INVOICE_NUMBER = "TESTTEST-TESTTEST-1"
TIN = 999999999

LINE_WIDTH = 40
TAX_NAMES = {"Ђ": ("О-ПДВ", 20), "Е": ("П-ПДВ", 10), "Г": ("Без ПДВ", 0), "А": ("Није у ПДВ", 0)}


@dataclass(frozen=True)
class SampleItem:
    name: str
    quantity: float
    unit_price: float
    label: str

    @property
    def total(self):
        return float((Decimal(str(self.quantity)) * Decimal(str(self.unit_price))).quantize(Decimal("0.01"), ROUND_HALF_UP))


SYNTHETIC_ITEMS = (
    SampleItem("TEST JABUKE  [KG ]", 1.5, 100.0, "Е"),
    #* Dovoljno dugačak naziv da se oznaka "(Ђ)" u žurnalu prelomi u sledeći red
    SampleItem("TEST SOK OD JABUKE I KRUSKE 1L  [kom]", 2, 120.0, "Ђ"),
    SampleItem("TEST KESA / kom", 1, 5.0, "Г"),
    SampleItem("12345 TEST TELEVIZOR", 1, 1000.0, "А"),
    SampleItem("TEST ORASI RINFUZA", 0.25, 800.0, "Ђ"),
    SampleItem("Тест хлеб 500г/КОМ", 1, 65.0, "Е"),
)

#* Očekivani rezultat parsera za SYNTHETIC_ITEMS: (naziv, jedinica, PDV, cena, količina)
SYNTHETIC_EXPECTED_ITEMS = (
    ("test jabuke", "KG", 10, Decimal("100.00"), Decimal("1.500")),
    ("test sok od jabuke i kruske 1l", "KOM", 20, Decimal("120.00"), Decimal("2.000")),
    ("test kesa", "KOM", 0, Decimal("5.00"), Decimal("1.000")),
    ("test televizor", "KOM", 0, Decimal("1000.00"), Decimal("1.000")),
    ("test orasi rinfuza", "KG", 20, Decimal("800.00"), Decimal("0.250")),
    ("test hleb 500g", "KOM", 10, Decimal("65.00"), Decimal("1.000")),
)
SYNTHETIC_TOTAL = Decimal("1660.00")
#* 10%: (150 + 65) * 10 / 110 = 19,55; 20%: (240 + 200) * 20 / 120 = 73,33
SYNTHETIC_TOTAL_VAT = Decimal("92.88")


def format_amount(value):
    """1234.5 -> "1.234,50" (format iznosa u žurnalu)."""
    return f"{value:,.2f}".replace(",", " ").replace(".", ",").replace(" ", ".")


def format_quantity(value):
    return str(int(value)) if float(value).is_integer() else f"{value:.3f}".replace(".", ",")


def _wrap(text):
    """Kao žurnal PURS-a: tvrdi prelom na 40 znakova, redovi dopunjeni razmacima."""
    return [text[i:i + LINE_WIDTH].ljust(LINE_WIDTH) for i in range(0, len(text), LINE_WIDTH)] or [""]


def _center(text):
    return text.center(LINE_WIDTH)


def _tax_rows(items):
    rows = {}
    for item in items:
        tax_name, rate = TAX_NAMES[item.label]
        base = rows.setdefault(item.label, [tax_name, rate, Decimal(0)])
        base[2] += Decimal(str(item.total))
    result = []
    for label, (tax_name, rate, total) in rows.items():
        tax = (total * rate / (100 + rate)).quantize(Decimal("0.01"), ROUND_HALF_UP)
        result.append((label, tax_name, rate, tax))
    return result


def build_journal(items, *, tin=TIN, business_name="TEST PRODAVNICA DOO", invoice_number=INVOICE_NUMBER,
                  local_time="05.02.2025. 09:07:30", total_vat_line=True, tax_table=True):
    total = sum(Decimal(str(item.total)) for item in items)
    tax_rows = _tax_rows(items)
    lines = [
        "============ ФИСКАЛНИ РАЧУН ============",
        _center(str(tin)),
        _center(business_name),
        _center("9999999-TEST PRODAVNICA 1"),
        _center("ТЕСТНА УЛИЦА 1"),
        _center("Нови Сад"),
        "Касир:".ljust(LINE_WIDTH - 4) + "test",
        "ЕСИР број:".ljust(LINE_WIDTH - 7) + "123/1.0",
        "-------------ПРОМЕТ ПРОДАЈА-------------",
        "Артикли",
        "=" * LINE_WIDTH,
        "Назив   Цена         Кол.         Укупно",
    ]
    for item in items:
        lines += _wrap(f"{item.name} ({item.label})")
        lines.append(
            f"{format_amount(item.unit_price):>13}{format_quantity(item.quantity):>11}{format_amount(item.total):>16}"
        )
    lines += [
        "-" * LINE_WIDTH,
        "Укупан износ:".ljust(28) + f"{format_amount(total):>12}",
        "Готовина:".ljust(28) + f"{format_amount(total):>12}",
        "=" * LINE_WIDTH,
    ]
    if tax_table:
        lines.append("Ознака       Име      Стопа        Порез")
        for label, tax_name, rate, tax in tax_rows:
            lines.append(f"{label:<6}{tax_name:>12}{format_amount(rate):>8}%{format_amount(tax):>13}")
        lines.append("-" * LINE_WIDTH)
    if total_vat_line:
        total_vat = sum(tax for *_, tax in tax_rows)
        lines.append("Укупан износ пореза:".ljust(28) + f"{format_amount(total_vat):>12}")
    lines += [
        "=" * LINE_WIDTH,
        "ПФР време:".ljust(20) + local_time,
        "ПФР број рачуна:".ljust(LINE_WIDTH - len(invoice_number)) + invoice_number,
        "Бројач рачуна:".ljust(34) + "1/1ПП",
        "=" * LINE_WIDTH,
        "======== КРАЈ ФИСКАЛНОГ РАЧУНА =========",
    ]
    return "\r\n".join(lines)


def purs_receipt(items=SYNTHETIC_ITEMS, *, invoice_number=INVOICE_NUMBER, invoice_type=0, transaction_type=0,
                 sdc_time="2025-02-05T08:07:30.123Z", tin=TIN, business_name="TEST PRODAVNICA DOO",
                 journal=None, **journal_options):
    """Odgovor PURS-a kao dict (float vrednosti, kao u JSON-u)."""
    total = float(sum(Decimal(str(item.total)) for item in items))
    return {
        "invoiceRequest": {
            "posTime": None,
            "taxId": str(tin),
            "businessName": business_name,
            "locationName": "9999999-TEST PRODAVNICA 1",
            "address": "ТЕСТНА УЛИЦА 1   ",
            "city": "НОВИ САД",
            "administrativeUnit": "Нови Сад",
            "buyer": None,
            "buyerCostCenter": None,
            "cashier": "test",
            "requestedBy": "TESTTEST",
            "referentDocumentNumber": None,
            "invoiceType": invoice_type,
            "transactionType": transaction_type,
            "payments": [{"paymentType": 1, "amount": total}],
            "items": [
                {
                    "name": item.name,
                    "quantity": float(item.quantity),
                    "unitPrice": item.unit_price,
                    "totalPrice": item.total,
                    "gtin": "",
                }
                for item in items
            ],
        },
        "invoiceResult": {
            "totalAmount": total,
            "transactionTypeCounter": 1,
            "totalCounter": 1,
            "invoiceCounterExtension": "ПП",
            "invoiceNumber": invoice_number,
            "signedBy": "TESTTEST",
            "sdcTime": sdc_time,
        },
        "journal": journal if journal is not None else build_journal(
            items, tin=tin, business_name=business_name, invoice_number=invoice_number, **journal_options
        ),
        "isValid": True,
    }


def as_client_json(data):
    """Isti oblik kao rezultat client.fetch_receipt: decimalni brojevi kao Decimal."""
    return json.loads(json.dumps(data), parse_float=Decimal)


# ----------------------------------------------------------
#  Zamena za requests.get
# ----------------------------------------------------------

class FakeResponse:
    def __init__(self, status_code=200, body=b"", headers=None, chunks=None):
        self.status_code = status_code
        self.headers = {"Content-Type": "application/json; charset=utf-8", **(headers or {})}
        self._body = body.encode("utf-8") if isinstance(body, str) else body
        self._chunks = chunks
        self.closed = False

    @classmethod
    def json_body(cls, data, **kwargs):
        return cls(200, json.dumps(data, ensure_ascii=False), **kwargs)

    def iter_content(self, chunk_size=1):
        if self._chunks is not None:
            for chunk in self._chunks:
                if isinstance(chunk, Exception):
                    raise chunk
                yield chunk
            return
        for i in range(0, len(self._body), chunk_size):
            yield self._body[i:i + chunk_size]

    def close(self):
        self.closed = True


class FakePurs:
    """
    Zamenjuje requests.get u client.py. `results` je lista odgovora (FakeResponse) ili izuzetaka koji
    se vraćaju redom; poslednji se ponavlja. `calls` beleži (url, kwargs) svakog poziva.
    """

    def __init__(self, *results):
        self.results = list(results) or [FakeResponse.json_body(purs_receipt())]
        self.calls = []
        self.responses = []

    def set(self, *results):
        self.results = list(results)

    @property
    def urls(self):
        return [url for url, _ in self.calls]

    def __call__(self, url, **kwargs):
        self.calls.append((url, kwargs))
        result = self.results[min(len(self.calls), len(self.results)) - 1]
        if isinstance(result, Exception):
            raise result
        #* Svaki poziv dobija svež odgovor (telo se čita samo jednom)
        response = FakeResponse(result.status_code, result._body, dict(result.headers), result._chunks)
        self.responses.append(response)
        return response


def install_fake_purs(monkeypatch, *results):
    from receipt.services.purs import client

    fake = FakePurs(*results)
    monkeypatch.setattr(client.requests, "get", fake)
    monkeypatch.setattr(client, "RETRY_DELAY_SECONDS", 0)
    return fake
