"""
"Golden" testovi statistike: tačni brojevi na determinističkom skupu (receipt/tests/datasets.py).

Na ove testove se oslanja svaki refaktor upita: odgovori moraju ostati identični, uključujući
redosled i tip vrednosti (DECIMAL -> JSON broj, popunjene "prazne" vrednosti -> 0).
Svako namerno odstupanje (ispravka baga) se dokumentuje izmenom testa uz komentar.

Sat, dan u nedelji, mesec i datum se računaju po lokalnom vremenu (Europe/Belgrade), a u bazi je UTC.
"""
import base64
import datetime as dt

import pytest

from moji_racuni_be.query_params import period
from receipt import statistics
from receipt.services.plots import time_series_data
from receipt.tests.datasets import HOURS_ORDER, MONTHS_ORDER, PERIOD, WEEKDAYS_ORDER, assert_json, by_bucket
from receipt.tests.factories import ItemFactory, ReceiptFactory, local

pytestmark = pytest.mark.django_db

SUMMARY_URL = "/api/stats/summary/"
TIME_SERIES_URL = "/api/stats/time-series/"
ITEMS_URL = "/api/stats/items/"
PLOTS_URL = "/api/stats/plots/"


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


def _item_row(item):
    return {
        "id": item.id,
        "measurementUnit": str(item.measurementUnit),
        "vatType": int(item.vatType),
        "name": item.name,
        "price": float(item.price),
        "quantity": float(item.quantity),
        "receipt": item.receipt_id,
    }


def _company_row(receipt_count, price_sum, unit_count, tin, name):
    return {"companyTin": tin, "companyName": name, "receiptCount": receipt_count, "priceSum": price_sum, "unitCount": unit_count}


# ----------------------------------------------------------
#  GET /api/stats/summary/ (početna strana, Statistika, PDF)
# ----------------------------------------------------------

def test_summary_regular(alice_client, stats_data):
    #* Ranije 6 zahteva: total-spent, most-spent-day, companies/visited, companies/most-visited (limit 1),
    #* items/most-valuable (limit 1), items/most-items
    assert_json(_get(alice_client, SUMMARY_URL), {
        "totalSpent": 4370.5,
        "totalSpentVat": 643.57,
        "receiptsCount": 4,
        "mostSpentReceipt": 3000.0,
        "avgSpentReceipt": 1092.625,
        #* 2025-01-06 = 1250.50, 2025-02-14 = 3000.00, 2025-03-02 = 120.00
        "mostSpentInADay": 3000.0,
        "companyCount": 2,
        "unitCount": 3,
        "mostItems": 3,
        "avgItems": 1.75,
        "topCompany": _company_row(3, 4120.0, 2, 100000001, "Alfa Market"),
        "topItem": _item_row(stats_data.a3.items[0]),
    })


def test_summary_other_regular_sees_only_own_receipts(bob_client, stats_data):
    assert_json(_get(bob_client, SUMMARY_URL), {
        "totalSpent": 1500.0,
        "totalSpentVat": 136.36,
        "receiptsCount": 2,
        "mostSpentReceipt": 1000.0,
        "avgSpentReceipt": 750.0,
        "mostSpentInADay": 1000.0,
        "companyCount": 2,
        "unitCount": 2,
        "mostItems": 3,
        "avgItems": 2.0,
        #* Isti broj poseta -> sekundarno po iznosu
        "topCompany": _company_row(1, 1000.0, 1, 100000001, "Alfa Market"),
        "topItem": _item_row(stats_data.b1.items[2]),
    })


def test_summary_admin_deduplicates_receipts(admin_stats_client, stats_data):
    #* A1 i B1 su isti račun -> računa se samo jednom (MIN(id) = A1). Za companyCount/unitCount B1 ne menja
    #* brojeve (isto prodajno mesto kao A1). mostItems/avgItems: (3+1+1+2+1)/5
    assert_json(_get(admin_stats_client, SUMMARY_URL), {
        "totalSpent": 4870.5,
        "totalSpentVat": 689.02,
        "receiptsCount": 5,
        "mostSpentReceipt": 3000.0,
        "avgSpentReceipt": 974.1,
        "mostSpentInADay": 3000.0,
        "companyCount": 3,
        "unitCount": 4,
        "mostItems": 3,
        "avgItems": 1.6,
        "topCompany": _company_row(3, 4120.0, 2, 100000001, "Alfa Market"),
        "topItem": _item_row(stats_data.a3.items[0]),
    })


