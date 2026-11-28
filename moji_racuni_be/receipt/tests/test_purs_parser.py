"""
Testovi parsera računa sa PURS-a (receipt/services/purs/parser.py). Bez mreže i baze.

- Sintetički račun (purs_samples.py) pokriva strukturu odgovora i žurnala.
- Parametrizovani test prolazi kroz snapshot-ove stvarnih računa u fixtures/ (ne commit-uju se,
  vidi fixtures/README.md); ako ih nema, test se preskače.
"""
import json
from dataclasses import asdict
from decimal import Decimal
from pathlib import Path

import pytest

from receipt.services.purs import parser
from receipt.services.purs.exceptions import (
    InvalidReceiptUrl,
    ReceiptNotAvailable,
    ReceiptParseError,
    UnsupportedReceiptType,
)
from receipt.services.purs.parser import clean_item_name, parse_invoice_number, parse_receipt
from receipt.tests.factories import utc
from receipt.tests.purs_samples import (
    INVOICE_NUMBER,
    SYNTHETIC_EXPECTED_ITEMS,
    SYNTHETIC_TOTAL,
    SYNTHETIC_TOTAL_VAT,
    TIN,
    SampleItem,
    as_client_json,
    build_journal,
    purs_receipt,
)

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def parse(data):
    return parse_receipt(as_client_json(data))


def parsed_as_json(parsed):
    """ParsedReceipt -> JSON oblik <naziv>.expected.json fajla."""
    data = asdict(parsed)
    data["date"] = parsed.date.isoformat()
    return json.loads(json.dumps(data, default=str))


def _items(parsed):
    return tuple((i.name, i.measurement_unit, i.vat_type, i.price, i.quantity) for i in parsed.items)


# ----------------------------------------------------------
#  Sintetički račun
# ----------------------------------------------------------

def test_synthetic_receipt_is_parsed_completely():
    parsed = parse(purs_receipt())

    assert parsed.invoice_number == INVOICE_NUMBER
    #* sdcTime je u UTC (08:07:30.123Z); čuva se lokalno vreme označeno kao UTC, bez delova sekunde
    assert parsed.date == utc(2025, 2, 5, 9, 7, 30)
    assert (parsed.total_price, parsed.total_vat) == (SYNTHETIC_TOTAL, SYNTHETIC_TOTAL_VAT)
    assert parsed.company == parser.ParsedCompany(tin=TIN, name="Test Prodavnica Doo")
    assert parsed.unit == parser.ParsedUnit(
        name="9999999-Test Prodavnica 1",
        address="Testna Ulica 1",
        place="Novi Sad",
        municipality="Novi Sad",
        category="Promet\nProdaja",
    )
    assert _items(parsed) == SYNTHETIC_EXPECTED_ITEMS


def test_journal_with_lf_line_breaks_is_parsed_the_same():
    data = purs_receipt()
    data["journal"] = data["journal"].replace("\r\n", "\n")

    assert _items(parse(data)) == SYNTHETIC_EXPECTED_ITEMS


# ----------------------------------------------------------
#  Snapshot-ovi stvarnih računa (fixtures/, nisu u repo-u)
# ----------------------------------------------------------

def _fixture_params():
    names = sorted(p.name[: -len(".purs.json")] for p in FIXTURES_DIR.glob("*.purs.json"))
    if not names:
        return [pytest.param(None, marks=pytest.mark.skip(reason="nema fixture-a u receipt/tests/fixtures/"))]
    return [pytest.param(name, id=name) for name in names]


@pytest.mark.parametrize("fixture_name", _fixture_params())
def test_real_receipt_snapshot_is_parsed_completely(fixture_name):
    data = json.loads((FIXTURES_DIR / f"{fixture_name}.purs.json").read_bytes(), parse_float=Decimal)
    expected = json.loads((FIXTURES_DIR / f"{fixture_name}.expected.json").read_text(encoding="utf-8"))

    assert parsed_as_json(parse_receipt(data)) == expected


