"""
Statistika potrošnje (Početna, Statistika, PDF izveštaj).

Sve se računa nad base_receipts(user) (REGULAR: svoji računi, ADMIN: računi svih korisnika bez
duplikata) u periodu `period` = (od, do), sa uključivim granicama.

Vremena su u bazi u UTC-u; sat, dan u nedelji, mesec i datum se izvlače po lokalnom vremenu
(TIME_ZONE). Na MariaDB-u to radi CONVERT_TZ, koji traži učitane tabele vremenskih zona.
"""
from django.db.models import Avg, Count, F, Max, Sum, Window
from django.db.models.functions import ExtractHour, ExtractIsoWeekDay, ExtractMonth, RowNumber, TruncDate
from django.utils import timezone

from receipt.models import Item
from receipt.selectors import base_receipts, is_admin

#* Grafikon po satima počinje od 01h, a računi posle ponoći su na kraju
HOURS = (*range(1, 24), 0)
#* ISO dan u nedelji: 1 = ponedeljak ... 7 = nedelja
WEEKDAYS = tuple(range(1, 8))
MONTHS = tuple(range(1, 13))

TIME_UNITS = {
    "hours": (ExtractHour, HOURS),
    "weekdays": (ExtractIsoWeekDay, WEEKDAYS),
    "months": (ExtractMonth, MONTHS),
}

#* Rangiranje preduzeća i tipova: po potrošnji ili po broju računa (drugi ključ je druga vrednost)
TOP_ORDERS = {
    "spent": ("-priceSum", "-receiptCount"),
    "visits": ("-receiptCount", "-priceSum"),
}


def _receipts(user, period):
    return base_receipts(user).filter(date__range=period)


def fill_buckets(found, buckets, value_keys):
    """
    [{"bucket": kanta, <value_key>: vrednost, ...}] za svaku kantu redom. found: {kanta: red sa vrednostima};
    kanta koje nema u found dobija 0. Ulazni podaci se ne menjaju.
    """
    return [
        {"bucket": bucket, **{name: found[bucket][name] if bucket in found else 0 for name in value_keys}}
        for bucket in buckets
    ]


def receipts_by_time(user, period, unit):
    """
    Broj računa i potrošnja po kantama (unit: "hours", "weekdays", "months"), redom kao u HOURS/WEEKDAYS/MONTHS:
    [{"bucket": 1, "count": 2, "spent": Decimal(...)}, ...].
    """
    extract, buckets = TIME_UNITS[unit]
    rows = (
        _receipts(user, period)
        .annotate(bucket=extract("date", tzinfo=timezone.get_default_timezone()))
        .values("bucket")
        .annotate(count=Count("id"), spent=Sum("totalPrice"))
        .order_by()
    )
    return fill_buckets({row["bucket"]: row for row in rows}, buckets, ("count", "spent"))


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
        .annotate(day=TruncDate("date", tzinfo=timezone.get_default_timezone()))
        .values("day")
        .annotate(daySpent=Sum("totalPrice"))
        .order_by()
    )
    return days.aggregate(mostSpent=Max("daySpent"))["mostSpent"]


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


def top_companies(user, period, limit, order):
    """Preduzeća sa najviše potrošnje (order "spent") ili računa (order "visits")."""
    rows = (
        _receipts(user, period)
        .filter(companyUnit__company__isnull=False)
        .values(companyTin=F("companyUnit__company"), companyName=F("companyUnit__company__name"))
        .annotate(receiptCount=Count("id"), priceSum=Sum("totalPrice"), unitCount=Count("companyUnit", distinct=True))
        .order_by(*TOP_ORDERS[order], "companyTin")[:limit]
    )
    return [
        {key: row[key] for key in ("receiptCount", "priceSum", "unitCount", "companyTin", "companyName")}
        for row in rows
    ]


def top_types(user, period, limit, order):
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
        .order_by(*TOP_ORDERS[order], "typeId")[:limit]
    )
    return [{key: row[key] for key in ("companyType", "receiptCount", "priceSum")} for row in rows]


def summary(user, period):
    """Osnovna statistika perioda (početna strana, Statistika, PDF) u jednom odgovoru."""
    top_company = top_companies(user, period, 1, "visits")
    top_item = most_valuable_items(user, period, 1)
    return {
        **total_spent(user, period),
        "mostSpentInADay": most_spent_in_a_day(user, period),
        **visited_companies(user, period),
        **most_items_on_receipt(user, period),
        "topCompany": top_company[0] if top_company else None,
        "topItem": top_item[0] if top_item else None,
    }