def test_admin_deduplicates_by_invoice_number_and_by_link_without_it(admin_api_client, regular_user, other_regular_user):
    #* Isti PFR broj -> isti račun i kada su linkovi različiti (stari link kako je unet, nov normalizovan)
    ReceiptFactory(user=regular_user, invoiceNumber="ABC-1", link="https://suf.purs.gov.rs/v/?vl=X%2B1", totalPrice="100.00", date=local(2025, 1, 2, 10, 0))
    ReceiptFactory(user=other_regular_user, invoiceNumber="ABC-1", link="https://suf.purs.gov.rs/v/?vl=X+1", totalPrice="100.00", date=local(2025, 1, 2, 10, 0))
    #* Bez PFR broja (računi uneti pre nego što se čuvao) -> isti link
    ReceiptFactory(user=regular_user, link="https://suf.purs.gov.rs/v/?vl=OLD", totalPrice="20.00", date=local(2025, 1, 3, 10, 0))
    ReceiptFactory(user=other_regular_user, link="https://suf.purs.gov.rs/v/?vl=OLD", totalPrice="20.00", date=local(2025, 1, 3, 10, 0))
    #* Isti link, a različit PFR broj -> različiti računi
    ReceiptFactory(user=regular_user, invoiceNumber="ABC-2", link="https://suf.purs.gov.rs/v/?vl=SAME", totalPrice="3.00", date=local(2025, 1, 4, 10, 0))
    ReceiptFactory(user=other_regular_user, invoiceNumber="ABC-3", link="https://suf.purs.gov.rs/v/?vl=SAME", totalPrice="3.00", date=local(2025, 1, 4, 10, 0))

    body = _get(admin_api_client, SUMMARY_URL)

    assert (body["receiptsCount"], body["totalSpent"]) == (4, 126.0)


def test_summary_for_user_without_receipts(regular_client):
    assert_json(_get(regular_client, SUMMARY_URL), {
        "totalSpent": None,
        "totalSpentVat": None,
        "receiptsCount": 0,
        "mostSpentReceipt": None,
        "avgSpentReceipt": None,
        "mostSpentInADay": None,
        "companyCount": 0,
        "unitCount": 0,
        "mostItems": None,
        "avgItems": None,
        "topCompany": None,
        "topItem": None,
    })


def test_most_spent_in_a_day_sums_receipts_of_the_same_day(alice_client):
    #* Samo januar: dva računa 2025-01-06 (1000.00 + 250.50)
    body = alice_client.get(SUMMARY_URL, {"dateFrom": "2025-01-01", "dateTo": "2025-01-31"}).json()

    assert body["mostSpentInADay"] == 1250.5


def test_most_spent_in_a_day_uses_local_date(regular_client, regular_user):
    #* 23:30 i 00:30 po lokalnom vremenu su različiti dani, iako su u UTC-u (22:30 i 23:30) isti dan
    ReceiptFactory(user=regular_user, date=local(2025, 7, 1, 23, 30), totalPrice="100.00")
    ReceiptFactory(user=regular_user, date=local(2025, 7, 2, 0, 30), totalPrice="50.00")

    body = regular_client.get(SUMMARY_URL, {"dateFrom": "2025-07-01", "dateTo": "2025-07-03"}).json()

    assert body["mostSpentInADay"] == 100.0


# ----------------------------------------------------------
#  GET /api/stats/time-series/?unit=hours|weekdays|months
# ----------------------------------------------------------

def _series(client, unit):
    return _get(client, TIME_SERIES_URL, unit=unit)


def test_time_series_by_hour(alice_client, admin_stats_client):
    #* Ranije 6 endpoint-a ({hours,weekdays,months}-{count,spent}); sada broj i iznos u jednom odgovoru
    assert_json(_series(alice_client, "hours"), by_bucket(HOURS_ORDER, {9: 2, 18: 1, 0: 1}, {9: 4000.0, 18: 250.5, 0: 120.0}))
    assert_json(_series(admin_stats_client, "hours"), by_bucket(
        HOURS_ORDER, {9: 2, 13: 1, 18: 1, 0: 1}, {9: 4000.0, 13: 500.0, 18: 250.5, 0: 120.0}
    ))


