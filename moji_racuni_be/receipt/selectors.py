"""
Upiti nad računima i prijavama: računi za statistiku i pretragu, liste, detalji, poslednji račun/prijava.
"""
from django.db.models import Count, F, IntegerField, Min, OuterRef, Q, Subquery, TextField
from django.db.models.functions import Coalesce

from account.models import User
from moji_racuni_be.listing import ordering, search
from moji_racuni_be.query_params import period_filter
from receipt.models import Item, Receipt, Report


def is_admin(user):
    return user.role == User.Role.ADMIN


def base_receipts(user):
    """
    Računi nad kojima se računaju statistika i pretraga.

    REGULAR: sopstveni računi. ADMIN: računi svih korisnika, a račun koji je unelo više korisnika se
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

#* Vrednosti parametra `sort` (bez "-") -> kolona
RECEIPT_SORT_COLUMNS = {
    "date": "date",
    "totalPrice": "totalPrice",
    "totalVat": "totalVat",
    "unitName": "companyUnit__name",
    "tin": "companyUnit__company_id",
}


def _items_count():
    items = Item.objects.filter(receipt=OuterRef("pk")).order_by().values("receipt").annotate(count=Count("pk"))
    return Coalesce(Subquery(items.values("count"), output_field=IntegerField()), 0)


def filter_receipts(user, params):
    """
    params: validirani parametri liste (q, dateFrom, dateTo, priceFrom, priceTo, sort), svi opcioni.
    q je deo naziva prodajnog mesta ili preduzeća, a ceo broj i id računa ili početak PIB-a. Red liste ima i
    naziv prodajnog mesta i preduzeća, PIB i broj stavki (kartica ne šalje dodatne zahteve).
    """
    receipts = base_receipts(user).filter(
        #* Samo računi sa poznatim prodajnim mestom i preduzećem (lista ih prikazuje)
        companyUnit__company__isnull=False,
        **period_filter(params),
    )
    if params.get("priceFrom") is not None:
        receipts = receipts.filter(totalPrice__gte=params["priceFrom"])
    if params.get("priceTo") is not None:
        receipts = receipts.filter(totalPrice__lte=params["priceTo"])
    receipts = search(
        receipts,
        params.get("q"),
        text=("companyUnit__name", "companyUnit__company__name"),
        exact=("id",),
        prefix=("companyUnit__company__tin",),
    )
    receipts = receipts.annotate(
        unitName=F("companyUnit__name"),
        companyName=F("companyUnit__company__name"),
        companyTin=F("companyUnit__company_id"),
        itemsCount=_items_count(),
    )
    return receipts.order_by(*ordering(params["sort"], RECEIPT_SORT_COLUMNS, then=("-date",)))


REPORT_SORT_COLUMNS = {
    "date": "date",
    "closed": "closed",
}

#* Vrednosti parametra `status` -> uslov; "unseen": zatvorena prijava čiji odgovor korisnik još nije video
REPORT_STATUSES = {
    "open": Q(closed=False),
    "closed": Q(closed=True),
    "unseen": Q(closed=True, seen=False),
}


def filter_reports(user, params):
    """
    params: validirani parametri liste (q, dateFrom, dateTo, status, sort), svi opcioni. q je deo teksta
    prijave, a ceo broj i id prijave ili računa. REGULAR vidi samo svoje prijave, pa za njega pretraga po
    korisniku ne postoji.
    """
    reports = visible_reports(user).filter(**period_filter(params))
    if params.get("status"):
        reports = reports.filter(REPORT_STATUSES[params["status"]])
    text = ("request", "user__username") if is_admin(user) else ("request",)
    reports = search(reports, params.get("q"), text=text, exact=("id", "receipt_id"))
    order = ordering(params["sort"], REPORT_SORT_COLUMNS, then=("-date",))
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
