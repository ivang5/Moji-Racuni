"""
Testovi: POST /api/receipts/import/ (uvoz računa sa linka iz QR koda, kao na početnoj strani FE).
PURS se mock-uje sintetičkim računom iz purs_samples.py (bez mreže).
"""
import pytest
import requests
from rest_framework.throttling import ScopedRateThrottle

from company.models import Company, CompanyUnit
from receipt.models import Item, Receipt
from receipt.tests.factories import ReceiptFactory
from receipt.tests.purs_samples import (
    INVOICE_NUMBER,
    RECEIPT_URL,
    SYNTHETIC_ITEMS,
    TIN,
    FakeResponse,
    SampleItem,
    install_fake_purs,
    purs_receipt,
)

pytestmark = pytest.mark.django_db

IMPORT_URL = "/api/receipts/import/"


@pytest.fixture
def purs(monkeypatch):
    return install_fake_purs(monkeypatch)


def _import(client, url=RECEIPT_URL):
    return client.post(IMPORT_URL, {"url": url}, format="json")


def _counts():
    return Company.objects.count(), CompanyUnit.objects.count(), Receipt.objects.count(), Item.objects.count()


def test_import_returns_full_receipt(regular_client, regular_user, purs):
    response = _import(regular_client, "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g%2BaWprbA%2F1234%3D%3D")

    assert response.status_code == 201
    body = response.json()
    receipt = Receipt.objects.get()
    unit_id = receipt.companyUnit_id
    #* Isti oblik kao detalj računa (GET /api/receipts/<id>/); vreme je u lokalnoj zoni (sdcTime 08:07:30Z)
    assert {key: value for key, value in body.items() if key != "items"} == {
        "id": receipt.id,
        "date": "2025-02-05T09:07:30+01:00",
        "link": RECEIPT_URL,
        "invoiceNumber": INVOICE_NUMBER,
        "totalPrice": 1660.0,
        "totalVat": 92.88,
        "companyUnit": {
            "id": unit_id,
            "name": "9999999-Test Prodavnica 1",
            "address": "Testna Ulica 1",
            "place": "Novi Sad",
            "municipality": "Novi Sad",
            "category": "Promet\nProdaja",
        },
        "company": {"tin": TIN, "name": "Test Prodavnica Doo", "image": None},
    }
    assert body == regular_client.get(f"/api/receipts/{receipt.id}/").json()
    assert [{k: v for k, v in item.items() if k != "id"} for item in body["items"]] == [
        {"measurementUnit": "KG", "vatType": 10, "name": "test jabuke", "price": 100.0, "quantity": 1.5},
        {"measurementUnit": "KOM", "vatType": 20, "name": "test sok od jabuke i kruske 1l", "price": 120.0, "quantity": 2.0},
        {"measurementUnit": "KOM", "vatType": 0, "name": "test kesa", "price": 5.0, "quantity": 1.0},
        {"measurementUnit": "KOM", "vatType": 0, "name": "test televizor", "price": 1000.0, "quantity": 1.0},
        {"measurementUnit": "KG", "vatType": 20, "name": "test orasi rinfuza", "price": 800.0, "quantity": 0.25},
        {"measurementUnit": "KOM", "vatType": 10, "name": "test hleb 500g", "price": 65.0, "quantity": 1.0},
    ]
    #* Jedan zahtev ka PURS-u
    assert purs.urls == [RECEIPT_URL]


def test_import_receipt_with_characters_outside_cp1250(regular_client, purs):
    #* Baza je utf8mb4: naziv stavke se čuva bez gubitka i sa karakterima kojih nema u cp1250 (½, ñ, №, emoji)
    items = [SampleItem("ČOKOLADA ½ MLEČNA Ñ № 🍫", 1, 150.0, "Ђ")]
    purs.set(FakeResponse.json_body(purs_receipt(items=items)))

    assert _import(regular_client).status_code == 201
    assert list(Item.objects.values_list("name", flat=True)) == ["čokolada ½ mlečna ñ № 🍫"]


def test_reimport_of_same_receipt_returns_409_without_request(regular_client, purs):
    _import(regular_client)
    purs.calls.clear()

    response = _import(regular_client)

    assert response.status_code == 409
    assert response.json() == {"code": "DUPLICATE", "detail": "Ovaj račun ste već uneli!"}
    assert purs.calls == []
    assert _counts() == (1, 1, 1, len(SYNTHETIC_ITEMS))


def test_same_receipt_can_be_imported_by_two_users(regular_client, other_client, purs):
    assert _import(regular_client).status_code == 201

    assert _import(other_client).status_code == 201
    assert _counts() == (1, 1, 2, 2 * len(SYNTHETIC_ITEMS))


# ----------------------------------------------------------
#  Greške: {"code": "...", "detail": "..."}, ništa se ne upisuje
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "url",
    [
        "https://example.com/v/?vl=QUJD",
        "http://suf.purs.gov.rs/v/?vl=QUJD",
        "https://suf.purs.gov.rs:8443/v/?vl=QUJD",
        "https://suf.purs.gov.rs.example.com/v/?vl=QUJD",
        "https://suf.purs.gov.rs@example.com/v/?vl=QUJD",
        "https://192.168.1.1/v/?vl=QUJD",
        "https://suf.purs.gov.rs/v/?vl=nije%20base64!",
        "",
        None,
        123,
    ],
    ids=["drugi-domen", "http", "drugi-port", "sufiks-domena", "userinfo", "ip-adresa", "neispravan-vl", "prazno", "null", "broj"],
)
def test_invalid_url_returns_400_without_request(regular_client, purs, url):
    response = _import(regular_client, url)

    assert response.status_code == 400
    assert response.json()["code"] == "INVALID_URL"
    assert purs.calls == []


