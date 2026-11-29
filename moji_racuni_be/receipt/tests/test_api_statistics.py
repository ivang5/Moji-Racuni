"""
"Golden" testovi statistike: tačni brojevi na determinističkom skupu (receipt/tests/datasets.py).

Na ove testove se oslanja svaki refaktor upita: odgovori moraju ostati identični, uključujući
redosled i tip vrednosti (DECIMAL iz baze -> JSON broj, popunjene "prazne" vrednosti -> 0).
Svako namerno odstupanje (ispravka baga) se dokumentuje izmenom testa uz komentar.
"""
import base64
import datetime as dt

import pytest

from moji_racuni_be.query_params import period
from receipt import statistics
from receipt.services.plots import time_series_data
from receipt.tests.datasets import PERIOD, assert_json, by_hour, by_month, by_weekday
from receipt.tests.factories import ItemFactory, ReceiptFactory, utc

pytestmark = pytest.mark.django_db


@pytest.fixture
def alice_client(auth_client, stats_data):
    return auth_client(stats_data.alice)


@pytest.fixture
def bob_client(auth_client, stats_data):
    return auth_client(stats_data.bob)


@pytest.fixture
def admin_stats_client(auth_client, stats_data):
    return auth_client(stats_data.admin)


def _get(client, path, **params):
    response = client.get(path, {**PERIOD, **params})
    assert response.status_code == 200, response.content
    return response.json()


# ----------------------------------------------------------
#  /api/receipts/total-spent/, most-spent-day/
# ----------------------------------------------------------

def test_total_spent_regular(alice_client):
    assert_json(_get(alice_client, "/api/receipts/total-spent/"), {
        "totalSpent": 4370.5,
        "totalSpentVat": 643.57,
        "receiptsCount": 4,
        "mostSpentReceipt": 3000.0,
        "avgSpentReceipt": 1092.625,
    })


def test_total_spent_other_regular_sees_only_own_receipts(bob_client):
    assert_json(_get(bob_client, "/api/receipts/total-spent/"), {
        "totalSpent": 1500.0,
        "totalSpentVat": 136.36,
        "receiptsCount": 2,
        "mostSpentReceipt": 1000.0,
        "avgSpentReceipt": 750.0,
    })


def test_total_spent_admin_deduplicates_receipts_by_link(admin_stats_client):
    #* A1 i B1 imaju isti link -> računa se samo jednom (MIN(id) = A1)
    assert_json(_get(admin_stats_client, "/api/receipts/total-spent/"), {
        "totalSpent": 4870.5,
        "totalSpentVat": 689.02,
        "receiptsCount": 5,
        "mostSpentReceipt": 3000.0,
        "avgSpentReceipt": 974.1,
    })


def test_admin_deduplicates_by_invoice_number_and_by_link_without_it(admin_api_client, regular_user, other_regular_user):
    #* Isti PFR broj -> isti račun i kada su linkovi različiti (stari link kako je unet, nov normalizovan)
    ReceiptFactory(user=regular_user, invoiceNumber="ABC-1", link="https://suf.purs.gov.rs/v/?vl=X%2B1", totalPrice="100.00", date=utc(2025, 1, 2, 10, 0))
    ReceiptFactory(user=other_regular_user, invoiceNumber="ABC-1", link="https://suf.purs.gov.rs/v/?vl=X+1", totalPrice="100.00", date=utc(2025, 1, 2, 10, 0))
    #* Bez PFR broja (računi uneti pre nego što se čuvao) -> isti link
    ReceiptFactory(user=regular_user, link="https://suf.purs.gov.rs/v/?vl=OLD", totalPrice="20.00", date=utc(2025, 1, 3, 10, 0))
    ReceiptFactory(user=other_regular_user, link="https://suf.purs.gov.rs/v/?vl=OLD", totalPrice="20.00", date=utc(2025, 1, 3, 10, 0))
    #* Isti link, a različit PFR broj -> različiti računi
    ReceiptFactory(user=regular_user, invoiceNumber="ABC-2", link="https://suf.purs.gov.rs/v/?vl=SAME", totalPrice="3.00", date=utc(2025, 1, 4, 10, 0))
    ReceiptFactory(user=other_regular_user, invoiceNumber="ABC-3", link="https://suf.purs.gov.rs/v/?vl=SAME", totalPrice="3.00", date=utc(2025, 1, 4, 10, 0))

    body = _get(admin_api_client, "/api/receipts/total-spent/")

    #* Ranije se deduplikovalo samo po linku: 5 računa (ABC-1 dvaput, ABC-2/ABC-3 jednom)
    assert (body["receiptsCount"], body["totalSpent"]) == (4, 126.0)


