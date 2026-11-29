"""
Testovi uvoza računa (receipt/services/purs/importer.py): transakcija, duplikati, ponovno
korišćenje preduzeća i prodajnih mesta. PURS se mock-uje (purs_samples.py).
"""
from decimal import Decimal

import pytest

from company.models import Company, CompanyUnit
from company.tests.factories import CompanyFactory, CompanyTypeFactory, CompanyUnitFactory
from receipt.models import Item, Receipt
from receipt.services.purs import importer
from receipt.services.purs.exceptions import DuplicateReceipt, PursUnavailable, ReceiptParseError
from receipt.services.purs.importer import import_receipt
from receipt.tests.factories import ReceiptFactory, utc
from receipt.tests.purs_samples import (
    INVOICE_NUMBER,
    RECEIPT_URL,
    SYNTHETIC_EXPECTED_ITEMS,
    TIN,
    FakeResponse,
    install_fake_purs,
    purs_receipt,
)

pytestmark = pytest.mark.django_db

ENCODED_URL = "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g%2BaWprbA%2F1234%3D%3D"


@pytest.fixture
def purs(monkeypatch):
    return install_fake_purs(monkeypatch)


def _counts():
    return Company.objects.count(), CompanyUnit.objects.count(), Receipt.objects.count(), Item.objects.count()


def test_import_creates_company_unit_receipt_and_items(regular_user, purs):
    receipt = import_receipt(regular_user, ENCODED_URL)

    assert purs.urls == [RECEIPT_URL]
    receipt.refresh_from_db()
    #* Link se čuva u jedinstvenom obliku (dekodiran vl)
    assert (receipt.user, receipt.link, receipt.invoiceNumber) == (regular_user, RECEIPT_URL, INVOICE_NUMBER)
    assert receipt.date == utc(2025, 2, 5, 8, 7, 30)
    assert (receipt.totalPrice, receipt.totalVat) == (Decimal("1660.00"), Decimal("92.88"))
    unit = receipt.companyUnit
    assert (unit.name, unit.address, unit.place, unit.municipality, unit.category) == (
        "9999999-Test Prodavnica 1", "Testna Ulica 1", "Novi Sad", "Novi Sad", "Promet\nProdaja",
    )
    assert (unit.company.tin, unit.company.name) == (TIN, "Test Prodavnica Doo")
    items = receipt.item_set.order_by("id").values_list("name", "measurementUnit", "vatType", "price", "quantity")
    assert tuple(items) == SYNTHETIC_EXPECTED_ITEMS
    assert _counts() == (1, 1, 1, 6)


def test_existing_company_is_updated_and_existing_unit_reused(regular_user, other_regular_user, purs):
    company_type = CompanyTypeFactory(user=other_regular_user)
    company = CompanyFactory(tin=TIN, name="Stari naziv", type=[company_type])
    unit = CompanyUnitFactory(
        company=company, name="9999999-Test Prodavnica 1", address="Testna Ulica 1", place="Stari grad",
        municipality="Novi Sad", category="Promet\nProdaja",
    )

    receipt = import_receipt(regular_user, RECEIPT_URL)

    company.refresh_from_db()
    unit.refresh_from_db()
    assert receipt.companyUnit == unit
    #* Naziv preduzeća i podaci prodajnog mesta prate PURS; tipovi preduzeća ostaju
    assert company.name == "Test Prodavnica Doo"
    assert list(company.type.all()) == [company_type]
    assert unit.place == "Novi Sad"
    assert _counts() == (1, 1, 1, 6)


def test_oldest_of_equal_units_is_reused(regular_user, purs):
    company = CompanyFactory(tin=TIN)
    first, _second = (
        CompanyUnitFactory(company=company, name="9999999-Test Prodavnica 1", address="Testna Ulica 1")
        for _ in range(2)
    )

    assert import_receipt(regular_user, RECEIPT_URL).companyUnit == first


def test_unit_of_other_company_or_address_is_not_reused(regular_user, purs):
    CompanyUnitFactory(name="9999999-Test Prodavnica 1", address="Testna Ulica 1")
    CompanyUnitFactory(company=CompanyFactory(tin=TIN), name="9999999-Test Prodavnica 1", address="Druga Ulica 2")

    unit = import_receipt(regular_user, RECEIPT_URL).companyUnit

    assert (unit.company_id, unit.address) == (TIN, "Testna Ulica 1")
    assert CompanyUnit.objects.count() == 3


# ----------------------------------------------------------
#  Duplikati
# ----------------------------------------------------------

