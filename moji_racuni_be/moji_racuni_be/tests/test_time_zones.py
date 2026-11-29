"""
Testovi vremenskih zona: vremena su u bazi u UTC-u, a statistika i periodi koriste lokalno vreme
(TIME_ZONE = Europe/Belgrade). Migracija receipt.0015 prebacuje ranije sačuvano lokalno vreme
"označeno kao UTC" u pravi UTC trenutak.
"""
import datetime as dt
import importlib

import pytest
from django.conf import settings
from django.core.checks import Error
from django.db import connection

from receipt import checks
from receipt.models import Receipt, Report
from receipt.tests.factories import ReceiptFactory, ReportFactory, local

migration = importlib.import_module("receipt.migrations.0015_receipt_and_report_dates_to_utc")


def test_local_time_zone_setting():
    assert (settings.TIME_ZONE, settings.USE_TZ) == ("Europe/Belgrade", True)


@pytest.mark.django_db
def test_database_knows_local_time_zone():
    #* Bez tabela vremenskih zona CONVERT_TZ vraća NULL i statistika po satima/danima je prazna
    assert checks.time_zone_tables_loaded(connection), checks.TIME_ZONE_TABLES_HINT


@pytest.mark.django_db
def test_check_reports_missing_time_zone_tables(monkeypatch):
    monkeypatch.setattr(checks, "time_zone_tables_loaded", lambda connection: False)

    errors = checks.check_time_zone_tables(None, databases=["default"])

    assert [error.id for error in errors] == ["receipt.E001"]
    assert isinstance(errors[0], Error)
    assert "mariadb-tzinfo-to-sql" in errors[0].hint


def test_check_skips_when_no_database_is_checked():
    assert checks.check_time_zone_tables(None, databases=None) == []


@pytest.mark.django_db
def test_dates_are_stored_in_utc():
    receipt = ReceiptFactory(date=local(2025, 7, 1, 14, 30))

    with connection.cursor() as cursor:
        cursor.execute("SELECT date FROM receipt_receipt WHERE id = %s", [receipt.id])
        [(stored,)] = cursor.fetchall()

    #* Leto: UTC+2
    assert stored == dt.datetime(2025, 7, 1, 12, 30)


@pytest.mark.parametrize(
    "wall_time, utc_time",
    [
        pytest.param(dt.datetime(2023, 1, 25, 14, 29, 6), dt.datetime(2023, 1, 25, 13, 29, 6), id="zima"),
        pytest.param(dt.datetime(2022, 10, 19, 12, 21, 4), dt.datetime(2022, 10, 19, 10, 21, 4), id="leto"),
        pytest.param(dt.datetime(2025, 1, 1, 0, 30), dt.datetime(2024, 12, 31, 23, 30), id="posle-ponoci"),
        #* 02:30 se pri prelasku na zimsko računanje javlja dvaput; uzima se prvo (letnje) vreme
        pytest.param(dt.datetime(2024, 10, 27, 2, 30), dt.datetime(2024, 10, 27, 0, 30), id="dvosmisleno"),
    ],
)
def test_migration_converts_wall_time_to_utc_and_back(wall_time, utc_time):
    stored = wall_time.replace(tzinfo=dt.UTC)

    converted = migration._wall_time_to_utc(stored)

    assert converted == utc_time.replace(tzinfo=dt.UTC)
    assert migration._utc_to_wall_time(converted) == stored


@pytest.mark.django_db
def test_migration_converts_receipts_and_reports():
    #* Vrednosti kao pre migracije: lokalno vreme označeno kao UTC
    receipt = ReceiptFactory(date=dt.datetime(2023, 1, 25, 14, 29, 6, tzinfo=dt.UTC))
    report = ReportFactory(receipt=receipt, date=dt.datetime(2025, 4, 1, 10, 0, tzinfo=dt.UTC))

    from django.apps import apps

    migration.forwards(apps, None)

    assert Receipt.objects.get(pk=receipt.pk).date == dt.datetime(2023, 1, 25, 13, 29, 6, tzinfo=dt.UTC)
    assert Report.objects.get(pk=report.pk).date == dt.datetime(2025, 4, 1, 8, 0, tzinfo=dt.UTC)

    migration.backwards(apps, None)

    assert Receipt.objects.get(pk=receipt.pk).date == receipt.date
    assert Report.objects.get(pk=report.pk).date == report.date
