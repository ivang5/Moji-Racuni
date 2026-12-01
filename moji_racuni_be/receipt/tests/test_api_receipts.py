"""
Testovi: računi (lista, detalji, poslednji račun, brisanje).
Unos računa preko linka je u test_api_receipt_import.py.
"""
import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from company.tests.factories import CompanyFactory, CompanyUnitFactory
from receipt.models import Item, Receipt
from receipt.tests.datasets import PERIOD, assert_json
from receipt.tests.factories import ItemFactory, ReceiptFactory, local

pytestmark = pytest.mark.django_db

LIST_URL = "/api/receipts/"

def _ids(rows):
    return [row["id"] for row in rows]


def _a1_detail(d):
    return {
        "id": d.a1.id,
        "date": "2025-01-06T09:15:00+01:00",
        "link": d.a1.link,
        "invoiceNumber": None,
        "totalPrice": 1000.0,
        "totalVat": 90.91,
        "items": [
            {"id": item.id, "measurementUnit": str(item.measurementUnit), "vatType": int(item.vatType), "name": item.name,
             "price": float(item.price), "quantity": float(item.quantity)}
            for item in d.a1.items
        ],
        "companyUnit": {
            "id": d.u1.id, "name": "Alfa Market 1", "address": "Bulevar Oslobođenja 1", "place": "Novi Sad",
            "municipality": "Novi Sad", "category": "Promet\nProdaja",
        },
        "company": {"tin": 100000001, "name": "Alfa Market", "image": None},
    }


# ----------------------------------------------------------
#  GET /api/receipts/ (lista)
# ----------------------------------------------------------

#* Računi iz 2025. (bez A_OUT), od najstarijeg
PERIOD_OLDEST_FIRST = {**PERIOD, "sort": "date"}


def _names(d, rows):
    by_id = {getattr(d, name).id: name for name in ("a1", "a2", "a3", "a4", "a_out", "b1", "b2")}
    return [by_id[row["id"]] for row in rows]


def test_receipts_list_without_params_returns_all_newest_first(auth_client, stats_data):
    d = stats_data

    response = auth_client(d.alice).get(LIST_URL)

    assert response.status_code == 200
    body = response.json()
    assert (body["page"], body["pageCount"], body["count"]) == (1, 1, 5)
    #* Svi parametri su opcioni: bez perioda i cene, podrazumevano sortiranje je od najnovijeg; B1/B2 su tuđi
    assert _names(d, body["results"]) == ["a4", "a3", "a2", "a1", "a_out"]


def test_receipts_list_row_shape(auth_client, stats_data):
    d = stats_data

    row = auth_client(d.alice).get(LIST_URL, PERIOD_OLDEST_FIRST).json()["results"][0]

    #* Red ima sve što kartica prikazuje (ranije je kartica dohvatala prodajno mesto i sve stavke).
    #* Isti oblik vrednosti kao detalj: DECIMAL -> broj, datum sa pomakom lokalne zone
    assert_json(row, {
        "id": d.a1.id,
        "date": "2025-01-06T09:15:00+01:00",
        "invoiceNumber": None,
        "totalPrice": 1000.0,
        "totalVat": 90.91,
        "unitName": "Alfa Market 1",
        "companyName": "Alfa Market",
        "companyTin": 100000001,
        "itemsCount": 3,
    })


def test_receipts_list_old_filter_path_is_removed(regular_client):
    #* Lista je na korenu resursa (GET /api/receipts/); ranije /api/receipts/filter/
    assert regular_client.get("/api/receipts/filter/", PERIOD).status_code == 404