@pytest.mark.parametrize("url", [RECEIPT_URL, ENCODED_URL, "https://SUF.PURS.GOV.RS/v?vl=QUJDREVGR0g%2BaWprbA/1234=="])
def test_same_link_again_is_duplicate_without_request(regular_user, purs, url):
    import_receipt(regular_user, RECEIPT_URL)
    purs.calls.clear()

    with pytest.raises(DuplicateReceipt):
        import_receipt(regular_user, url)
    assert purs.calls == []
    assert _counts() == (1, 1, 1, 6)


def test_old_receipt_with_link_as_entered_is_duplicate_without_request(regular_user, purs):
    #* Računi uneti pre normalizacije linka nemaju PFR broj i link je sačuvan onako kako je unet
    ReceiptFactory(user=regular_user, link=ENCODED_URL, invoiceNumber=None)

    with pytest.raises(DuplicateReceipt):
        import_receipt(regular_user, ENCODED_URL)
    assert purs.calls == []


def test_same_invoice_number_with_other_link_is_duplicate(regular_user, purs):
    ReceiptFactory(user=regular_user, invoiceNumber=INVOICE_NUMBER)
    counts = _counts()

    with pytest.raises(DuplicateReceipt):
        import_receipt(regular_user, RECEIPT_URL)
    assert len(purs.calls) == 1
    assert _counts() == counts


def test_same_receipt_can_be_imported_by_other_user(regular_user, other_regular_user, purs):
    first = import_receipt(regular_user, RECEIPT_URL)

    second = import_receipt(other_regular_user, RECEIPT_URL)

    assert (first.invoiceNumber, first.link) == (second.invoiceNumber, second.link)
    assert first.companyUnit == second.companyUnit
    assert _counts() == (1, 1, 2, 12)


def test_parallel_import_of_same_receipt_is_duplicate(regular_user, purs, monkeypatch):
    #* Drugi zahtev je sačuvao isti račun posle provere, a pre upisa: UniqueConstraint -> IntegrityError
    ReceiptFactory(user=regular_user, invoiceNumber=INVOICE_NUMBER)
    answers = iter([False, True])
    monkeypatch.setattr(importer, "_has_invoice_number", lambda user, number: next(answers))

    with pytest.raises(DuplicateReceipt):
        import_receipt(regular_user, RECEIPT_URL)
    assert Receipt.objects.count() == 1


# ----------------------------------------------------------
#  Transakcija: neuspeh ne ostavlja delimične podatke
# ----------------------------------------------------------

def test_failure_while_saving_items_leaves_nothing(regular_user, purs, monkeypatch):
    def broken_bulk_create(*args, **kwargs):
        raise RuntimeError("upis stavki nije uspeo")

    monkeypatch.setattr(Item.objects, "bulk_create", broken_bulk_create)

    with pytest.raises(RuntimeError):
        import_receipt(regular_user, RECEIPT_URL)
    assert _counts() == (0, 0, 0, 0)


def test_failure_keeps_existing_company_unchanged(regular_user, purs, monkeypatch):
    company = CompanyFactory(tin=TIN, name="Stari naziv")
    monkeypatch.setattr(Item.objects, "bulk_create", lambda *a, **k: (_ for _ in ()).throw(RuntimeError()))

    with pytest.raises(RuntimeError):
        import_receipt(regular_user, RECEIPT_URL)
    company.refresh_from_db()
    assert company.name == "Stari naziv"
    assert _counts() == (1, 0, 0, 0)


@pytest.mark.parametrize(
    "response, error",
    [
        pytest.param(FakeResponse(503), PursUnavailable, id="purs-nedostupan"),
        pytest.param(FakeResponse.json_body({**purs_receipt(), "journal": "nije račun"}), ReceiptParseError, id="neocekivan-zurnal"),
    ],
)
def test_fetch_or_parse_error_leaves_nothing(regular_user, purs, response, error):
    purs.set(response)

    with pytest.raises(error):
        import_receipt(regular_user, RECEIPT_URL)
    assert _counts() == (0, 0, 0, 0)


def test_long_texts_are_cut_to_column_length(regular_user, purs):
    data = purs_receipt(business_name="DUGAČAK NAZIV " * 20)
    data["invoiceRequest"]["address"] = "ULICA " * 20
    purs.set(FakeResponse.json_body(data))

    receipt = import_receipt(regular_user, RECEIPT_URL)

    unit = receipt.companyUnit
    assert len(unit.company.name) <= 150 and unit.company.name.startswith("Dugačak Naziv")
    assert len(unit.address) <= 70 and not unit.address.endswith(" ")