# ----------------------------------------------------------
#  Naziv stavke i jedinica mere
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "raw_name, expected_name, expected_unit",
    [
        #* Oblici iz stvarnih računa
        ("SVINJSKI VRAT S.K. OHLADENO  [KG ]", "svinjski vrat s.k. ohladeno", "KG"),
        ("FILETI SKUSE U BILJNOM ULJU 115 g  [kom]", "fileti skuse u biljnom ulju 115 g", "KOM"),
        ("Susam / kom", "susam", "KOM"),
        ("Zaječarsko tamno 0,5Lx20 PB PIVO./KOM ", "zaječarsko tamno 0,5lx20 pb pivo.", "KOM"),
        ("06253 BIOFAR VIT C 1000MG EFF.A20", "biofar vit c 1000mg eff.a20", None),
        ("RX6465 2501", "rx6465 2501", None),
        ("DIOP.STAK.10", "diop.stak.10", None),
        #* Ćirilica
        ("ХЛЕБ 500Г/КОМ", "hleb 500g", "KOM"),
        ("ЈАБУКЕ [КГ]", "jabuke", "KG"),
        #* Ostale jedinice
        ("MLEKO 1L (l)", "mleko 1l", "L"),
        ("SOK [LIT]", "sok", "L"),
        ("JOGURT 180 [ml]", "jogurt 180", "ML"),
        ("ČOKOLADA 100 [g]", "čokolada 100", "G"),
        ("SALVETE / pak", "salvete", "PAK"),
        ("KESICA (pce)", "kesica", "KOM"),
        ("KUTIJA / kut.", "kutija", "KUT"),
        ("KABL [m]", "kabl", "M"),
        ("JABUKE KG", "jabuke", "KG"),
        ("JAJA M kom", "jaja m", "KOM"),
        #* Nije jedinica mere
        ("BRAŠNO T-400 1 KG", "brašno t-400 1 kg", None),
        ("TEST (JABUKA)", "test (jabuka)", None),
        ("TEST [m2]", "test [m2]", None),
        ("SOK 1/2", "sok 1/2", None),
        ("[kg]", "[kg]", None),
        #* Šifra artikla
        ("12345 - TEST", "test", None),
        ("12345-TEST", "test", None),
        ("12345,TEST", "test", None),
        ("A12345 TEST", "test", None),
        ("TEST ARTIKAL 123456", "test artikal", None),
        ("TEST - 123456 / kom", "test", "KOM"),
        ("2 KIFLE", "2 kifle", None),
        ("TEST 2501", "test 2501", None),
        ("123456", "123456", None),
        #* Razmaci
        ("  COCA   COLA  ", "coca cola", None),
    ],
)
def test_clean_item_name(raw_name, expected_name, expected_unit):
    assert clean_item_name(raw_name) == (expected_name, expected_unit)


@pytest.mark.parametrize(
    "quantity, expected_unit",
    [(1, "KOM"), (3, "KOM"), (0.25, "KG"), (1.5, "KG")],
)
def test_item_without_unit_in_name_gets_unit_by_quantity(quantity, expected_unit):
    data = purs_receipt(items=[SampleItem("TEST ARTIKAL", quantity, 100.0, "Ђ")])

    assert parse(data).items[0].measurement_unit == expected_unit


def test_item_name_that_is_not_text_raises_parse_error():
    with pytest.raises(ReceiptParseError):
        clean_item_name(None)


# ----------------------------------------------------------
#  PDV oznake i stope
# ----------------------------------------------------------

def _vat_types(data):
    return [item.vat_type for item in parse(data).items]


def test_label_rate_is_taken_from_tax_table_of_receipt():
    #* Oznaka "Ж" nije u rezervnom mapiranju, ali tabela poreza računa daje njenu stopu
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ")])
    data["journal"] = data["journal"].replace("TEST (Ђ)", "TEST (Ж)").replace("\r\nЂ ", "\r\nЖ ")

    assert _vat_types(data) == [20]


def test_known_labels_are_mapped_without_tax_table():
    items = [SampleItem("A", 1, 10.0, "Ђ"), SampleItem("B", 1, 10.0, "Е"), SampleItem("C", 1, 10.0, "А"), SampleItem("D", 1, 10.0, "Г")]
    data = purs_receipt(items=items, tax_table=False)

    assert _vat_types(data) == [20, 10, 0, 0]


def test_latin_lookalike_label_is_mapped_to_cyrillic():
    data = purs_receipt(items=[SampleItem("TEST", 1, 110.0, "Е"), SampleItem("TEST 2", 1, 100.0, "Ђ")])
    data["journal"] = data["journal"].replace("TEST (Е)", "TEST (E)").replace("TEST 2 (Ђ)", "TEST 2 (Đ)")

    assert _vat_types(data) == [10, 20]


