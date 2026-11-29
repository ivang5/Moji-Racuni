"""
Statistika potrošnje (Početna, Statistika, PDF izveštaj).

Sve se računa nad base_receipts(user) (REGULAR: svoji računi, ADMIN: računi svih korisnika bez
duplikata) u periodu `period` = (od, do), sa uključivim granicama.

Vreme računa je lokalno (srpsko) vreme označeno kao UTC, pa se sat, dan i datum izvlače u UTC-u,
bez konverzije u neku drugu vremensku zonu.
"""
import datetime as dt

from django.db.models import Avg, Count, F, Max, Sum, Window
from django.db.models.functions import ExtractHour, ExtractIsoWeekDay, ExtractMonth, RowNumber, TruncDate

from receipt.models import Item
from receipt.selectors import base_receipts, is_admin

#* Grafikon po satima počinje od 01h, a računi posle ponoći su na kraju
HOURS = (*range(1, 24), 0)
#* ISO dan u nedelji: 1 = ponedeljak ... 7 = nedelja
WEEKDAYS = tuple(range(1, 8))
MONTHS = tuple(range(1, 13))

TIME_UNITS = {
    "hour": ("hourNum", ExtractHour, HOURS),
    "weekday": ("dayofweek", ExtractIsoWeekDay, WEEKDAYS),
    "month": ("monthNum", ExtractMonth, MONTHS),
}


def _receipts(user, period):
    return base_receipts(user).filter(date__range=period)


def fill_buckets(found, buckets, key, value_keys):
    """
    [{key: kanta, <value_key>: vrednost, ...}] za svaku kantu redom. found: {kanta: red sa vrednostima};
    kanta koje nema u found dobija 0. Ulazni podaci se ne menjaju.
    """
    return [
        {key: bucket, **{name: found[bucket][name] if bucket in found else 0 for name in value_keys}}
        for bucket in buckets
    ]


def receipts_by_time(user, period, unit):
    """
    Broj računa i potrošnja po kantama (unit: "hour", "weekday", "month"), redom kao u HOURS/WEEKDAYS/MONTHS:
    [{"hourNum": 1, "count": 2, "spent": Decimal(...)}, ...].
    """
    key, extract, buckets = TIME_UNITS[unit]
    rows = (
        _receipts(user, period)
        .annotate(bucket=extract("date", tzinfo=dt.UTC))
        .values("bucket")
        .annotate(count=Count("id"), spent=Sum("totalPrice"))
        .order_by()
    )
    return fill_buckets({row["bucket"]: row for row in rows}, buckets, key, ("count", "spent"))


def time_series(user, period, unit, value_key):
    """Jedna vrednost po kanti: [{"hourNum": 1, "count": 2}, ...] (value_key "count" ili "spent")."""
    key = TIME_UNITS[unit][0]
    return [{key: row[key], value_key: row[value_key]} for row in receipts_by_time(user, period, unit)]


def total_spent(user, period):
    return _receipts(user, period).aggregate(
        totalSpent=Sum("totalPrice"),
        totalSpentVat=Sum("totalVat"),
        receiptsCount=Count("id"),
        mostSpentReceipt=Max("totalPrice"),
        avgSpentReceipt=Avg("totalPrice"),
    )


def most_spent_in_a_day(user, period):
    days = (
        _receipts(user, period)
        .annotate(day=TruncDate("date", tzinfo=dt.UTC))
        .values("day")
        .annotate(daySpent=Sum("totalPrice"))
        .order_by()
    )
    return days.aggregate(mostSpent=Max("daySpent"))


ITEM_FIELDS = ("id", "measurementUnit", "vatType", "name", "price", "quantity", "receipt")


def most_valuable_items(user, period, limit):
    """
    Najskuplje stavke, po jedna za svaki naziv (ona sa najvišom cenom, kod iste cene poslednja uneta).
    Nazivi se porede po collation-u baze (npr. "MLEKO" i "mleko" su isti naziv).
    """
    ranked = Item.objects.filter(receipt__in=_receipts(user, period)).annotate(
        rank=Window(RowNumber(), partition_by=F("name"), order_by=(F("price").desc(), F("id").desc()))
    )
    return list(ranked.filter(rank=1).order_by("-price", "-id").values(*ITEM_FIELDS)[:limit])


def most_items_on_receipt(user, period):
    """Najveći i prosečan broj stavki po računu (računi bez stavki se ne računaju)."""
    per_receipt = _receipts(user, period).annotate(itemsCount=Count("item")).filter(itemsCount__gt=0)
    return per_receipt.aggregate(mostItems=Max("itemsCount"), avgItems=Avg("itemsCount"))


def visited_companies(user, period):
    return (
        _receipts(user, period)
        .filter(companyUnit__company__isnull=False)
        .aggregate(
            companyCount=Count("companyUnit__company", distinct=True),
            unitCount=Count("companyUnit", distinct=True),
        )
    )


def _top_companies(user, period, limit, order):
    rows = (
        _receipts(user, period)
        .filter(companyUnit__company__isnull=False)
        .values(companyTin=F("companyUnit__company"), companyName=F("companyUnit__company__name"))
        .annotate(receiptCount=Count("id"), priceSum=Sum("totalPrice"), unitCount=Count("companyUnit", distinct=True))
        .order_by(*order, "companyTin")[:limit]
    )
    return [
        {key: row[key] for key in ("receiptCount", "priceSum", "unitCount", "companyTin", "companyName")}
        for row in rows
    ]


def most_spent_companies(user, period, limit):
    return _top_companies(user, period, limit, ("-priceSum", "-receiptCount"))


def most_visited_companies(user, period, limit):
    return _top_companies(user, period, limit, ("-receiptCount", "-priceSum"))


def _top_types(user, period, limit, order):
    """
    Tipovi preduzeća su lični: računi korisnika po tipovima koje je on dodelio preduzećima.
    ADMIN nema statistiku po tipovima (prazna lista).
    """
    if is_admin(user):
        return []
    rows = (
        _receipts(user, period)
        .filter(companyUnit__company__type__user=user)
        .values(typeId=F("companyUnit__company__type"), companyType=F("companyUnit__company__type__name"))
        .annotate(receiptCount=Count("id"), priceSum=Sum("totalPrice"))
        .order_by(*order, "typeId")[:limit]
    )
    return [{key: row[key] for key in ("companyType", "receiptCount", "priceSum")} for row in rows]


def most_spent_types(user, period, limit):
    return _top_types(user, period, limit, ("-priceSum", "-receiptCount"))


def most_visited_types(user, period, limit):
    return _top_types(user, period, limit, ("-receiptCount", "-priceSum"))


def company_visits(user, tin):
    """Broj računa i potrošnja u preduzeću (svi računi, bez ograničenja perioda)."""
    return base_receipts(user).filter(companyUnit__company=tin).aggregate(visits=Count("id"), spent=Sum("totalPrice"))
