"""
Testovi komande fill_invoice_numbers (popunjavanje PFR broja starim računima). PURS se mock-uje.
"""
from io import StringIO

import pytest
from django.core.management import CommandError, call_command

from receipt.models import Receipt
from receipt.tests.factories import ReceiptFactory
from receipt.tests.purs_samples import INVOICE_NUMBER, RECEIPT_URL, FakeResponse, install_fake_purs, purs_receipt

pytestmark = pytest.mark.django_db

ENCODED_URL = "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g%2BaWprbA%2F1234%3D%3D"


@pytest.fixture
def purs(monkeypatch):
    return install_fake_purs(monkeypatch)


@pytest.fixture
def sleeps(monkeypatch):
    calls = []
    monkeypatch.setattr("receipt.management.commands.fill_invoice_numbers.time.sleep", calls.append)
    return calls


def _run(*args):
    out = StringIO()
    call_command("fill_invoice_numbers", *args, stdout=out)
    return out.getvalue()


def test_fills_invoice_number_and_keeps_other_data(regular_user, purs, sleeps):
    receipt = ReceiptFactory(user=regular_user, link=ENCODED_URL)
    before = Receipt.objects.values().get(id=receipt.id)

    output = _run("--delay", "1")

    receipt.refresh_from_db()
    assert receipt.invoiceNumber == INVOICE_NUMBER
    #* Ostali podaci (i link u obliku kako je unet) se ne menjaju
    assert Receipt.objects.values().get(id=receipt.id) == {**before, "invoiceNumber": INVOICE_NUMBER}
    assert purs.urls == [RECEIPT_URL]
    assert "upisano: 1" in output
    assert sleeps == []


def test_dry_run_writes_nothing(regular_user, purs, sleeps):
    receipt = ReceiptFactory(user=regular_user, link=RECEIPT_URL)

    output = _run("--dry-run")

    receipt.refresh_from_db()
    assert receipt.invoiceNumber is None
    assert f"#{receipt.id} (regular): {INVOICE_NUMBER}" in output
    assert "Bez upisa" in output


def test_skips_non_purs_links_without_request_and_pauses_between_requests(regular_user, purs, sleeps):
    seed = ReceiptFactory(user=regular_user, link="https://suf.purs.gov.rs/v/?vl=SEED-qa_regular-001")
    ReceiptFactory(user=regular_user, link=RECEIPT_URL)
    ReceiptFactory(user=regular_user, link=RECEIPT_URL + "AA", invoiceNumber="VEC-POSTOJI-1")
    purs.set(FakeResponse.json_body(purs_receipt(invoice_number="PRVI-PRVI-1")))
    ReceiptFactory(user=regular_user, link="https://suf.purs.gov.rs/v/?vl=QUJD")

    output = _run("--delay", "3")

    assert f"Račun #{seed.id} (regular): link nije link računa sa PURS-a" in output
    assert len(purs.calls) == 2
    #* Pauza samo između zahteva ka PURS-u
    assert sleeps == [3.0]


def test_same_receipt_entered_twice_is_reported(regular_user, other_regular_user, purs, sleeps):
    first = ReceiptFactory(user=regular_user, link=RECEIPT_URL)
    second = ReceiptFactory(user=regular_user, link=ENCODED_URL)
    other_user = ReceiptFactory(user=other_regular_user, link=RECEIPT_URL)

    output = _run("--dry-run")

    assert f"Račun #{second.id} (regular): isti račun kao #{first.id}" in output
    assert f"#{other_user.id} (other_regular): {INVOICE_NUMBER}" in output
    assert "upisano: 2, preskočeno: 1" in output


def test_purs_errors_are_reported(regular_user, purs, sleeps):
    receipt = ReceiptFactory(user=regular_user, link=RECEIPT_URL)
    purs.set(FakeResponse(503))

    output = _run()

    assert f"#{receipt.id} (regular): PURS_UNAVAILABLE" in output
    assert "greška: 1" in output


def test_user_and_limit_options(regular_user, other_regular_user, purs, sleeps):
    ReceiptFactory(user=other_regular_user, link=RECEIPT_URL)
    first, _second = (ReceiptFactory(user=regular_user, link=f"https://suf.purs.gov.rs/v/?vl=QUJD{n}") for n in range(2))

    _run("--user", "regular", "--limit", "1")

    assert list(Receipt.objects.exclude(invoiceNumber=None).values_list("id", flat=True)) == [first.id]
    with pytest.raises(CommandError):
        _run("--user", "nepostojeci")