@pytest.mark.parametrize(
    "params, expected",
    [
        pytest.param({"q": "apoteka"}, ["a2"], id="naziv-prodajnog-mesta-case-insensitive"),
        pytest.param({"q": "ALFA"}, ["a1", "a3", "a4"], id="naziv-preduzeca"),
        pytest.param({"q": "beta apoteka"}, ["a2"], id="naziv-preduzeca-vise-reci"),
        pytest.param({"q": "  market 2 "}, ["a3"], id="razmaci-na-krajevima"),
        pytest.param({"q": "100000002"}, ["a2"], id="pib"),
        pytest.param({"q": "1000000"}, ["a1", "a2", "a3", "a4"], id="pib-prefiks"),
        pytest.param({"q": ""}, ["a1", "a2", "a3", "a4"], id="prazna-pretraga"),
        pytest.param({"priceFrom": 200, "priceTo": 1000}, ["a1", "a2"], id="iznos-od-do-ukljucivo"),
        pytest.param({"priceFrom": "1000.00"}, ["a1", "a3"], id="samo-iznos-od"),
        pytest.param({"priceTo": "250.5"}, ["a2", "a4"], id="samo-iznos-do"),
        pytest.param({"dateFrom": "2025-02-01", "dateTo": "2025-03-01"}, ["a3"], id="period"),
        pytest.param({"q": "alfa", "priceFrom": 500}, ["a1", "a3"], id="pretraga-i-iznos"),
        pytest.param({"sort": "-totalPrice"}, ["a3", "a1", "a2", "a4"], id="sort-iznos-opadajuce"),
        pytest.param({"sort": "totalVat"}, ["a4", "a2", "a1", "a3"], id="sort-pdv"),
        #* Isti PIB: noviji račun prvi
        pytest.param({"sort": "tin"}, ["a4", "a3", "a1", "a2"], id="sort-pib"),
        pytest.param({"sort": "-date"}, ["a4", "a3", "a2", "a1"], id="sort-najnoviji"),
    ],
)
def test_receipts_list_params(auth_client, stats_data, params, expected):
    d = stats_data

    rows = auth_client(stats_data.alice).get(LIST_URL, {**PERIOD_OLDEST_FIRST, **params}).json()["results"]

    assert _names(d, rows) == expected


@pytest.mark.parametrize(
    "params, expected",
    [
        pytest.param({"dateFrom": "2025-02-01"}, ["a3", "a4"], id="samo-datum-od"),
        pytest.param({"dateTo": "2025-01-07"}, ["a_out", "a1", "a2"], id="samo-datum-do"),
    ],
)
def test_receipts_list_with_one_period_bound(auth_client, stats_data, params, expected):
    #* Granica koja nije zadata ne ograničava listu
    d = stats_data

    rows = auth_client(d.alice).get(LIST_URL, {"sort": "date", **params}).json()["results"]

    assert _names(d, rows) == expected


def test_receipts_list_by_exact_id(auth_client, stats_data):
    #* Ceo broj je i id računa i početak PIB-a (id 1, 10, 100... je i početak PIB-a 100000001)
    d = stats_data
    q = str(d.a3.id)
    receipts = [d.a1, d.a2, d.a3, d.a4]
    expected = [r.id for r in receipts if r.id == d.a3.id or str(r.companyUnit.company_id).startswith(q)]

    rows = auth_client(d.alice).get(LIST_URL, {**PERIOD_OLDEST_FIRST, "q": q}).json()["results"]

    assert d.a3.id in _ids(rows)
    assert _ids(rows) == expected


def test_receipts_list_period_uses_local_midnight(regular_client, regular_user):
    #* 00:30 po lokalnom vremenu je 23:30 UTC prethodnog dana; pripada danu po lokalnom vremenu
    receipt = ReceiptFactory(user=regular_user, date=local(2025, 3, 2, 0, 30))

    in_day = regular_client.get(LIST_URL, {"dateFrom": "2025-03-02", "dateTo": "2025-03-03"}).json()
    day_before = regular_client.get(LIST_URL, {"dateFrom": "2025-03-01", "dateTo": "2025-03-02"}).json()
    from_day = regular_client.get(LIST_URL, {"dateFrom": "2025-03-02"}).json()
    until_day = regular_client.get(LIST_URL, {"dateTo": "2025-03-02"}).json()

    assert _ids(in_day["results"]) == [receipt.id]
    assert day_before["results"] == []
    assert _ids(from_day["results"]) == [receipt.id]
    assert until_day["results"] == []


def test_receipts_list_sort_by_unit_name(auth_client, stats_data):
    d = stats_data

    rows = auth_client(d.alice).get(LIST_URL, {**PERIOD, "sort": "-unitName"}).json()["results"]

    #* Isti naziv prodajnog mesta (A1, A4): noviji račun prvi
    assert [row["unitName"] for row in rows] == ["Beta Apoteka Centar", "Alfa Market 2", "Alfa Market 1", "Alfa Market 1"]
    assert _names(d, rows) == ["a2", "a3", "a4", "a1"]


def test_receipts_list_admin_deduplicates(admin_api_client, stats_data):
    d = stats_data

    rows = admin_api_client.get(LIST_URL, PERIOD_OLDEST_FIRST).json()["results"]

    assert _names(d, rows) == ["a1", "a2", "a3", "b2", "a4"]


