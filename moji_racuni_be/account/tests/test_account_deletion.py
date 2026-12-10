"""
Testovi: brisanje sopstvenog naloga (POST /api/users/<id>/delete/).

Briše se nalog sa računima i stavkama, prijavama i ličnim tipovima preduzeća; preduzeća i prodajna
mesta su zajednička i ostaju. Nalog briše samo vlasnik (REGULAR), uz lozinku.
"""
from types import SimpleNamespace

import pytest
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from account.models import User
from account.tests.factories import DEFAULT_PASSWORD
from company.models import Company, CompanyType, CompanyUnit
from company.tests.factories import CompanyFactory, CompanyTypeFactory, CompanyUnitFactory
from receipt.models import Item, Receipt, Report
from receipt.tests.factories import ItemFactory, ReceiptFactory, ReportFactory, local

pytestmark = pytest.mark.django_db

PERIOD = {"dateFrom": "2025-01-01", "dateTo": "2025-12-31"}


def _url(user):
    return f"/api/users/{user.id}/delete/"


def _delete(client, user, password=DEFAULT_PASSWORD):
    return client.post(_url(user), {"password": password}, format="json")


@pytest.fixture
def shared_data(regular_user, other_regular_user):
    """Dva korisnika sa računima u istom preduzeću; isti račun (PFR broj) imaju oba."""
    company = CompanyFactory(tin=100000001, name="Alfa Market")
    unit = CompanyUnitFactory(company=company)
    own_unit = CompanyUnitFactory(company=CompanyFactory(tin=100000002, name="Beta"))
    own_type = CompanyTypeFactory(user=regular_user, name="Prodavnica")
    other_type = CompanyTypeFactory(user=other_regular_user, name="Market")
    company.type.add(own_type, other_type)

    #* Isti račun kod oba korisnika: ADMIN ga vidi jednom (MIN(id), dakle račun korisnika koji se briše)
    shared = ReceiptFactory(
        user=regular_user, companyUnit=unit, invoiceNumber="PFR-1", totalPrice="300.00", date=local(2025, 3, 1, 10, 0)
    )
    own = ReceiptFactory(user=regular_user, companyUnit=own_unit, totalPrice="50.00", date=local(2025, 3, 2, 10, 0))
    other_shared = ReceiptFactory(
        user=other_regular_user, companyUnit=unit, invoiceNumber="PFR-1", totalPrice="300.00", date=local(2025, 3, 1, 10, 0)
    )
    other = ReceiptFactory(user=other_regular_user, companyUnit=unit, totalPrice="20.00", date=local(2025, 3, 3, 10, 0))
    for receipt in (shared, own, other_shared, other):
        ItemFactory(receipt=receipt)
    ReportFactory(receipt=own)
    other_report = ReportFactory(receipt=other)

    return SimpleNamespace(
        company=company,
        unit=unit,
        own_unit=own_unit,
        own_type=own_type,
        other_type=other_type,
        other_receipts={other_shared.id, other.id},
        other_report=other_report,
    )


def test_delete_own_account_removes_user_and_own_data(regular_client, regular_user, other_regular_user, shared_data):
    response = _delete(regular_client, regular_user)

    assert response.status_code == 204
    assert response.content == b""
    assert not User.objects.filter(id=regular_user.id).exists()
    #* Ostaju samo podaci drugog korisnika
    assert set(Receipt.objects.values_list("id", flat=True)) == shared_data.other_receipts
    assert set(Item.objects.values_list("receipt", flat=True)) == shared_data.other_receipts
    assert list(Report.objects.values_list("id", flat=True)) == [shared_data.other_report.id]
    assert list(CompanyType.objects.values_list("id", flat=True)) == [shared_data.other_type.id]
    assert list(shared_data.company.type.values_list("id", flat=True)) == [shared_data.other_type.id]
    #* Preduzeća i prodajna mesta su zajednička (i preduzeće u kom je račune imao samo obrisani korisnik)
    assert set(Company.objects.values_list("tin", flat=True)) == {100000001, 100000002}
    assert set(CompanyUnit.objects.values_list("id", flat=True)) == {shared_data.unit.id, shared_data.own_unit.id}
    assert User.objects.filter(id=other_regular_user.id).exists()