def test_total_spent_for_user_without_receipts(regular_client):
    assert_json(_get(regular_client, "/api/receipts/total-spent/"), {
        "totalSpent": None,
        "totalSpentVat": None,
        "receiptsCount": 0,
        "mostSpentReceipt": None,
        "avgSpentReceipt": None,
    })


def test_most_spent_day_regular_and_admin(alice_client, admin_stats_client):
    #* alice: 2025-01-06 = 1250.50, 2025-02-14 = 3000.00, 2025-03-02 = 120.00
    assert_json(_get(alice_client, "/api/receipts/most-spent-day/"), {"mostSpent": 3000.0})
    assert_json(_get(admin_stats_client, "/api/receipts/most-spent-day/"), {"mostSpent": 3000.0})


def test_most_spent_day_sums_receipts_of_the_same_day(alice_client):
    #* Samo januar: dva računa 2025-01-06 (1000.00 + 250.50)
    response = alice_client.get("/api/receipts/most-spent-day/", {"dateFrom": "2025-01-01", "dateTo": "2025-01-31"})

    assert_json(response.json(), {"mostSpent": 1250.5})


# ----------------------------------------------------------
#  Po satima / danima / mesecima
# ----------------------------------------------------------

def test_receipts_count_by_hour(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/hours-count/"), by_hour({9: 2, 18: 1, 0: 1}, "count"))
    assert_json(_get(admin_stats_client, "/api/receipts/hours-count/"), by_hour({9: 2, 13: 1, 18: 1, 0: 1}, "count"))


def test_receipts_count_by_weekday(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/weekdays-count/"), by_weekday({1: 2, 5: 1, 7: 1}, "count"))
    assert_json(_get(admin_stats_client, "/api/receipts/weekdays-count/"), by_weekday({1: 2, 4: 1, 5: 1, 7: 1}, "count"))


def test_receipts_count_by_month(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/months-count/"), by_month({1: 2, 2: 1, 3: 1}, "count"))
    assert_json(_get(admin_stats_client, "/api/receipts/months-count/"), by_month({1: 2, 2: 2, 3: 1}, "count"))


def test_money_spent_by_hour(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/hours-spent/"), by_hour({9: 4000.0, 18: 250.5, 0: 120.0}, "spent"))
    assert_json(_get(admin_stats_client, "/api/receipts/hours-spent/"), by_hour(
        {9: 4000.0, 13: 500.0, 18: 250.5, 0: 120.0}, "spent"
    ))


def test_money_spent_by_weekday(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/weekdays-spent/"), by_weekday({1: 1250.5, 5: 3000.0, 7: 120.0}, "spent"))
    assert_json(_get(admin_stats_client, "/api/receipts/weekdays-spent/"), by_weekday(
        {1: 1250.5, 4: 500.0, 5: 3000.0, 7: 120.0}, "spent"
    ))


def test_money_spent_by_month(alice_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/receipts/months-spent/"), by_month({1: 1250.5, 2: 3000.0, 3: 120.0}, "spent"))
    assert_json(_get(admin_stats_client, "/api/receipts/months-spent/"), by_month({1: 1250.5, 2: 3500.0, 3: 120.0}, "spent"))


def test_empty_period_returns_all_buckets_with_zero(regular_client):
    assert_json(_get(regular_client, "/api/receipts/hours-count/"), by_hour({}, "count"))
    assert_json(_get(regular_client, "/api/receipts/weekdays-spent/"), by_weekday({}, "spent"))
    assert_json(_get(regular_client, "/api/receipts/months-count/"), by_month({}, "count"))


# ----------------------------------------------------------
#  Granice perioda i format datuma koji šalje FE
# ----------------------------------------------------------

def test_date_to_is_compared_as_midnight_so_receipts_on_that_day_are_excluded(regular_client, regular_user):
    #* BETWEEN '2025-03-01' AND '2025-03-31' -> '2025-03-31 00:00:00'; FE zato šalje "sutra" kao dateTo
    ReceiptFactory(user=regular_user, date=utc(2025, 3, 31, 10, 0), totalPrice="100.00")
    ReceiptFactory(user=regular_user, date=utc(2025, 3, 1, 0, 0), totalPrice="50.00")

    in_march = regular_client.get("/api/receipts/total-spent/", {"dateFrom": "2025-03-01", "dateTo": "2025-03-31"})
    with_next_day = regular_client.get("/api/receipts/total-spent/", {"dateFrom": "2025-03-01", "dateTo": "2025-04-01"})

    assert in_march.json()["receiptsCount"] == 1
    assert with_next_day.json()["receiptsCount"] == 2


def test_both_period_bounds_are_inclusive(regular_client, regular_user):
    ReceiptFactory(user=regular_user, date=utc(2025, 3, 1, 0, 0), totalPrice="50.00")
    ReceiptFactory(user=regular_user, date=utc(2025, 4, 1, 0, 0), totalPrice="70.00")
    ReceiptFactory(user=regular_user, date=utc(2025, 4, 1, 0, 0, 1), totalPrice="90.00")

    response = regular_client.get("/api/receipts/total-spent/", {"dateFrom": "2025-03-01", "dateTo": "2025-04-01"})

    assert (response.json()["receiptsCount"], response.json()["totalSpent"]) == (2, 120.0)


@pytest.mark.parametrize("path", ["/api/receipts/total-spent/", "/api/receipts/hours-count/", "/api/companies/visited/"])
@pytest.mark.parametrize(
    "params",
    [{"dateFrom": "2025-1-1x"}, {"dateTo": "31.12.2025"}, {"dateFrom": "2025-02-30"}, {"dateTo": "2025-12-31 10:00"}],
    ids=["visak-znakova", "drugi-format", "nepostojeci-dan", "sa-vremenom"],
)
def test_stat_endpoints_with_invalid_date_return_400(alice_client, path, params):
    #* Ranije je neispravan datum išao direktno u SQL (greška baze -> 500, ili tihi rezultat)
    response = alice_client.get(path, {**PERIOD, **params})

    assert response.status_code == 400
    [field] = params
    assert response.json() == {field: ["Neispravan datum, očekivan format je GGGG-MM-DD."]}


def test_date_to_with_trailing_slash_as_sent_by_fe(alice_client):
    #* statsService.ts šalje "...&dateTo=<datum>/" za hours/weekdays/months endpoint-e
    response = alice_client.get("/api/receipts/hours-count/?dateFrom=2025-01-01&dateTo=2025-12-31/")

    assert response.status_code == 200
    assert_json(response.json(), by_hour({9: 2, 18: 1, 0: 1}, "count"))


STAT_ENDPOINTS = [
    "/api/receipts/total-spent/",
    "/api/receipts/most-spent-day/",
    "/api/receipts/hours-count/",
    "/api/receipts/weekdays-count/",
    "/api/receipts/months-count/",
    "/api/receipts/hours-spent/",
    "/api/receipts/weekdays-spent/",
    "/api/receipts/months-spent/",
    "/api/items/most-items/",
    "/api/companies/visited/",
]


@pytest.mark.parametrize("path", STAT_ENDPOINTS)
@pytest.mark.parametrize("params", [{}, {"dateFrom": "2025-01-01"}, {"dateTo": "2025-12-31"}], ids=["bez-datuma", "bez-dateTo", "bez-dateFrom"])
def test_stat_endpoints_without_dates_return_400(regular_client, path, params):
    assert regular_client.get(path, params).status_code == 400


@pytest.mark.parametrize("path", STAT_ENDPOINTS)
def test_stat_endpoints_require_authentication(api_client, path):
    assert api_client.get(path, PERIOD).status_code == 401


# ----------------------------------------------------------
#  /api/items/most-valuable/, most-items/
# ----------------------------------------------------------

def _item_row(item):
    return {
        "id": item.id,
        "measurementUnit": str(item.measurementUnit),
        "name": item.name,
        "price": float(item.price),
        "quantity": float(item.quantity),
        "receipt": item.receipt_id,
        "vatType": item.vatType,
    }


def test_most_valuable_items_regular(alice_client, stats_data):
    d = stats_data
    #* Najviša cena po nazivu u periodu; mleko 999.99 sa računa van perioda se ne računa
    expected = [d.a3.items[0], d.a1.items[2], d.a2.items[0], d.a1.items[0], d.a1.items[1]]

    assert_json(_get(alice_client, "/api/items/most-valuable/", limit=10), [_item_row(i) for i in expected])
    assert_json(_get(alice_client, "/api/items/most-valuable/", limit=3), [_item_row(i) for i in expected[:3]])


def test_most_valuable_items_admin_uses_deduplicated_receipts(admin_stats_client, stats_data):
    d = stats_data
    #* B1 (isti link kao A1) se izbacuje -> stavke sa A1, ne sa B1 (bez dedup-a bi pobedio veći id, tj. B1)
    expected = [d.a3.items[0], d.a1.items[2], d.a2.items[0], d.a1.items[0], d.a1.items[1], d.b2.items[0]]

    assert_json(_get(admin_stats_client, "/api/items/most-valuable/", limit=10), [_item_row(i) for i in expected])


LIMIT_ENDPOINTS = [
    "/api/items/most-valuable/",
    "/api/companies/most-spent/",
    "/api/companies/most-visited/",
    "/api/company/types/most-spent/",
    "/api/company/types/most-visited/",
    "/api/receipts/plot/",
]


@pytest.mark.parametrize("path", LIMIT_ENDPOINTS)
@pytest.mark.parametrize("limit", ["x", "0", "-1", "51", "1.5", None], ids=["tekst", "nula", "negativan", "preko-50", "decimalni", "bez-limita"])
def test_limit_endpoints_with_invalid_limit_return_400(alice_client, path, limit):
    #* Ranije: bez limita -> TypeError (500), negativan -> greška SQL-a (500), bez gornje granice
    params = dict(PERIOD) if limit is None else {**PERIOD, "limit": limit}

    response = alice_client.get(path, params)

    assert response.status_code == 400
    assert "limit" in response.json()


@pytest.mark.parametrize("path", LIMIT_ENDPOINTS[:-1])
def test_limit_endpoints_accept_limit_50(alice_client, path):
    assert alice_client.get(path, {**PERIOD, "limit": 50}).status_code == 200


def test_most_valuable_items_group_names_by_collation_and_break_ties_by_id(alice_client, stats_data):
    d = stats_data
    #* "MLEKO" i "mleko" su isti naziv (utf8mb4_unicode_ci); kod iste cene pobeđuje stavka sa većim id-jem
    receipt = ReceiptFactory(user=d.alice, date=utc(2025, 5, 5, 10, 0), companyUnit=d.u1, totalPrice="3130.00")
    mleko = ItemFactory(receipt=receipt, name="MLEKO", price="130.00")
    televizor = ItemFactory(receipt=receipt, name="televizor", price="3000.00")

    rows = _get(alice_client, "/api/items/most-valuable/", limit=10)

    assert [row["id"] for row in rows] == [
        televizor.id, d.a1.items[2].id, d.a2.items[0].id, mleko.id, d.a1.items[1].id,
    ]


def test_most_items_on_receipt(alice_client, bob_client, admin_stats_client):
    assert_json(_get(alice_client, "/api/items/most-items/"), {"mostItems": 3, "avgItems": 1.75})
    assert_json(_get(bob_client, "/api/items/most-items/"), {"mostItems": 3, "avgItems": 2.0})
    #* ADMIN: deduplikovani računi kao u ostaloj statistici (B1 se ne računa): (3+1+1+2+1)/5.
    #* Ranije ovde nije bilo deduplikacije pa je B1 ulazio u prosek: (3+1+1+2+3+1)/6 = 1.8333
    assert_json(_get(admin_stats_client, "/api/items/most-items/"), {"mostItems": 3, "avgItems": 1.6})


# ----------------------------------------------------------
#  /api/receipts/plot/ (PDF statistika)
# ----------------------------------------------------------

def test_plot_returns_five_base64_png_images(alice_client, monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)

    body = _get(alice_client, "/api/receipts/plot/", limit=10)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}
    for image in body.values():
        assert base64.b64decode(image).startswith(b"\x89PNG\r\n\x1a\n")
    #* Slike se prave u memoriji, ništa se ne upisuje na disk
    assert list(tmp_path.iterdir()) == []


def test_plot_for_admin_without_company_types(admin_api_client, stats_data):
    #* ADMIN nema svoje tipove preduzeća (prazni pie grafikoni), ranije je to bio 500
    body = _get(admin_api_client, "/api/receipts/plot/", limit=10)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}


def test_plot_for_user_without_receipts(regular_client):
    body = _get(regular_client, "/api/receipts/plot/", limit=10)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}


def test_plot_requires_authentication(api_client):
    assert api_client.get("/api/receipts/plot/", {**PERIOD, "limit": 10}).status_code == 401


def test_plot_without_limit_returns_400(alice_client):
    assert alice_client.get("/api/receipts/plot/", PERIOD).status_code == 400


def test_plot_data_for_hours_follows_bucket_numbers(stats_data):
    #* PDF: labela se pravi iz hourNum, pa vrednosti nisu pomerene (ranije je 00:00 nosio vrednost za 01h)
    year_2025 = period({"dateFrom": dt.date(2025, 1, 1), "dateTo": dt.date(2025, 12, 31)})

    rows = statistics.receipts_by_time(stats_data.alice, year_2025, "hour")
    labels, counts, spent = time_series_data(rows, "hour")

    assert labels == [f"{h:02d}:00" for h in [*range(1, 24), 0]]
    by_label = dict(zip(labels, zip(counts, spent)))
    assert by_label["09:00"] == (2, 4000)
    assert by_label["00:00"] == (1, 120)
    assert by_label["01:00"] == (0, 0)