def test_receipts_list_admin_searches_receipts_of_all_users(admin_api_client, stats_data):
    d = stats_data

    rows = admin_api_client.get(LIST_URL, {**PERIOD_OLDEST_FIRST, "q": "gama"}).json()["results"]

    assert _names(d, rows) == ["b2"]


def test_receipts_list_pagination(regular_client, regular_user):
    receipts = [ReceiptFactory(user=regular_user, date=local(2025, 1, 1 + i, 12, 0)) for i in range(13)]

    page1 = regular_client.get(LIST_URL).json()
    page2 = regular_client.get(LIST_URL, {"page": 2}).json()

    assert (page1["page"], page1["pageCount"], page1["count"], len(page1["results"])) == (1, 2, 13, 12)
    #* Od najnovijeg: na drugoj strani je najstariji račun
    assert (page2["page"], _ids(page2["results"])) == (2, [receipts[0].id])


@pytest.mark.parametrize("page", ["0", "3", "abc", "-1"])
def test_receipts_list_invalid_page_returns_first_page(regular_client, regular_user, page):
    ReceiptFactory(user=regular_user, date=local(2025, 1, 6, 9, 15))

    body = regular_client.get(LIST_URL, {"page": page}).json()

    assert (body["page"], body["pageCount"], body["count"], len(body["results"])) == (1, 1, 1, 1)


def test_receipts_list_empty(regular_client):
    body = regular_client.get(LIST_URL).json()

    assert body == {"results": [], "page": 1, "pageCount": 1, "count": 0}


def test_receipts_list_with_unknown_sort_returns_400(regular_client):
    response = regular_client.get(LIST_URL, {"sort": "nepostojeca_kolona"})

    assert response.status_code == 400
    assert response.json() == {
        "code": "VALIDATION_ERROR",
        "detail": "Podaci nisu ispravni.",
        "fieldErrors": {"sort": ['Nepodržana vrednost "nepostojeca_kolona".']},
    }


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"priceFrom": "abc"}, "priceFrom", id="cena-nije-broj"),
        pytest.param({"priceTo": "NaN"}, "priceTo", id="cena-nan"),
        pytest.param({"priceFrom": "-1"}, "priceFrom", id="negativna-cena"),
        pytest.param({"priceFrom": "500", "priceTo": "100"}, "priceTo", id="cena-od-vece-od-do"),
        pytest.param({"dateFrom": "2025-13-01"}, "dateFrom", id="nepostojeci-datum"),
        pytest.param({"dateTo": "danas"}, "dateTo", id="datum-tekst"),
        pytest.param({"dateTo": "2025-12-31/"}, "dateTo", id="datum-sa-kosom-crtom"),
        pytest.param({"dateFrom": "2025-12-31", "dateTo": "2025-01-01"}, "dateTo", id="od-posle-do"),
        pytest.param({"sort": "date,-totalPrice"}, "sort", id="vise-polja"),
        pytest.param({"sort": "--date"}, "sort", id="dupli-minus"),
        pytest.param({"sort": "companyUnit__name"}, "sort", id="kolona-van-liste"),
        pytest.param({"q": "x" * 101}, "q", id="predugacka-pretraga"),
    ],
)
def test_receipts_list_with_invalid_params_returns_400(regular_client, params, field):
    response = regular_client.get(LIST_URL, params)

    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert list(response.json()["fieldErrors"]) == [field]


def test_receipts_list_empty_params_are_ignored(auth_client, stats_data):
    #* Prazan parametar je isto što i parametar koji nije poslat (podrazumevano sortiranje, bez filtera)
    d = stats_data
    client = auth_client(d.alice)

    params = {"q": "", "sort": "", "dateFrom": "", "dateTo": "", "priceFrom": "", "priceTo": ""}
    rows = client.get(LIST_URL, params).json()["results"]

    assert _names(d, rows) == ["a4", "a3", "a2", "a1", "a_out"]


@pytest.mark.parametrize("value", ["12a", "-1", "1.5", "1%", "99999999999999999999999", "abc"])
def test_receipts_list_search_without_match_finds_nothing(auth_client, stats_data, value):
    rows = auth_client(stats_data.alice).get(LIST_URL, {"q": value}).json()["results"]

    assert rows == []


def test_receipts_list_search_wildcards_are_literal(auth_client, stats_data):
    #* "_" i "%" unutar teksta pretrage nisu džokeri
    client = auth_client(stats_data.alice)

    assert client.get(LIST_URL, {"q": "Alfa_Market"}).json()["results"] == []
    assert client.get(LIST_URL, {"q": "Alfa%1"}).json()["results"] == []
    assert client.get(LIST_URL, {"q": "%"}).json()["results"] == []
    assert client.get(LIST_URL, {"q": "_"}).json()["results"] == []