def test_unknown_label_raises_parse_error():
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ"), SampleItem("TEST 2", 1, 100.0, "Е")])
    data["journal"] = data["journal"].replace("TEST (Ђ)", "TEST (Ш)")

    with pytest.raises(ReceiptParseError):
        parse(data)


def test_unsupported_vat_rate_raises_parse_error():
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ")])
    data["journal"] = data["journal"].replace("20,00%", "19,00%")

    with pytest.raises(ReceiptParseError):
        parse(data)


def test_unreadable_labels_use_the_only_rate_of_receipt():
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ"), SampleItem("TEST 2", 2, 50.0, "Ђ")])
    data["journal"] = data["journal"].replace(" (Ђ)", "")

    assert _vat_types(data) == [20, 20]


def test_unreadable_labels_with_more_rates_raise_parse_error():
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ"), SampleItem("TEST 2", 1, 100.0, "Е")])
    data["journal"] = data["journal"].replace(" (Ђ)", "")

    with pytest.raises(ReceiptParseError):
        parse(data)


@pytest.mark.parametrize("change", ["druga-stavka", "visak-stavke-u-json-u"])
def test_journal_items_must_match_json_items(change):
    items = [SampleItem("TEST", 1, 100.0, "Ђ"), SampleItem("TEST 2", 1, 110.0, "Е")]
    data = purs_receipt(items=items)
    if change == "druga-stavka":
        data["invoiceRequest"]["items"][1]["totalPrice"] = 120.0
    else:
        data["invoiceRequest"]["items"].append(data["invoiceRequest"]["items"][0])

    with pytest.raises(ReceiptParseError):
        parse(data)


def test_item_with_more_labels_of_same_rate():
    data = purs_receipt(items=[SampleItem("TEST", 1, 100.0, "Ђ")])
    data["journal"] = data["journal"].replace("TEST (Ђ)", "TEST (Ђ, Đ)")

    assert _vat_types(data) == [20]


# ----------------------------------------------------------
#  Ukupan porez, iznosi, vreme
# ----------------------------------------------------------

def test_total_vat_without_total_line_is_sum_of_tax_table():
    assert parse(purs_receipt(total_vat_line=False)).total_vat == SYNTHETIC_TOTAL_VAT


def test_total_vat_without_line_and_table_raises_parse_error():
    with pytest.raises(ReceiptParseError):
        parse(purs_receipt(total_vat_line=False, tax_table=False))


def test_amounts_with_thousands_are_parsed():
    data = purs_receipt(items=[SampleItem("TELEVIZOR", 1, 123456.78, "Ђ")])

    parsed = parse(data)

    assert (parsed.items[0].price, parsed.total_price) == (Decimal("123456.78"), Decimal("123456.78"))
    assert parsed.total_vat == Decimal("20576.13")


@pytest.mark.parametrize(
    "sdc_time, expected",
    [
        pytest.param("2025-02-05T08:07:30.123Z", utc(2025, 2, 5, 9, 7, 30), id="zimsko-vreme"),
        pytest.param("2022-10-19T10:21:04.282Z", utc(2022, 10, 19, 12, 21, 4), id="letnje-vreme"),
        pytest.param("2024-03-31T00:30:00Z", utc(2024, 3, 31, 1, 30), id="pre-prelaska-na-letnje"),
        pytest.param("2024-03-31T01:30:00Z", utc(2024, 3, 31, 3, 30), id="posle-prelaska-na-letnje"),
        pytest.param("2025-02-05T08:07:30", utc(2025, 2, 5, 9, 7, 30), id="bez-zone-je-utc"),
    ],
)
def test_sdc_time_is_converted_to_local_wall_time(sdc_time, expected):
    assert parse(purs_receipt(sdc_time=sdc_time)).date == expected


# ----------------------------------------------------------
#  Vrsta računa
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "invoice_type, transaction_type, kind",
    [
        (0, 1, "Promet – Refundacija"),
        (1, 0, "Predračun – Prodaja"),
        (2, 0, "Kopija – Prodaja"),
        (3, 0, "Obuka – Prodaja"),
        (4, 0, "Avans – Prodaja"),
        ("Normal", "Refund", "Promet – Refundacija"),
    ],
)
def test_only_normal_sale_is_supported(invoice_type, transaction_type, kind):
    with pytest.raises(UnsupportedReceiptType) as exc_info:
        parse(purs_receipt(invoice_type=invoice_type, transaction_type=transaction_type))

    assert exc_info.value.detail.endswith(f"Ovaj račun je: {kind}.")


