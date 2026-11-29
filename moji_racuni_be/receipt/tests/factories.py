from datetime import datetime, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

import factory
from factory.django import DjangoModelFactory

from account.tests.factories import UserFactory
from company.tests.factories import CompanyUnitFactory
from receipt.models import Item, Receipt, Report

#* Lokalno vreme aplikacije (settings.TIME_ZONE); u bazi se čuva UTC
LOCAL_TIME_ZONE = ZoneInfo("Europe/Belgrade")

BASE_DATE = datetime(2025, 1, 1, 12, 0, tzinfo=timezone.utc)


def utc(*args):
    """utc(2025, 2, 5, 8, 7, 30) -> trenutak u UTC-u."""
    return datetime(*args, tzinfo=timezone.utc)


def local(*args):
    """local(2025, 1, 6, 9, 15) -> 09:15 po lokalnom vremenu (zimi 08:15 UTC), kao na računu."""
    return datetime(*args, tzinfo=LOCAL_TIME_ZONE)


class ReceiptFactory(DjangoModelFactory):
    class Meta:
        model = Receipt

    date = factory.Sequence(lambda n: BASE_DATE + timedelta(days=n))
    link = factory.Sequence(lambda n: f"https://suf.purs.gov.rs/v/?vl=TEST-{n}")
    user = factory.SubFactory(UserFactory)
    totalPrice = Decimal("100.00")
    totalVat = Decimal("16.67")
    companyUnit = factory.SubFactory(CompanyUnitFactory)


class ItemFactory(DjangoModelFactory):
    class Meta:
        model = Item

    measurementUnit = Item.MeasurementUnit.KOM
    vatType = Item.VatType.OPSTI
    name = factory.Sequence(lambda n: f"stavka {n}")
    price = Decimal("100.00")
    quantity = Decimal("1.000")
    receipt = factory.SubFactory(ReceiptFactory)


class ReportFactory(DjangoModelFactory):
    """Prijava nepravilnosti; podrazumevano je podnosi vlasnik računa."""

    class Meta:
        model = Report

    date = factory.Sequence(lambda n: BASE_DATE + timedelta(days=n, hours=1))
    receipt = factory.SubFactory(ReceiptFactory)
    user = factory.SelfAttribute("receipt.user")
    request = factory.Sequence(lambda n: f"Prijava {n}: pogrešan iznos")
    response = None
    closed = False
    seen = False