def test_other_user_and_admin_see_remaining_data_after_deletion(
    regular_client, regular_user, other_client, admin_api_client, shared_data
):
    admin_before = admin_api_client.get("/api/stats/summary/", PERIOD).json()
    other_before = other_client.get("/api/stats/summary/", PERIOD).json()

    assert _delete(regular_client, regular_user).status_code == 204

    #* Drugi korisnik ne vidi nikakvu razliku
    assert other_client.get("/api/stats/summary/", PERIOD).json() == other_before
    #* ADMIN agregat: računi obrisanog korisnika nestaju, a isti račun drugog korisnika ostaje (jednom)
    assert (admin_before["receiptsCount"], admin_before["totalSpent"]) == (3, 370.0)
    admin_after = admin_api_client.get("/api/stats/summary/", PERIOD).json()
    assert (admin_after["receiptsCount"], admin_after["totalSpent"]) == (2, 320.0)
    receipts = admin_api_client.get("/api/receipts/").json()
    assert {row["id"] for row in receipts["results"]} == shared_data.other_receipts
    #* Obrisan korisnik nije na listi korisnika, a njegova prijava nije na listi prijava
    users = admin_api_client.get("/api/users/").json()
    assert [row["username"] for row in users["results"]] == ["other_regular"]
    reports = admin_api_client.get("/api/reports/").json()
    assert [row["id"] for row in reports["results"]] == [shared_data.other_report.id]


def test_tokens_of_deleted_account_stop_working(api_client, regular_user):
    tokens = api_client.post(
        "/api/token/", {"username": "regular", "password": DEFAULT_PASSWORD}, format="json"
    ).json()
    old = api_client.post("/api/token/", {"username": "regular", "password": DEFAULT_PASSWORD}, format="json").json()
    api_client.post("/api/token/blacklist/", {"refresh": old["refresh"]}, format="json")
    assert OutstandingToken.objects.filter(user=regular_user).count() == 2
    assert BlacklistedToken.objects.filter(token__user=regular_user).count() == 1
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    assert _delete(client, regular_user).status_code == 204

    #* Refresh tokeni naloga (i oni na crnoj listi) su obrisani, a ne ostavljeni sa user = NULL
    assert not OutstandingToken.objects.exists()
    assert not BlacklistedToken.objects.exists()
    assert client.get(f"/api/users/{regular_user.id}/").status_code == 401
    assert client.get("/api/receipts/").status_code == 401
    refresh = api_client.post("/api/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
    assert refresh.status_code == 401
    login = api_client.post("/api/token/", {"username": "regular", "password": DEFAULT_PASSWORD}, format="json")
    assert login.status_code == 401


def test_deleted_username_and_email_can_be_registered_again(regular_client, regular_user, api_client, mailoutbox):
    assert _delete(regular_client, regular_user).status_code == 204

    response = api_client.post(
        "/api/users/",
        {"username": "regular", "email": "regular@example.com", "password": "Nova-lozinka-456"},
        format="json",
    )

    assert response.status_code == 201
    assert response.json()["id"] != regular_user.id


@pytest.mark.parametrize("password", ["pogresna-lozinka", ""], ids=["pogresna", "prazna"])
def test_delete_account_with_wrong_password_returns_400(regular_client, regular_user, shared_data, password):
    response = _delete(regular_client, regular_user, password)

    assert response.status_code == 400
    expected = "Lozinka nije ispravna." if password else "Polje ne sme biti prazno."
    assert response.json()["fieldErrors"] == {"password": [expected]}
    assert User.objects.filter(id=regular_user.id).exists()
    assert Receipt.objects.filter(user=regular_user).count() == 2


def test_delete_account_without_password_returns_400(regular_client, regular_user):
    response = regular_client.post(_url(regular_user), {}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"password": ["Polje je obavezno."]}
    assert User.objects.filter(id=regular_user.id).exists()


def test_delete_other_account_as_regular_returns_404(regular_client, other_regular_user):
    response = _delete(regular_client, other_regular_user)

    assert response.status_code == 404
    assert User.objects.filter(id=other_regular_user.id).exists()


@pytest.mark.parametrize("target", ["admin_user", "regular_user"])
def test_admin_cannot_delete_accounts(request, admin_api_client, target):
    #* ADMIN ne briše ni sopstveni nalog (aplikacija ne sme ostati bez administratora) ni tuđi
    user = request.getfixturevalue(target)

    response = _delete(admin_api_client, user)

    assert response.status_code == 403
    assert User.objects.filter(id=user.id).exists()


def test_delete_account_as_anonymous_returns_401(api_client, regular_user):
    response = _delete(api_client, regular_user)

    assert response.status_code == 401
    assert User.objects.filter(id=regular_user.id).exists()


def test_delete_account_is_throttled(regular_client, regular_user, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "account_delete", "2/min")

    statuses = [_delete(regular_client, regular_user, "pogresna-lozinka").status_code for _ in range(3)]

    assert statuses == [400, 400, 429]
    #* Ni tačna lozinka ne prolazi dok traje ograničenje
    assert _delete(regular_client, regular_user).status_code == 429
    assert User.objects.filter(id=regular_user.id).exists()


def test_delete_account_get_returns_405(regular_client, regular_user):
    assert regular_client.get(_url(regular_user)).status_code == 405