def test_time_series_by_weekday(alice_client, admin_stats_client):
    assert_json(_series(alice_client, "weekdays"), by_bucket(
        WEEKDAYS_ORDER, {1: 2, 5: 1, 7: 1}, {1: 1250.5, 5: 3000.0, 7: 120.0}
    ))
    assert_json(_series(admin_stats_client, "weekdays"), by_bucket(
        WEEKDAYS_ORDER, {1: 2, 4: 1, 5: 1, 7: 1}, {1: 1250.5, 4: 500.0, 5: 3000.0, 7: 120.0}
    ))


def test_time_series_by_month(alice_client, admin_stats_client):
    assert_json(_series(alice_client, "months"), by_bucket(MONTHS_ORDER, {1: 2, 2: 1, 3: 1}, {1: 1250.5, 2: 3000.0, 3: 120.0}))
    assert_json(_series(admin_stats_client, "months"), by_bucket(
        MONTHS_ORDER, {1: 2, 2: 2, 3: 1}, {1: 1250.5, 2: 3500.0, 3: 120.0}
    ))


def test_empty_period_returns_all_buckets_with_zero(regular_client):
    assert_json(_series(regular_client, "hours"), by_bucket(HOURS_ORDER, {}, {}))
    assert_json(_series(regular_client, "weekdays"), by_bucket(WEEKDAYS_ORDER, {}, {}))
    assert_json(_series(regular_client, "months"), by_bucket(MONTHS_ORDER, {}, {}))


def test_time_series_use_local_time_in_summer_and_winter(regular_client, regular_user):
    #* Leto (UTC+2): 2025-07-01 00:30 lokalno = 2025-06-30 22:30 UTC -> sat 0, utorak, jul.
    #* Zima (UTC+1): 2025-01-06 09:15 lokalno = 08:15 UTC -> sat 9
    ReceiptFactory(user=regular_user, date=local(2025, 7, 1, 0, 30), totalPrice="10.00")
    ReceiptFactory(user=regular_user, date=local(2025, 1, 6, 9, 15), totalPrice="20.00")

    def counts(unit):
        return {row["bucket"]: row["count"] for row in _series(regular_client, unit) if row["count"]}

    assert counts("hours") == {0: 1, 9: 1}
    assert counts("weekdays") == {1: 1, 2: 1}
    assert counts("months") == {1: 1, 7: 1}