@pytest.mark.parametrize(
    "q",
    [
        pytest.param("50%", id="procenat"),
        pytest.param("_akcija_", id="donja-crta"),
        pytest.param("M&M", id="ampersand"),
        pytest.param("#7", id="taraba"),
        pytest.param("ćevapdžinica", id="dijakritici"),
        pytest.param("cevapdzinica", id="bez-dijakritika"),
        pytest.param("ЋЕВАПЏИНИЦА", id="cirilica"),
    ],
)
def test_receipts_list_search_special_characters(regular_client, regular_user, q):
    #* Nazivi se čuvaju latinicom; tekst unet ćirilicom se traži i preslovljen
    unit = CompanyUnitFactory(
        name="M&M #7 Ćevapdžinica 50% _akcija_", company=CompanyFactory(tin=987654321, name="Roštilj M&M")
    )
    receipt = ReceiptFactory(user=regular_user, companyUnit=unit)
    ReceiptFactory(user=regular_user)

    rows = regular_client.get(LIST_URL, {"q": q}).json()["results"]

    assert _ids(rows) == [receipt.id]


def test_receipts_list_reads_only_one_page_from_database(regular_client, regular_user):
    for i in range(30):
        ReceiptFactory(user=regular_user, date=local(2025, 1, 1 + i, 12, 0))

    with CaptureQueriesContext(connection) as ctx:
        body = regular_client.get(LIST_URL, {"page": 2}).json()

    assert (body["page"], body["pageCount"], len(body["results"])) == (2, 3, 12)
    #* COUNT za broj stranica + jedan upit sa LIMIT/OFFSET (ne čita se cela tabela)
    receipt_queries = [q["sql"] for q in ctx.captured_queries if "receipt_receipt" in q["sql"]]
    assert len(receipt_queries) == 2
    assert "COUNT(" in receipt_queries[0]
    assert "LIMIT 12 OFFSET 12" in receipt_queries[1]


@pytest.mark.parametrize("receipts_count", [1, 12])
def test_receipts_list_query_count_does_not_depend_on_rows(regular_client, regular_user, django_assert_num_queries, receipts_count):
    #* Prijava (korisnik iz tokena) + COUNT + stranica; naziv prodajnog mesta, preduzeće i broj stavki su u istom upitu
    for i in range(receipts_count):
        ItemFactory.create_batch(2, receipt=ReceiptFactory(user=regular_user, date=local(2025, 1, 1 + i, 12, 0)))

    with django_assert_num_queries(3):
        body = regular_client.get(LIST_URL, {"q": "mesto", "priceFrom": 0}).json()

    assert len(body["results"]) == receipts_count
    assert {row["itemsCount"] for row in body["results"]} == {2}


def test_receipts_list_pages_are_stable_for_equal_sort_values(regular_client, regular_user):
    #* Isti datum kod svih računa: drugi ključ sortiranja (id) sprečava ponavljanje/preskakanje između stranica
    receipts = [ReceiptFactory(user=regular_user, date=local(2025, 1, 1, 12, 0)) for _ in range(13)]

    page1 = regular_client.get(LIST_URL, {"sort": "date"}).json()["results"]
    page2 = regular_client.get(LIST_URL, {"sort": "date", "page": 2}).json()["results"]

    assert _ids(page1) + _ids(page2) == [r.id for r in receipts]


def test_receipts_list_for_anonymous_returns_401(api_client):
    response = api_client.get(LIST_URL)

    assert response.status_code == 401
    assert response.json() == {"code": "NOT_AUTHENTICATED", "detail": "Niste prijavljeni."}


# ----------------------------------------------------------
#  GET /api/receipts/<id>/
# ----------------------------------------------------------

def test_receipt_retrieve_has_items_unit_and_company(auth_client, stats_data):
    d = stats_data

    response = auth_client(d.alice).get(f"/api/receipts/{d.a1.id}/")

    assert response.status_code == 200
    #* Jedan zahtev umesto četiri (račun, stavke, prodajno mesto, preduzeće)
    assert_json(response.json(), _a1_detail(d))


def test_receipt_retrieve_query_count(regular_client, regular_user, django_assert_num_queries):
    receipt = ReceiptFactory(user=regular_user)
    ItemFactory.create_batch(5, receipt=receipt)

    #* Prijava + račun sa prodajnim mestom i preduzećem + stavke
    with django_assert_num_queries(3):
        body = regular_client.get(f"/api/receipts/{receipt.id}/").json()

    assert len(body["items"]) == 5


