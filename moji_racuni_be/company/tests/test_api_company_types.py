"""
Testovi: lični tipovi preduzeća (/api/company-types/...) i statistika po tipovima.
Dodela tipa preduzeću je u test_api_companies.py (PUT /api/companies/<tin>/type/).
"""
import pytest
from django.db import IntegrityError, transaction

from company.models import CompanyType
from company.tests.factories import CompanyTypeFactory
from receipt.tests.datasets import PERIOD, assert_json
from receipt.tests.factories import ReceiptFactory, local

pytestmark = pytest.mark.django_db

URL = "/api/company-types/"
TYPE_FIELDS = {"id", "name", "description"}


@pytest.fixture
def alice_client(auth_client, stats_data):
    return auth_client(stats_data.alice)


# ----------------------------------------------------------
#  GET/POST /api/company-types/
# ----------------------------------------------------------

def test_types_list_returns_only_own_types(alice_client, stats_data):
    response = alice_client.get(URL)

    assert response.status_code == 200
    #* Bez polja user (uvek je to prijavljeni korisnik) i bez paginacije
    assert response.json() == [
        {"id": stats_data.alice_market.id, "name": "Market", "description": "Supermarketi"},
        {"id": stats_data.alice_apoteka.id, "name": "Apoteka", "description": "Apoteke"},
    ]


def test_old_types_path_is_removed(alice_client):
    assert alice_client.get("/api/company/types/").status_code == 404


def test_create_type(regular_client, regular_user):
    response = regular_client.post(URL, {"name": "Restoran", "description": "Hrana"}, format="json")

    assert response.status_code == 201
    assert set(response.json()) == TYPE_FIELDS
    assert CompanyType.objects.get(id=response.json()["id"]).user == regular_user


@pytest.mark.parametrize("name", ["Market", "market", "MARKET"])
def test_create_type_with_existing_own_name_returns_400(alice_client, name):
    #* Ranije 409 bez tela; naziv se poredi po collation-u baze (bez razlike u velikim slovima)
    response = alice_client.post(URL, {"name": name, "description": "Duplikat"}, format="json")

    assert response.status_code == 400
    assert response.json() == {
        "code": "VALIDATION_ERROR",
        "detail": "Podaci nisu ispravni.",
        "fieldErrors": {"name": ["Već imate tip sa ovim nazivom."]},
    }


def test_type_name_is_unique_per_user_in_database(stats_data):
    with pytest.raises(IntegrityError), transaction.atomic():
        CompanyType.objects.create(user=stats_data.alice, name="Market", description="Duplikat")


def test_create_type_with_name_used_by_other_user_is_allowed(alice_client):
    response = alice_client.post(URL, {"name": "Prodavnica", "description": "Moja"}, format="json")

    assert response.status_code == 201


@pytest.mark.parametrize("payload", [{"name": "Restoran"}, {"name": "Restoran", "description": ""}], ids=["bez-opisa", "prazan-opis"])
def test_create_type_without_description(regular_client, payload):
    response = regular_client.post(URL, payload, format="json")

    assert response.status_code == 201
    assert response.json()["description"] == ""
    assert CompanyType.objects.get(id=response.json()["id"]).description == ""


def test_create_type_description_length_limit(regular_client):
    ok = regular_client.post(URL, {"name": "Restoran", "description": "x" * 300}, format="json")
    too_long = regular_client.post(URL, {"name": "Kafić", "description": "x" * 301}, format="json")

    assert ok.status_code == 201
    assert too_long.status_code == 400
    assert too_long.json()["fieldErrors"] == {"description": ["Najviše 300 znakova."]}


def test_create_type_always_belongs_to_current_user(regular_client, regular_user, other_regular_user):
    response = regular_client.post(URL, {"name": "Podmetnut", "description": "x", "user": other_regular_user.id}, format="json")

    #* Polje user iz tela se ignoriše
    assert response.status_code == 201
    assert CompanyType.objects.get(id=response.json()["id"]).user == regular_user
    assert not CompanyType.objects.filter(user=other_regular_user).exists()