@pytest.mark.parametrize("unit", [None, "hour", "days", ""], ids=["bez-unit", "jednina", "nepoznat", "prazan"])
def test_time_series_with_invalid_unit_returns_400(alice_client, unit):
    params = dict(PERIOD) if unit is None else {**PERIOD, "unit": unit}

    response = alice_client.get(TIME_SERIES_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["unit"]


# ----------------------------------------------------------
#  Granice perioda
# ----------------------------------------------------------

def test_date_to_is_compared_as_midnight_so_receipts_on_that_day_are_excluded(regular_client, regular_user):
    #* dateTo je ponoć tog dana (lokalno vreme); FE zato šalje "sutra" kao dateTo
    ReceiptFactory(user=regular_user, date=local(2025, 3, 31, 10, 0), totalPrice="100.00")
    ReceiptFactory(user=regular_user, date=local(2025, 3, 1, 0, 0), totalPrice="50.00")

    in_march = regular_client.get(SUMMARY_URL, {"dateFrom": "2025-03-01", "dateTo": "2025-03-31"})
    with_next_day = regular_client.get(SUMMARY_URL, {"dateFrom": "2025-03-01", "dateTo": "2025-04-01"})

    assert in_march.json()["receiptsCount"] == 1
    assert with_next_day.json()["receiptsCount"] == 2


def test_both_period_bounds_are_inclusive(regular_client, regular_user):
    ReceiptFactory(user=regular_user, date=local(2025, 3, 1, 0, 0), totalPrice="50.00")
    ReceiptFactory(user=regular_user, date=local(2025, 4, 1, 0, 0), totalPrice="70.00")
    ReceiptFactory(user=regular_user, date=local(2025, 4, 1, 0, 0, 1), totalPrice="90.00")

    response = regular_client.get(SUMMARY_URL, {"dateFrom": "2025-03-01", "dateTo": "2025-04-01"})

    assert (response.json()["receiptsCount"], response.json()["totalSpent"]) == (2, 120.0)


def test_period_starts_at_local_midnight(regular_client, regular_user):
    #* 2025-03-01 00:30 lokalno je 2025-02-28 23:30 UTC, a pripada martu
    ReceiptFactory(user=regular_user, date=local(2025, 3, 1, 0, 30), totalPrice="50.00")
    ReceiptFactory(user=regular_user, date=local(2025, 2, 28, 23, 30), totalPrice="70.00")

    body = regular_client.get(SUMMARY_URL, {"dateFrom": "2025-03-01", "dateTo": "2025-04-01"}).json()

    assert (body["receiptsCount"], body["totalSpent"]) == (1, 50.0)


STAT_REQUESTS = [
    (SUMMARY_URL, {}),
    (TIME_SERIES_URL, {"unit": "hours"}),
    ("/api/stats/companies/", {"order": "spent", "limit": 5}),
    ("/api/stats/company-types/", {"order": "visits", "limit": 5}),
    (ITEMS_URL, {"limit": 5}),
    (PLOTS_URL, {}),
]
STAT_IDS = ["summary", "time-series", "companies", "company-types", "items", "plots"]


@pytest.mark.parametrize("path, extra", STAT_REQUESTS, ids=STAT_IDS)
@pytest.mark.parametrize(
    "params",
    [{"dateFrom": "2025-1-1x"}, {"dateTo": "31.12.2025"}, {"dateFrom": "2025-02-30"}, {"dateTo": "2025-12-31 10:00"}, {"dateTo": "2025-12-31/"}],
    ids=["visak-znakova", "drugi-format", "nepostojeci-dan", "sa-vremenom", "kosa-crta"],
)
def test_stat_endpoints_with_invalid_date_return_400(alice_client, path, extra, params):
    #* Završna "/" u dateTo se više ne toleriše (FE je ne šalje)
    response = alice_client.get(path, {**PERIOD, **extra, **params})

    assert response.status_code == 400
    [field] = params
    assert response.json() == {
        "code": "VALIDATION_ERROR",
        "detail": "Podaci nisu ispravni.",
        "fieldErrors": {field: ["Neispravan datum, očekivan format je GGGG-MM-DD."]},
    }


@pytest.mark.parametrize("path, extra", STAT_REQUESTS, ids=STAT_IDS)
@pytest.mark.parametrize("params", [{}, {"dateFrom": "2025-01-01"}, {"dateTo": "2025-12-31"}], ids=["bez-datuma", "bez-dateTo", "bez-dateFrom"])
def test_stat_endpoints_without_dates_return_400(regular_client, path, extra, params):
    response = regular_client.get(path, {**extra, **params})

    assert response.status_code == 400
    assert set(response.json()["fieldErrors"]) == {"dateFrom", "dateTo"} - set(params)


@pytest.mark.parametrize("path, extra", STAT_REQUESTS, ids=STAT_IDS)
def test_stat_endpoints_with_date_from_after_date_to_return_400(regular_client, path, extra):
    response = regular_client.get(path, {**extra, "dateFrom": "2025-12-31", "dateTo": "2025-01-01"})

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"dateTo": ["Datum do ne može biti pre datuma od."]}


@pytest.mark.parametrize("path, extra", STAT_REQUESTS, ids=STAT_IDS)
def test_stat_endpoints_require_authentication(api_client, path, extra):
    assert api_client.get(path, {**PERIOD, **extra}).status_code == 401


@pytest.mark.parametrize(
    "path",
    [
        "/api/receipts/total-spent/", "/api/receipts/most-spent-day/", "/api/receipts/hours-count/",
        "/api/receipts/weekdays-spent/", "/api/receipts/months-count/", "/api/receipts/plot/",
        "/api/items/most-valuable/", "/api/items/most-items/",
    ],
)
def test_old_stat_endpoints_are_removed(alice_client, path):
    #* receipts/<akcija>/ sada odgovara detalju računa sa neispravnim id-jem (404)
    assert alice_client.get(path, {**PERIOD, "limit": 5}).status_code == 404


# ----------------------------------------------------------
#  GET /api/stats/items/
# ----------------------------------------------------------

def test_most_valuable_items_regular(alice_client, stats_data):
    d = stats_data
    #* Najviša cena po nazivu u periodu; mleko 999.99 sa računa van perioda se ne računa
    expected = [d.a3.items[0], d.a1.items[2], d.a2.items[0], d.a1.items[0], d.a1.items[1]]

    assert_json(_get(alice_client, ITEMS_URL, limit=10), [_item_row(i) for i in expected])
    assert_json(_get(alice_client, ITEMS_URL, limit=3), [_item_row(i) for i in expected[:3]])


