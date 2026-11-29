"""
Upiti nad računima i prijavama: računi za statistiku i pretragu, liste, detalji, poslednji račun/prijava.
"""
from django.db.models import Count, F, IntegerField, Min, OuterRef, Q, Subquery, TextField
from django.db.models.functions import Coalesce

from account.models import User
from moji_racuni_be.listing import NO_FILTER, contains, exact_or_any, ordering
from receipt.models import Item, Receipt, Report


def is_admin(user):
    return user.role == User.Role.ADMIN


def base_receipts(user):
    """
    Računi nad kojima se računaju statistika i pretraga.

    REGULAR: sopstveni računi. ADMIN: računi svih korisnika, a račun koji je uneo više korisnika se
    broji jednom (najmanji id). Isti račun se prepoznaje po PFR broju, a kod računa bez PFR broja
    (uneti pre nego što se čuvao) po linku.
    """
    if not is_admin(user):
        return Receipt.objects.filter(user=user)
    first_of_each = (
        Receipt.objects.annotate(same_receipt=Coalesce("invoiceNumber", "link", output_field=TextField()))
        .values("same_receipt")
        .annotate(first_id=Min("id"))
        .values("first_id")
    )
    return Receipt.objects.filter(id__in=first_of_each)


def visible_receipts(user):
    """Računi koje korisnik može da otvori: ADMIN sve, REGULAR samo svoje (tuđi račun -> 404)."""
    return Receipt.objects.all() if is_admin(user) else Receipt.objects.filter(user=user)


def visible_reports(user):
    """Prijave koje korisnik može da otvori: ADMIN sve, REGULAR samo svoje (tuđa prijava -> 404)."""
    return Report.objects.all() if is_admin(user) else Report.objects.filter(user=user)


def with_details(receipts):
    """Račun sa prodajnim mestom, preduzećem i stavkama (detalj: 2 upita, bez obzira na broj stavki)."""
    return receipts.select_related("companyUnit__company").prefetch_related("item_set")


# ----------------------------------------------------------
#  Liste (GET /api/receipts/, /api/reports/)
# ----------------------------------------------------------

RECEIPT_ORDER_COLUMNS = {
    "id": "id",
    "date": "date",
    "totalPrice": "totalPrice",
    "totalVat": "totalVat",
    "unitName": "companyUnit__name",
    "tin": "companyUnit__company_id",
}


def _items_count():
    items = Item.objects.filter(receipt=OuterRef("pk")).order_by().values("receipt").annotate(count=Count("pk"))
    return Coalesce(Subquery(items.values("count"), output_field=IntegerField()), 0)


def filter_receipts(user, params, period):
    """
    params: validirani parametri (id, unitName, tin, priceFrom, priceTo, orderBy, ascendingOrder).
    unitName je deo naziva prodajnog mesta ili preduzeća, tin početak PIB-a. Red liste ima i naziv
    prodajnog mesta i preduzeća, PIB i broj stavki (kartica ne šalje dodatne zahteve).
    """
    receipts = base_receipts(user).filter(
        #* Samo računi sa poznatim prodajnim mestom i preduzećem (lista ih prikazuje)
        companyUnit__company__isnull=False,
        date__range=period,
        totalPrice__range=(params["priceFrom"], params["priceTo"]),
    )
    receipts = exact_or_any(receipts, "id", params["id"])
    name = params["unitName"]
    if name != NO_FILTER:
        receipts = receipts.filter(Q(companyUnit__name__icontains=name) | Q(companyUnit__company__name__icontains=name))
    if params["tin"] != NO_FILTER:
        receipts = receipts.filter(companyUnit__company__tin__startswith=params["tin"])
    receipts = receipts.annotate(
        unitName=F("companyUnit__name"),
        companyName=F("companyUnit__company__name"),
        companyTin=F("companyUnit__company_id"),
        itemsCount=_items_count(),
    )
    order = ordering(params["orderBy"], params["ascendingOrder"], RECEIPT_ORDER_COLUMNS, "date")
    return receipts.order_by(*order)


REPORT_ORDER_COLUMNS = {
    "id": "id",
    "date": "date",
    "receipt": "receipt_id",
    "username": "user__username",
    "request": "request",
    "seen": "seen",
    "closed": "closed",
}


def filter_reports(user, params, period):
    """
    params: validirani parametri (id, receipt, user, request, orderBy, ascendingOrder).
    REGULAR vidi samo svoje prijave, pa za njega pretraga i sortiranje po korisniku ne postoje.
    """
    reports = Report.objects.filter(date__range=period)
    columns = REPORT_ORDER_COLUMNS
    if is_admin(user):
        reports = contains(reports, "user__username", params["user"])
    else:
        reports = reports.filter(user=user)
        columns = {key: column for key, column in columns.items() if key != "username"}
    reports = exact_or_any(reports, "id", params["id"])
    reports = exact_or_any(reports, "receipt_id", params["receipt"])
    reports = contains(reports, "request", params["request"])
    order = ordering(params["orderBy"], params["ascendingOrder"], columns, "date")
    return reports.select_related("user").order_by(*order)


# ----------------------------------------------------------
#  Poslednji račun / prijava (početna strana)
# ----------------------------------------------------------

def last_receipt(user):
    """Najnoviji račun korisnika (kod istog vremena poslednji unet), sa detaljima, ili None."""
    return with_details(Receipt.objects.filter(user=user)).order_by("-date", "-id").first()


def last_report():
    """Najnovija prijava (kod istog vremena poslednja podneta) ili None."""
    return Report.objects.select_related("user").order_by("-date", "-id").first()
