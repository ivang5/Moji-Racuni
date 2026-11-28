"""
Testovi charset-a i collation-a baze (utf8mb4 / utf8mb4_unicode_ci) i migracije koja postojeću bazu
prebacuje na njih (receipt/migrations/0011_convert_database_to_utf8mb4.py).

Test baza se pravi sa DATABASES['default']['TEST'] podešavanjima, pa se kroz nju proveravaju ta
podešavanja, konekcija i migracija; sama konverzija (ALTER TABLE) se ne izvršava u testovima, jer bi
DDL commit-ovao transakciju testa.
"""
import importlib

import pytest
from django.conf import settings
from django.db import connection

from receipt.tests.factories import ItemFactory

pytestmark = pytest.mark.django_db

CHARSET = "utf8mb4"
COLLATION = "utf8mb4_unicode_ci"

conversion = importlib.import_module("receipt.migrations.0011_convert_database_to_utf8mb4")


def _fetchall(sql):
    with connection.cursor() as cursor:
        cursor.execute(sql)
        return cursor.fetchall()


def test_settings_use_utf8mb4_for_connection_and_test_database():
    database = settings.DATABASES["default"]

    assert (database["OPTIONS"]["charset"], database["OPTIONS"]["collation"]) == (CHARSET, COLLATION)
    assert (database["TEST"]["CHARSET"], database["TEST"]["COLLATION"]) == (CHARSET, COLLATION)
    assert (conversion.CHARSET, conversion.COLLATION) == (CHARSET, COLLATION)


def test_schema_tables_and_columns_use_utf8mb4():
    schema = _fetchall(
        "SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA "
        "WHERE SCHEMA_NAME = DATABASE()"
    )
    tables = _fetchall(
        "SELECT DISTINCT TABLE_COLLATION FROM information_schema.TABLES "
        "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
    )
    columns = _fetchall(
        "SELECT DISTINCT CHARACTER_SET_NAME, COLLATION_NAME FROM information_schema.COLUMNS "
        "WHERE TABLE_SCHEMA = DATABASE() AND CHARACTER_SET_NAME IS NOT NULL"
    )

    assert schema == ((CHARSET, COLLATION),)
    assert tables == ((COLLATION,),)
    assert columns == ((CHARSET, COLLATION),)
    with connection.cursor() as cursor:
        assert conversion._tables_to_convert(cursor, COLLATION) == []


def test_connection_uses_database_collation_and_strict_mode():
    ((charset, collation, sql_mode),) = _fetchall(
        "SELECT @@character_set_connection, @@collation_connection, @@sql_mode"
    )

    assert (charset, collation) == (CHARSET, COLLATION)
    assert "STRICT_TRANS_TABLES" in sql_mode.split(",")


def test_text_outside_cp1250_is_stored_without_loss():
    name = "ćevapi ½ ø å ñ № Ћирилица 🍺"
    item = ItemFactory(name=name)

    item.refresh_from_db()

    assert item.name == name


@pytest.mark.parametrize(
    "name, expected",
    [
        pytest.param("zaječarsko pivo", [], id="tekst-iz-cp1250"),
        pytest.param("pivo 🍺", ["receipt_item.name"], id="emoji"),
        pytest.param("Ћирилица", ["receipt_item.name"], id="cirilica"),
    ],
)
def test_reverting_conversion_detects_text_outside_cp1250(name, expected):
    #* Vraćanje na cp1250 se prekida pre izmena ako neka kolona ima tekst koji cp1250 ne može da sačuva
    ItemFactory(name=name)

    assert conversion._columns_with_unrepresentable_text(connection, "cp1250") == expected