def test_most_valuable_items_admin_uses_deduplicated_receipts(admin_stats_client, stats_data):
    d = stats_data
    #* B1 (isti link kao A1) se izbacuje -> stavke sa A1, ne sa B1 (bez dedup-a bi pobedio veći id, tj. B1)
    expected = [d.a3.items[0], d.a1.items[2], d.a2.items[0], d.a1.items[0], d.a1.items[1], d.b2.items[0]]

    assert_json(_get(admin_stats_client, ITEMS_URL, limit=10), [_item_row(i) for i in expected])


LIMIT_REQUESTS = [
    (ITEMS_URL, {}),
    ("/api/stats/companies/", {"order": "spent"}),
    ("/api/stats/company-types/", {"order": "visits"}),
]


@pytest.mark.parametrize("path, extra", LIMIT_REQUESTS, ids=["items", "companies", "company-types"])
@pytest.mark.parametrize("limit", ["x", "0", "-1", "51", "1.5", None], ids=["tekst", "nula", "negativan", "preko-50", "decimalni", "bez-limita"])
def test_limit_endpoints_with_invalid_limit_return_400(alice_client, path, extra, limit):
    params = {**PERIOD, **extra} if limit is None else {**PERIOD, **extra, "limit": limit}

    response = alice_client.get(path, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["limit"]


@pytest.mark.parametrize("path, extra", LIMIT_REQUESTS, ids=["items", "companies", "company-types"])
def test_limit_endpoints_accept_limit_50(alice_client, path, extra):
    assert alice_client.get(path, {**PERIOD, **extra, "limit": 50}).status_code == 200


def test_most_valuable_items_group_names_by_collation_and_break_ties_by_id(alice_client, stats_data):
    d = stats_data
    #* "MLEKO" i "mleko" su isti naziv (utf8mb4_unicode_ci); kod iste cene pobeđuje stavka sa većim id-jem
    receipt = ReceiptFactory(user=d.alice, date=local(2025, 5, 5, 10, 0), companyUnit=d.u1, totalPrice="3130.00")
    mleko = ItemFactory(receipt=receipt, name="MLEKO", price="130.00")
    televizor = ItemFactory(receipt=receipt, name="televizor", price="3000.00")

    rows = _get(alice_client, ITEMS_URL, limit=10)

    assert [row["id"] for row in rows] == [
        televizor.id, d.a1.items[2].id, d.a2.items[0].id, mleko.id, d.a1.items[1].id,
    ]


# ----------------------------------------------------------
#  GET /api/stats/plots/ (PDF statistika)
# ----------------------------------------------------------

def test_plots_return_five_base64_png_images(alice_client, monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)

    body = _get(alice_client, PLOTS_URL)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}
    for image in body.values():
        assert base64.b64decode(image).startswith(b"\x89PNG\r\n\x1a\n")
    #* Slike se prave u memoriji, ništa se ne upisuje na disk
    assert list(tmp_path.iterdir()) == []


def test_plots_for_admin_without_company_types(admin_api_client, stats_data):
    #* ADMIN nema svoje tipove preduzeća (prazni pie grafikoni)
    body = _get(admin_api_client, PLOTS_URL)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}


def test_plots_for_user_without_receipts(regular_client):
    body = _get(regular_client, PLOTS_URL)

    assert set(body) == {"receipts", "spending", "companies", "types", "items"}


def test_plot_data_for_hours_follows_bucket_numbers(stats_data):
    #* PDF: labela se pravi iz broja kante, pa vrednosti nisu pomerene
    year_2025 = period({"dateFrom": dt.date(2025, 1, 1), "dateTo": dt.date(2025, 12, 31)})

    rows = statistics.receipts_by_time(stats_data.alice, year_2025, "hours")
    labels, counts, spent = time_series_data(rows, "hours")

    assert labels == [f"{h:02d}:00" for h in [*range(1, 24), 0]]
    by_label = dict(zip(labels, zip(counts, spent)))
    assert by_label["09:00"] == (2, 4000)
    assert by_label["00:00"] == (1, 120)
    assert by_label["01:00"] == (0, 0)
