"""
Provera baze: statistika izvlači sat, dan i datum po lokalnom vremenu (TIME_ZONE) preko CONVERT_TZ, a
MariaDB/MySQL bez učitanih tabela vremenskih zona tada vraća NULL (prazni grafikoni, bez greške).
"""
from django.conf import settings
from django.core.checks import Error, Tags, register
from django.db import connections
from django.db.utils import DatabaseError

TIME_ZONE_TABLES_HINT = (
    "Učitajte tabele vremenskih zona na MariaDB serveru (jednom po serveru): "
    "mariadb-tzinfo-to-sql /usr/share/zoneinfo | sudo mariadb -u root mysql"
)


def time_zone_tables_loaded(connection):
    with connection.cursor() as cursor:
        cursor.execute("SELECT CONVERT_TZ('2000-01-01 00:00:00', 'UTC', %s)", [settings.TIME_ZONE])
        return cursor.fetchone()[0] is not None


@register(Tags.database)
def check_time_zone_tables(app_configs, databases=None, **kwargs):
    errors = []
    for alias in databases or ():
        connection = connections[alias]
        if connection.vendor != "mysql":
            continue
        try:
            loaded = time_zone_tables_loaded(connection)
        except DatabaseError:
            #* Baza nije dostupna: to prijavljuju druge provere i sama konekcija
            continue
        if not loaded:
            errors.append(
                Error(
                    f"Baza '{alias}' ne zna vremensku zonu {settings.TIME_ZONE} (CONVERT_TZ vraća NULL).",
                    hint=TIME_ZONE_TABLES_HINT,
                    id="receipt.E001",
                )
            )
    return errors
