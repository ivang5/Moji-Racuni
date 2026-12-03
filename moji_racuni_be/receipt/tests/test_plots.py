"""
Grafikoni za PDF (receipt/services/plots.py): bez upisa na disk i bez mešanja podataka između
istovremenih zahteva. Upiti se mock-uju (baza se ne koristi), a DPI se smanjuje zbog brzine.
"""
import base64
import datetime as dt
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest

from receipt.services import plots

PLOT_NAMES = {"receipts", "spending", "companies", "types", "items"}
PERIOD = (dt.datetime(2025, 1, 1, tzinfo=dt.UTC), dt.datetime(2025, 12, 31, tzinfo=dt.UTC))


@pytest.fixture(autouse=True)
def fake_queries(monkeypatch):
    """Podaci zavise od user.factor, pa dva "korisnika" daju različite grafikone."""
    stats = plots.statistics

    def by_time(user, period, unit):
        _, buckets = stats.TIME_UNITS[unit]
        return [{"bucket": b, "count": (i + 1) * user.factor, "spent": (i + 1) * 10 * user.factor} for i, b in enumerate(buckets)]

    def rows(label_key, value_key, labels, user, limit):
        return [
            {label_key: f"{label} {user.factor}", value_key: (n + 1) * user.factor} for n, label in enumerate(labels)
        ][:limit]

    def top(label_key, labels):
        value_keys = {"spent": "priceSum", "visits": "receiptCount"}
        return lambda user, period, limit, order: rows(label_key, value_keys[order], labels, user, limit)

    monkeypatch.setattr(stats, "receipts_by_time", by_time)
    monkeypatch.setattr(stats, "top_companies", top("companyName", ["Alfa", "Beta"]))
    monkeypatch.setattr(stats, "top_types", top("companyType", ["Market"]))
    monkeypatch.setattr(
        stats, "most_valuable_items", lambda user, period, limit: rows("name", "price", ["Mleko", "Hleb"], user, limit)
    )
    monkeypatch.setattr(plots, "DPI", 30)


def _plots(factor):
    return plots.build_statistics_plots(SimpleNamespace(factor=factor), PERIOD)


def test_plots_are_png_images_and_nothing_is_written_to_disk(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)

    result = _plots(1)

    assert set(result) == PLOT_NAMES
    for image in result.values():
        assert base64.b64decode(image).startswith(b"\x89PNG\r\n\x1a\n")
    assert list(tmp_path.iterdir()) == []


def test_concurrent_requests_get_their_own_plots():
    expected = {1: _plots(1), 3: _plots(3)}
    assert expected[1] != expected[3]

    factors = [1, 3] * 4
    with ThreadPoolExecutor(max_workers=len(factors)) as pool:
        results = list(pool.map(_plots, factors))

    for factor, result in zip(factors, results):
        assert result == expected[factor]


def test_empty_pie_data_does_not_fail(monkeypatch):
    #* Npr. ADMIN nema svoje tipove preduzeća: zbir vrednosti je 0 ili nema vrednosti
    def types(user, period, limit, order):
        return [] if order == "spent" else [{"companyType": "Market", "receiptCount": 0}]

    monkeypatch.setattr(plots.statistics, "top_types", types)

    assert set(_plots(1)) == PLOT_NAMES


def test_time_series_labels_follow_bucket_numbers():
    rows = [{"bucket": 23, "count": 1, "spent": 5}, {"bucket": 0, "count": 2, "spent": 7}]

    assert plots.time_series_data(rows, "hours") == (["23:00", "00:00"], [1, 2], [5, 7])
    assert plots.time_series_data([{"bucket": 7, "count": 1, "spent": 2}], "weekdays") == (["Ned"], [1], [2])
    assert plots.time_series_data([{"bucket": 5, "count": 1, "spent": 2}], "months") == (["Maj"], [1], [2])


@pytest.mark.parametrize(
    "number, expected",
    [
        ("999", "999"),
        ("1234", "1.2k"),
        ("1999", "1.9k"),
        ("12345", "12.3k"),
        ("123456", "123k"),
        ("1234567", "1.2M"),
        ("12345678", "12.3M"),
        ("123456789", "123M"),
    ],
)
def test_format_chart_val(number, expected):
    #* Ranije je 4-cifren broj dva puta koristio prvu cifru (1234 -> "1.1k")
    assert plots.format_chart_val(number) == expected


@pytest.mark.parametrize(
    "number, expected",
    [
        (0, "0"),
        (500, "500"),
        (1000, "1k"),
        (2500, "2,5k"),
        (3500, "3,5k"),
        (4000, "4k"),
        (15000, "15k"),
        (2_500_000, "2,5M"),
    ],
)
def test_short_number_axis_labels_do_not_repeat(number, expected):
    assert plots.short_number(number) == expected


def test_item_labels_are_shortened():
    labels, values = plots.items_data([{"name": "a" * 30, "price": 1}, {"name": "b" * 31, "price": 2}])

    assert labels == ["a" * 30, "b" * 27 + "..."]
    assert values == [1, 2]