@pytest.mark.parametrize(
    "data, format",
    [({}, "json"), (["https://suf.purs.gov.rs/v/?vl=QUJD"], "json"), ({"url": RECEIPT_URL}, "multipart")],
    ids=["bez-url", "lista", "forma"],
)
def test_request_body_variants(regular_client, purs, data, format):
    response = regular_client.post(IMPORT_URL, data, format=format)

    expected_status = 201 if format == "multipart" else 400
    assert response.status_code == expected_status


@pytest.mark.parametrize(
    "result, expected_status, expected_code",
    [
        pytest.param(FakeResponse(400), 400, "INVALID_URL", id="purs-odbija-link"),
        pytest.param(FakeResponse(302, headers={"Location": "http://suf.purs.gov.rs/Error/Forbidden"}), 400, "INVALID_URL", id="redirect-na-gresku"),
        pytest.param(FakeResponse.json_body({**purs_receipt(), "isValid": False}), 400, "INVALID_URL", id="nevalidan-racun"),
        pytest.param(FakeResponse(404), 422, "NOT_AVAILABLE", id="purs-404"),
        pytest.param(FakeResponse.json_body({**purs_receipt(), "invoiceRequest": None, "journal": None}), 422, "NOT_AVAILABLE", id="bez-podataka"),
        pytest.param(FakeResponse.json_body(purs_receipt(transaction_type=1)), 422, "UNSUPPORTED_TYPE", id="refundacija"),
        pytest.param(FakeResponse.json_body(purs_receipt(invoice_type=2)), 422, "UNSUPPORTED_TYPE", id="kopija"),
        pytest.param(FakeResponse(200, "<html></html>", headers={"Content-Type": "text/html"}), 422, "PARSE_ERROR", id="html"),
        pytest.param(FakeResponse.json_body({**purs_receipt(), "journal": "nepoznat format"}), 422, "PARSE_ERROR", id="nepoznat-zurnal"),
        pytest.param(FakeResponse(503), 502, "PURS_UNAVAILABLE", id="purs-503"),
        pytest.param(FakeResponse(429), 502, "PURS_UNAVAILABLE", id="purs-429"),
        pytest.param(FakeResponse(302, headers={"Location": "https://suf.purs.gov.rs/Error/ServiceUnavailable"}), 502, "PURS_UNAVAILABLE", id="redirect-purs-ne-radi"),
        pytest.param(requests.exceptions.ConnectTimeout(), 502, "PURS_UNAVAILABLE", id="timeout"),
    ],
)
def test_import_errors(regular_client, purs, result, expected_status, expected_code):
    purs.set(result)

    response = _import(regular_client)

    assert response.status_code == expected_status
    body = response.json()
    assert set(body) == {"code", "detail"}
    assert body["code"] == expected_code
    assert body["detail"]
    assert _counts() == (0, 0, 0, 0)


def test_unsupported_type_message_names_receipt_type(regular_client, purs):
    purs.set(FakeResponse.json_body(purs_receipt(transaction_type=1)))

    assert _import(regular_client).json()["detail"].endswith("Ovaj račun je: Promet – Refundacija.")


# ----------------------------------------------------------
#  Prava pristupa i ograničenje broja zahteva
# ----------------------------------------------------------

def test_admin_cannot_import_receipt(admin_api_client, purs):
    #* Prijavljen korisnik bez prava dobija 403 (401 je samo za neprijavljenog)
    assert _import(admin_api_client).status_code == 403
    assert purs.calls == []


def test_import_requires_authentication(api_client, purs):
    assert _import(api_client).status_code == 401
    assert purs.calls == []


def test_import_is_throttled(regular_client, purs, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "receipt_import", "2/min")

    statuses = [_import(regular_client, f"https://suf.purs.gov.rs/v/?vl=QUJD{n}").status_code for n in range(3)]

    #* Drugi uvoz istog računa (isti PFR broj u mock-u) je 409, treći zahtev se odbija pre obrade
    assert statuses == [201, 409, 429]
    assert len(purs.calls) == 2


def test_throttle_does_not_apply_to_other_receipt_endpoints(regular_client, regular_user, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "receipt_import", "1/min")
    receipt = ReceiptFactory(user=regular_user)

    statuses = [regular_client.get(f"/api/receipts/{receipt.id}/").status_code for _ in range(3)]

    assert statuses == [200, 200, 200]


# ----------------------------------------------------------
#  Stari endpoint-i za unos u 4 koraka su uklonjeni
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "path, data, expected_status",
    [
        #* /api/companies/ i /api/receipts/ su liste (GET), pa POST daje 405; ostale rute ne postoje
        ("/api/companies/", {"url": RECEIPT_URL}, 405),
        ("/api/company/units/", {"url": RECEIPT_URL, "company": TIN}, 404),
        ("/api/receipts/", {"url": RECEIPT_URL, "companyUnit": 1}, 405),
        ("/api/items/", {"url": RECEIPT_URL, "receipt": 1}, 404),
    ],
)
def test_old_create_endpoints_are_removed(regular_client, purs, path, data, expected_status):
    assert regular_client.post(path, data, format="json").status_code == expected_status
    assert purs.calls == []
    assert _counts() == (0, 0, 0, 0)
