"""
Uvoz kompletnog računa sa PURS-a: jedno preuzimanje, pa preduzeće, prodajno mesto, račun i
stavke u jednoj transakciji (ako bilo šta pukne, u bazi ne ostaje ništa).
"""
from django.db import IntegrityError, transaction

from company.models import Company, CompanyUnit
from receipt.models import Item, Receipt

from .client import fetch_receipt, normalize_receipt_url
from .exceptions import DuplicateReceipt
from .parser import parse_receipt


def import_receipt(user, url):
    """
    Uvozi račun sa linka za korisnika i vraća sačuvan Receipt.

    Korisnik isti račun unosi samo jednom (po PFR broju, a za račune bez PFR broja po linku);
    različiti korisnici mogu da unesu isti račun. Greške su ReceiptImportError podklase.
    """
    link = normalize_receipt_url(url)
    #* Ponovljen link se odbija pre zahteva ka PURS-u; stari računi su sačuvani sa linkom u obliku kako je unet
    if user.receipt_set.filter(link__in={link, url.strip()}).exists():
        raise DuplicateReceipt()

    parsed = parse_receipt(fetch_receipt(link))
    try:
        with transaction.atomic():
            if _has_invoice_number(user, parsed.invoice_number):
                raise DuplicateReceipt()
            unit = _get_or_create_unit(_update_or_create_company(parsed.company), parsed.unit)
            receipt = Receipt.objects.create(
                user=user,
                link=link,
                invoiceNumber=parsed.invoice_number,
                date=parsed.date,
                totalPrice=parsed.total_price,
                totalVat=parsed.total_vat,
                companyUnit=unit,
            )
            Item.objects.bulk_create([
                Item(
                    receipt=receipt,
                    name=item.name,
                    measurementUnit=item.measurement_unit,
                    vatType=item.vat_type,
                    price=item.price,
                    quantity=item.quantity,
                )
                for item in parsed.items
            ])
    except IntegrityError:
        #* Isti račun unet u paralelnom zahtevu (UniqueConstraint user + invoiceNumber)
        if _has_invoice_number(user, parsed.invoice_number):
            raise DuplicateReceipt() from None
        raise
    return receipt


def _has_invoice_number(user, invoice_number):
    return user.receipt_set.filter(invoiceNumber=invoice_number).exists()


def _fit(model, field_name, value):
    """Skraćuje tekst na dužinu kolone (naziv sa PURS-a može biti duži od kolone)."""
    max_length = model._meta.get_field(field_name).max_length
    return value[:max_length].rstrip() if max_length else value


def _update_or_create_company(parsed_company):
    #* update_or_create zaključava red preduzeća do kraja transakcije, pa se paralelni uvozi
    #* računa istog preduzeća (i provera prodajnog mesta ispod) izvršavaju jedan za drugim
    company, _ = Company.objects.update_or_create(
        tin=parsed_company.tin,
        defaults={"name": _fit(Company, "name", parsed_company.name)},
    )
    return company


def _get_or_create_unit(company, parsed_unit):
    name = _fit(CompanyUnit, "name", parsed_unit.name)
    address = _fit(CompanyUnit, "address", parsed_unit.address)
    details = {
        field: _fit(CompanyUnit, field, getattr(parsed_unit, field))
        for field in ("place", "municipality", "category")
    }
    #* Bez ograničenja jedinstvenosti u bazi: ako ranije postoji više istih, koristi se najstarije
    unit = CompanyUnit.objects.filter(company=company, name=name, address=address).order_by("id").first()
    if unit is None:
        return CompanyUnit.objects.create(company=company, name=name, address=address, **details)
    changed = [field for field, value in details.items() if getattr(unit, field) != value]
    if changed:
        for field in changed:
            setattr(unit, field, details[field])
        unit.save(update_fields=changed)
    return unit
