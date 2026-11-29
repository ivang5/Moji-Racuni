"""
Lista preduzeća (GET /api/companies/filter/).
"""
from django.db.models import Exists, OuterRef, Subquery

from company.models import Company, CompanyType
from moji_racuni_be.listing import NO_FILTER, contains, ordering
from receipt.models import Receipt
from receipt.selectors import is_admin

COMPANY_ORDER_COLUMNS = {
    "tin": "tin",
    "name": "name",
    "type": "ownType",
}
COMPANY_LIST_FIELDS = ("tin", "name", "image")


def filter_companies(user, params):
    """
    params: validirani parametri (name, tin, type, orderBy, ascendingOrder). ADMIN vidi sva preduzeća,
    REGULAR samo ona u kojima ima račun. Tipovi su lični: pretraga i sortiranje po tipu koriste samo
    tipove trenutnog korisnika.
    """
    companies = Company.objects.all()
    if not is_admin(user):
        companies = companies.filter(Exists(Receipt.objects.filter(user=user, companyUnit__company=OuterRef("pk"))))
    companies = contains(companies, "name", params["name"])
    if params["tin"] != NO_FILTER:
        companies = companies.filter(tin__contains=params["tin"])
    own_types = CompanyType.objects.filter(user=user, company=OuterRef("pk"))
    if params["type"] != NO_FILTER:
        companies = companies.filter(Exists(own_types.filter(name__icontains=params["type"])))
    #* Preduzeće ima najviše jedan tip korisnika (change-type zamenjuje prethodni)
    companies = companies.annotate(ownType=Subquery(own_types.order_by("name").values("name")[:1]))
    order = ordering(params["orderBy"], params["ascendingOrder"], COMPANY_ORDER_COLUMNS, "name")
    return companies.order_by(*order).values(*COMPANY_LIST_FIELDS)