@pytest.mark.parametrize(
    "payload, errors",
    [
        pytest.param({"description": "Bez naziva"}, {"name": ["Polje je obavezno."]}, id="bez-naziva"),
        pytest.param({"name": "  ", "description": "x"}, {"name": ["Polje ne sme biti prazno."]}, id="prazan-naziv"),
        pytest.param({"name": "x" * 151, "description": "x"}, {"name": ["Najviše 150 znakova."]}, id="predugacak-naziv"),
    ],
)
def test_create_type_with_invalid_name_returns_400(regular_client, payload, errors):
    response = regular_client.post(URL, payload, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == errors


# ----------------------------------------------------------
#  PUT/DELETE /api/company-types/<id>/
# ----------------------------------------------------------

def test_retrieve_single_type_is_not_allowed(alice_client, stats_data):
    #* Pojedinačan tip nije korišćen na FE (lista tipova je na GET /api/company-types/)
    assert alice_client.get(f"{URL}{stats_data.alice_market.id}/").status_code == 405


def test_update_own_type(alice_client, stats_data):
    t = stats_data.alice_market

    response = alice_client.put(f"{URL}{t.id}/", {"name": "Supermarket", "description": "Novo"}, format="json")

    assert response.status_code == 200
    assert response.json() == {"id": t.id, "name": "Supermarket", "description": "Novo"}
    t.refresh_from_db()
    assert (t.name, t.description) == ("Supermarket", "Novo")


def test_update_own_type_keeping_its_name(alice_client, stats_data):
    t = stats_data.alice_market

    response = alice_client.put(f"{URL}{t.id}/", {"name": "Market", "description": "Samo opis"}, format="json")

    assert response.status_code == 200


def test_update_own_type_to_name_of_other_own_type_returns_400(alice_client, stats_data):
    response = alice_client.put(f"{URL}{stats_data.alice_market.id}/", {"name": "Apoteka", "description": "x"}, format="json")

    assert response.json()["fieldErrors"] == {"name": ["Već imate tip sa ovim nazivom."]}


def test_update_own_type_with_invalid_data_returns_400(alice_client, stats_data):
    response = alice_client.put(f"{URL}{stats_data.alice_market.id}/", {"name": "Market", "description": "x" * 301}, format="json")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["description"]


def test_update_own_type_without_description_clears_it(alice_client, stats_data):
    t = stats_data.alice_market

    response = alice_client.put(f"{URL}{t.id}/", {"name": "Market"}, format="json")

    assert response.status_code == 200
    assert response.json() == {"id": t.id, "name": "Market", "description": ""}
    t.refresh_from_db()
    assert t.description == ""


def test_update_type_of_other_user_returns_404(alice_client, stats_data):
    t = stats_data.bob_prodavnica

    response = alice_client.put(f"{URL}{t.id}/", {"name": "Preuzet", "description": "x"}, format="json")

    assert response.status_code == 404
    t.refresh_from_db()
    assert t.name == "Prodavnica"


def test_update_type_cannot_change_owner(alice_client, stats_data):
    t = stats_data.alice_market

    alice_client.put(f"{URL}{t.id}/", {"name": "Market", "description": "x", "user": stats_data.bob.id}, format="json")

    t.refresh_from_db()
    assert t.user == stats_data.alice


def test_partial_update_is_not_allowed(alice_client, stats_data):
    assert alice_client.patch(f"{URL}{stats_data.alice_market.id}/", {"name": "x"}, format="json").status_code == 405


def test_delete_own_type(alice_client, stats_data):
    t = stats_data.alice_market

    assert alice_client.delete(f"{URL}{t.id}/").status_code == 204
    assert not CompanyType.objects.filter(id=t.id).exists()
    #* Veza sa preduzećem se briše, tip drugog korisnika ostaje
    assert list(stats_data.c1.type.all()) == [stats_data.bob_prodavnica]


def test_delete_type_of_other_user_returns_404(alice_client, stats_data):
    assert alice_client.delete(f"{URL}{stats_data.bob_prodavnica.id}/").status_code == 404
    assert CompanyType.objects.filter(id=stats_data.bob_prodavnica.id).exists()


def test_delete_unknown_type_returns_404(regular_client):
    assert regular_client.delete(f"{URL}999999/").status_code == 404


def test_type_of_company_endpoint_is_removed(alice_client, stats_data):
    #* Tip korisnika je deo reda liste i detalja preduzeća (ranije 200 sa praznim telom kada tipa nema)
    assert alice_client.get("/api/company/types/company/", {"tin": stats_data.c1.tin}).status_code == 404


# ----------------------------------------------------------
#  Statistika po tipovima: GET /api/stats/company-types/ (golden, skup iz receipt/tests/datasets.py)
# ----------------------------------------------------------

STATS_URL = "/api/stats/company-types/"


def _top(client, order, limit=10):
    return client.get(STATS_URL, {**PERIOD, "order": order, "limit": limit}).json()


def test_top_types_regular(alice_client, auth_client, stats_data):
    expected = [
        {"companyType": "Market", "receiptCount": 3, "priceSum": 4120.0},
        {"companyType": "Apoteka", "receiptCount": 1, "priceSum": 250.5},
    ]
    bob = auth_client(stats_data.bob)

    assert_json(_top(alice_client, "spent"), expected)
    assert_json(_top(alice_client, "visits"), expected)
    assert_json(_top(alice_client, "spent", limit=1), expected[:1])
    assert_json(_top(bob, "spent"), [{"companyType": "Prodavnica", "receiptCount": 2, "priceSum": 1500.0}])


def test_top_types_admin_is_empty(admin_api_client, admin_user, stats_data):
    #* Tipovi su lični: ADMIN nema statistiku po tipovima (FE sakriva tu sekciju), čak ni kada je
    #* sam napravio tip
    admin_type = CompanyTypeFactory(user=admin_user, name="Admin tip")
    stats_data.c1.type.add(admin_type)

    assert_json(_top(admin_api_client, "spent"), [])
    assert_json(_top(admin_api_client, "visits"), [])


def test_types_of_regular_count_every_own_receipt(alice_client, stats_data):
    #* Dva računa korisnika sa istim linkom se računaju oba (kao u ostaloj REGULAR statistici)
    d = stats_data
    ReceiptFactory(user=d.alice, date=local(2025, 6, 1, 10, 0), companyUnit=d.u3, totalPrice="100.00", link=d.a2.link)

    assert_json(_top(alice_client, "visits"), [
        {"companyType": "Market", "receiptCount": 3, "priceSum": 4120.0},
        {"companyType": "Apoteka", "receiptCount": 2, "priceSum": 350.5},
    ])


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"dateTo": "2025-12-31", "order": "spent", "limit": 5}, "dateFrom", id="bez-datuma-od"),
        pytest.param({**PERIOD, "order": "visits", "limit": "x"}, "limit", id="limit-nije-broj"),
    ],
)
def test_top_types_bad_params_return_400(regular_client, params, field):
    response = regular_client.get(STATS_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == [field]


@pytest.mark.parametrize("path", ["/api/company/types/most-spent/", "/api/company/types/most-visited/"])
def test_old_type_statistics_endpoints_are_removed(regular_client, path):
    assert regular_client.get(path, {**PERIOD, "limit": 5}).status_code == 404
