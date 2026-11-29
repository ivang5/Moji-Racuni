"""
Vremena računa i prijava su ranije čuvana kao lokalno vreme (Europe/Belgrade) označeno kao UTC.
Migracija ih pretvara u pravi UTC trenutak (npr. 14:29 zimi -> 13:29 UTC, leti -> 12:29 UTC), a
unazad radi obrnuto.

Lokalno vreme koje se pri prelasku na zimsko računanje javlja dvaput (02:00-02:59) tumači se kao
prvo (letnje). Konverzija se radi u Python-u (zoneinfo), pa ne zavisi od tabela vremenskih zona u bazi.
"""
import datetime as dt
from zoneinfo import ZoneInfo

from django.db import migrations

LOCAL = ZoneInfo("Europe/Belgrade")
BATCH_SIZE = 1000


def _wall_time_to_utc(value):
    return value.replace(tzinfo=LOCAL).astimezone(dt.UTC)


def _utc_to_wall_time(value):
    return value.astimezone(LOCAL).replace(tzinfo=dt.UTC)


def _convert_dates(apps, convert):
    for model_name in ("Receipt", "Report"):
        model = apps.get_model("receipt", model_name)
        batch = []
        for obj in model.objects.only("id", "date").order_by("id").iterator(chunk_size=BATCH_SIZE):
            obj.date = convert(obj.date)
            batch.append(obj)
            if len(batch) == BATCH_SIZE:
                model.objects.bulk_update(batch, ["date"])
                batch = []
        if batch:
            model.objects.bulk_update(batch, ["date"])


def forwards(apps, schema_editor):
    _convert_dates(apps, _wall_time_to_utc)


def backwards(apps, schema_editor):
    _convert_dates(apps, _utc_to_wall_time)


class Migration(migrations.Migration):

    dependencies = [
        ('receipt', '0014_item_ordering'),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