def test_unknown_receipt_type_is_unsupported():
    with pytest.raises(UnsupportedReceiptType):
        parse(purs_receipt(invoice_type=9))


def test_receipt_types_as_names_are_accepted():
    assert parse(purs_receipt(invoice_type="Normal", transaction_type="Sale")).invoice_number == INVOICE_NUMBER


# ----------------------------------------------------------
#  Nepotpun ili neočekivan odgovor
# ----------------------------------------------------------

@pytest.mark.parametrize("field", ["invoiceRequest", "invoiceResult", "journal"])
def test_empty_receipt_data_means_not_available(field):
    data = purs_receipt()
    data[field] = "" if field == "journal" else None

    with pytest.raises(ReceiptNotAvailable):
        parse(data)


def test_receipt_marked_invalid_by_purs():
    data = purs_receipt()
    data["isValid"] = False

    with pytest.raises(InvalidReceiptUrl):
        parse(data)


def _without(data, *path):
    target = data
    for key in path[:-1]:
        target = target[key]
    del target[path[-1]]
    return data


@pytest.mark.parametrize(
    "make_data",
    [
        pytest.param(lambda: [], id="lista"),
        pytest.param(lambda: {"isValid": True}, id="bez-polja"),
        pytest.param(lambda: _without(purs_receipt(), "journal"), id="bez-zurnala"),
        pytest.param(lambda: _without(purs_receipt(), "invoiceRequest", "taxId"), id="bez-pib-a"),
        pytest.param(lambda: _without(purs_receipt(), "invoiceRequest", "items"), id="bez-stavki"),
        pytest.param(lambda: _without(purs_receipt(), "invoiceResult", "sdcTime"), id="bez-vremena"),
        pytest.param(lambda: _without(purs_receipt(), "invoiceRequest", "items", 0, "quantity"), id="stavka-bez-kolicine"),
        pytest.param(lambda: {**purs_receipt(), "journal": ["nije tekst"]}, id="zurnal-nije-tekst"),
        pytest.param(lambda: {**purs_receipt(), "journal": "samo tekst"}, id="nepoznat-zurnal"),
    ],
)
def test_unexpected_structure_raises_parse_error(make_data):
    with pytest.raises(ReceiptParseError):
        parse_receipt(as_client_json(make_data()))


def _with(path, value):
    data = purs_receipt()
    target = data
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    return data


@pytest.mark.parametrize(
    "path, value",
    [
        (("invoiceRequest", "items"), []),
        (("invoiceRequest", "taxId"), "12345678"),
        (("invoiceRequest", "taxId"), "PIB123456"),
        (("invoiceRequest", "businessName"), "  "),
        (("invoiceRequest", "businessName"), None),
        (("invoiceResult", "totalAmount"), "1660,00"),
        (("invoiceResult", "totalAmount"), 10_000_000.0),
        (("invoiceResult", "sdcTime"), "05.02.2025. 09:07:30"),
        (("invoiceResult", "invoiceNumber"), ""),
        (("invoiceResult", "invoiceNumber"), 123),
        (("invoiceRequest", "items", 0, "quantity"), True),
        (("invoiceRequest", "items", 0, "quantity"), 1_000_000.0),
        (("invoiceRequest", "items", 0, "name"), None),
    ],
)
def test_invalid_values_raise_parse_error(path, value):
    with pytest.raises(ReceiptParseError):
        parse(_with(path, value))


def test_missing_address_fields_are_empty():
    data = purs_receipt()
    data["invoiceRequest"].update(address=None, city=None, administrativeUnit=None)

    unit = parse(data).unit

    assert (unit.address, unit.place, unit.municipality) == ("", "", "")


def test_parse_invoice_number():
    assert parse_invoice_number(as_client_json(purs_receipt(invoice_number=" ABC-DEF-7 "))) == "ABC-DEF-7"


def test_build_journal_helper_matches_purs_format():
    #* Provera pomoćne funkcije: stavka sa prelomljenom oznakom kao u stvarnom žurnalu
    journal = build_journal([SampleItem("X" * 37, 1, 1.0, "Ђ")]).split("\r\n")
    assert journal[12:14] == ["X" * 37 + " (Ђ", ")".ljust(40)]
