"""
Preduzeća: lista (GET /api/companies/) i detalj sa prodajnim mestima, tipom i posetama.
"""
from decimal import Decimal

from django.db.models import Count, DecimalField, Exists, IntegerField, OuterRef, Prefetch, Subquery, Sum, Value
from django.db.models.functions import Coalesce

from company.models import Company, CompanyType
from moji_racuni_be.listing import ordering, search
from receipt.models import Receipt
from receipt.selectors import base_receipts, is_admin

#* Vrednosti parametra `sort` (bez "-") -> kolona; "type" je naziv tipa koji je korisnik dodelio preduzeću
COMPANY_SORT_COLUMNS = {
    "name": "name",
    "tin": "tin",
    "visits": "visits",
    "type": "ownType",
}

#* Vrednost filtera `type` za preduzeća kojima korisnik nije dodelio tip
NO_TYPE = "none"


def _own_types(user):
    return CompanyType.objects.filter(user=user)


def _company_receipts(user):
    """Računi korisnika (ADMIN: svih korisnika, bez duplikata) u preduzeću iz spoljnog upita."""
    return base_receipts(user).filter(companyUnit__company=OuterRef("pk")).order_by().values("companyUnit__company")


def _visits(user):
    visits = _company_receipts(user).annotate(visits=Count("pk")).values("visits")
    return Coalesce(Subquery(visits, output_field=IntegerField()), 0)


def _spent(user):
    spent = _company_receipts(user).annotate(spent=Sum("totalPrice")).values("spent")
    money = DecimalField(max_digits=12, decimal_places=2)
    return Coalesce(Subquery(spent, output_field=money), Value(Decimal("0.00")), output_field=money)


def with_own_type(companies, user):
    """Tip koji je korisnik dodelio preduzeću (najviše jedan) je u company.own_types (jedan upit za sve)."""
    return companies.prefetch_related(Prefetch("type", queryset=_own_types(user), to_attr="own_types"))


def filter_companies(user, params):
    """
    params: validirani parametri liste (q, type, sort), svi opcioni. ADMIN vidi sva preduzeća, REGULAR samo ona
    u kojima ima račun. Tipovi su lični: filter i sortiranje po tipu koriste samo tipove trenutnog korisnika.
    Red liste ima tip korisnika i broj poseta.
    """
    companies = Company.objects.all()
    if not is_admin(user):
        companies = companies.filter(Exists(Receipt.objects.filter(user=user, companyUnit__company=OuterRef("pk"))))
    companies = search(companies, params.get("q"), text=("name",), prefix=("tin",))
    own_types = _own_types(user).filter(company=OuterRef("pk"))
    company_type = params.get("type")
    if company_type == NO_TYPE:
        companies = companies.filter(~Exists(own_types))
    elif company_type is not None:
        companies = companies.filter(Exists(own_types.filter(pk=company_type)))
    #* Preduzeće ima najviše jedan tip korisnika (dodela tipa zamenjuje prethodni)
    companies = companies.annotate(ownType=Subquery(own_types.order_by("name").values("name")[:1]), visits=_visits(user))
    #* Preduzeća bez tipa su na kraju i kod sortiranja po tipu
    order = ordering(params["sort"], COMPANY_SORT_COLUMNS, then=("name",), nulls_last=("type",))
    return with_own_type(companies.order_by(*order), user)


def company_details(user):
    """Preduzeća sa prodajnim mestima, tipom korisnika, brojem poseta i potrošnjom (svi računi, bez perioda)."""
    companies = Company.objects.annotate(visits=_visits(user), spent=_spent(user)).prefetch_related("companyunit_set")
    return with_own_type(companies, user)
