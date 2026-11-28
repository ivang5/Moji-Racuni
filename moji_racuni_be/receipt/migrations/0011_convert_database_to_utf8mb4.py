"""
Prebacuje celu bazu na utf8mb4 / utf8mb4_unicode_ci: podrazumevani charset šeme (nasleđuju ga tabele
koje kasnije prave migracije) i sve postojeće tabele u njoj, uključujući tabele Django-a i simplejwt-a.

- cp1250 nije mogao da sačuva sve karaktere (npr. ø, å, ćirilicu, emoji), a cp1250_bin je razlikovao
  velika i mala slova, pa je pretraga morala da koristi LOWER().
- Pod utf8mb4_unicode_ci poređenja ne razlikuju velika i mala slova ni akcente (c = č = ć, ali d ≠ đ),
  pa unique indeksi (npr. account_user.username) ne dozvoljavaju "Ivan" pored "ivan".
- Tabele koje već imaju ciljni charset/collation (sve kolone) se preskaču, pa je migracija na novoj
  bazi napravljenoj sa utf8mb4_unicode_ci (README.md) praktično bez efekta.
- Vraćanje (migrate receipt 0010) prebacuje bazu nazad na cp1250 / cp1250_bin. Ako neki tekst ne može
  da se predstavi u cp1250, prekida se greškom pre bilo kakve izmene.

Radi samo na MySQL/MariaDB (ALTER ... CONVERT TO CHARACTER SET); na drugim bazama ne radi ništa.
"""
from django.db import migrations

CHARSET = 'utf8mb4'
COLLATION = 'utf8mb4_unicode_ci'
PREVIOUS_CHARSET = 'cp1250'
PREVIOUS_COLLATION = 'cp1250_bin'


def _tables_to_convert(cursor, collation):
    """Tabele tekuće šeme kod kojih tabela ili bar jedna tekstualna kolona nema zadati collation."""
    cursor.execute(
        """
        SELECT t.TABLE_NAME
        FROM information_schema.TABLES t
        WHERE t.TABLE_SCHEMA = DATABASE()
          AND t.TABLE_TYPE = 'BASE TABLE'
          AND (
            t.TABLE_COLLATION <> %s
            OR EXISTS (
              SELECT 1
              FROM information_schema.COLUMNS c
              WHERE c.TABLE_SCHEMA = t.TABLE_SCHEMA
                AND c.TABLE_NAME = t.TABLE_NAME
                AND c.COLLATION_NAME IS NOT NULL
                AND c.COLLATION_NAME <> %s
            )
          )
        ORDER BY t.TABLE_NAME
        """,
        [collation, collation],
    )
    return [row[0] for row in cursor.fetchall()]


def _convert_database(schema_editor, charset, collation):
    connection = schema_editor.connection
    if connection.vendor != 'mysql':
        return

    with connection.cursor() as cursor:
        tables = _tables_to_convert(cursor, collation)

    #* Bez imena baze ALTER DATABASE menja tekuću bazu konekcije
    schema_editor.execute(f'ALTER DATABASE CHARACTER SET {charset} COLLATE {collation}')
    for table in tables:
        schema_editor.execute(
            f'ALTER TABLE {connection.ops.quote_name(table)} CONVERT TO CHARACTER SET {charset} COLLATE {collation}'
        )


def _columns_with_unrepresentable_text(connection, charset):
    """Kolone (tabela.kolona) sa bar jednom vrednošću koja se ne može predstaviti u zadatom charset-u."""
    quote = connection.ops.quote_name
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT TABLE_NAME, COLUMN_NAME
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND CHARACTER_SET_NAME IS NOT NULL
            ORDER BY TABLE_NAME, ORDINAL_POSITION
            """
        )
        columns = cursor.fetchall()
        invalid = []
        for table, column in columns:
            #* Karakter koji ne postoji u charset-u se pri konverziji menja u '?', pa se vrednost razlikuje
            value = f'CONVERT({quote(column)} USING utf8mb4) COLLATE utf8mb4_bin'
            converted = f'CONVERT(CONVERT({quote(column)} USING {charset}) USING utf8mb4) COLLATE utf8mb4_bin'
            cursor.execute(
                f'SELECT 1 FROM {quote(table)} WHERE {quote(column)} IS NOT NULL AND {converted} <> {value} LIMIT 1'
            )
            if cursor.fetchone():
                invalid.append(f'{table}.{column}')
    return invalid


def convert_to_utf8mb4(apps, schema_editor):
    _convert_database(schema_editor, CHARSET, COLLATION)


def convert_to_cp1250(apps, schema_editor):
    connection = schema_editor.connection
    if connection.vendor != 'mysql':
        return

    #* Provera pre prve izmene, da baza ne ostane delimično vraćena (ALTER TABLE se ne može poništiti)
    invalid = _columns_with_unrepresentable_text(connection, PREVIOUS_CHARSET)
    if invalid:
        raise RuntimeError(
            f'Baza ne može da se vrati na {PREVIOUS_CHARSET}: sledeće kolone sadrže karaktere koji ne postoje '
            f'u {PREVIOUS_CHARSET}: {", ".join(invalid)}'
        )
    _convert_database(schema_editor, PREVIOUS_CHARSET, PREVIOUS_COLLATION)


class Migration(migrations.Migration):

    dependencies = [
        ('account', '0004_alter_admin_options_alter_user_options'),
        ('company', '0013_alter_company_type'),
        ('receipt', '0010_alter_report_closed_alter_report_response_and_more'),
    ]

    operations = [
        #* DDL se na MySQL/MariaDB ne može vratiti (implicitni commit), pa ne sme da bude u transakciji
        migrations.RunPython(convert_to_utf8mb4, convert_to_cp1250, atomic=False, elidable=False),
    ]