def test_receipt_retrieve_without_unit(regular_client, regular_user):
    #* Prodajno mesto se može obrisati (SET_NULL)
    receipt = ReceiptFactory(user=regular_user, companyUnit=None)

    body = regular_client.get(f"/api/receipts/{receipt.id}/").json()

    assert (body["companyUnit"], body["company"]) == (None, None)


def test_receipt_retrieve_of_other_user_returns_404(regular_client, other_regular_user):
    receipt = ReceiptFactory(user=other_regular_user)

    response = regular_client.get(f"/api/receipts/{receipt.id}/")

    assert response.status_code == 404
    assert response.json() == {"code": "NOT_FOUND", "detail": "Traženi podatak ne postoji."}


def test_receipt_retrieve_admin_sees_any_receipt(admin_api_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)

    assert admin_api_client.get(f"/api/receipts/{receipt.id}/").status_code == 200


@pytest.mark.parametrize("receipt_id", ["999999", "abc"], ids=["nepostojeci", "neispravan"])
def test_receipt_retrieve_unknown_returns_404(regular_client, receipt_id):
    response = regular_client.get(f"/api/receipts/{receipt_id}/")

    assert response.status_code == 404
    assert response.json()["code"] == "NOT_FOUND"


# ----------------------------------------------------------
#  GET /api/receipts/last/
# ----------------------------------------------------------

def test_last_receipt_is_latest_by_date(auth_client, stats_data):
    d = stats_data

    response = auth_client(d.alice).get("/api/receipts/last/")

    assert response.status_code == 200
    #* Isti oblik kao detalj (sa stavkama, prodajnim mestom i preduzećem)
    assert response.json()["id"] == d.a4.id
    assert response.json() == auth_client(d.alice).get(f"/api/receipts/{d.a4.id}/").json()
    assert auth_client(d.bob).get("/api/receipts/last/").json()["id"] == d.b2.id


def test_last_receipt_with_same_date_is_the_last_entered(regular_client, regular_user):
    ReceiptFactory(user=regular_user, date=local(2025, 5, 1, 10, 0))
    later = ReceiptFactory(user=regular_user, date=local(2025, 5, 1, 10, 0))
    ReceiptFactory(user=regular_user, date=local(2025, 4, 30, 10, 0))

    assert regular_client.get("/api/receipts/last/").json()["id"] == later.id


def test_last_receipt_without_receipts_returns_404(regular_client):
    response = regular_client.get("/api/receipts/last/")

    assert response.status_code == 404
    assert response.json() == {"code": "NOT_FOUND", "detail": "Još nemate nijedan račun."}


def test_last_receipt_for_admin_returns_403(admin_api_client):
    #* Prijavljen korisnik bez prava dobija 403 (401 je samo za neprijavljenog)
    response = admin_api_client.get("/api/receipts/last/")

    assert response.status_code == 403
    assert response.json() == {"code": "PERMISSION_DENIED", "detail": "Nemate pravo na ovu akciju."}


# ----------------------------------------------------------
#  DELETE /api/receipts/<id>/
# ----------------------------------------------------------

def test_delete_own_receipt_deletes_items(regular_client, regular_user):
    item = ItemFactory(receipt__user=regular_user)

    response = regular_client.delete(f"/api/receipts/{item.receipt_id}/")

    assert response.status_code == 204
    assert not Receipt.objects.filter(id=item.receipt_id).exists()
    assert not Item.objects.filter(id=item.id).exists()


def test_delete_receipt_of_other_user_returns_404(regular_client, other_regular_user):
    receipt = ReceiptFactory(user=other_regular_user)

    assert regular_client.delete(f"/api/receipts/{receipt.id}/").status_code == 404
    assert Receipt.objects.filter(id=receipt.id).exists()


def test_admin_cannot_delete_receipt_of_user(admin_api_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)

    assert admin_api_client.delete(f"/api/receipts/{receipt.id}/").status_code == 404
    assert Receipt.objects.filter(id=receipt.id).exists()


@pytest.mark.parametrize("method", ["put", "patch"])
def test_receipt_cannot_be_changed(regular_client, regular_user, method):
    #* Račun nastaje samo uvozom sa PURS-a
    receipt = ReceiptFactory(user=regular_user)

    response = getattr(regular_client, method)(f"/api/receipts/{receipt.id}/", {"totalPrice": 1}, format="json")

    assert response.status_code == 405
    assert response.json()["code"] == "METHOD_NOT_ALLOWED"
