"""
Zajednički delovi filter endpoint-a (liste sa pretragom, sortiranjem i paginacijom u bazi).

Redovi liste su u obliku koji FE očekuje (isti kao ranije iz raw SQL upita): datum bez vremenske
zone, bool kolone kao 0/1.
"""
import datetime as dt
import logging
import re

from django.core.paginator import EmptyPage, PageNotAnInteger, Paginator
from django.db.models import F

logger = logging.getLogger(__name__)

PAGE_SIZE = 12

#* FE šalje "%" kada polje pretrage nije popunjeno
NO_FILTER = "%"

_DIGITS = re.compile(r"[0-9]+")


def exact_or_any(queryset, field, value):
    """
    "%" -> bez filtera; ceo broj -> tačno poklapanje; bilo šta drugo (npr. "12a") -> nema pogodaka.
    """
    if value == NO_FILTER:
        return queryset
    if not _DIGITS.fullmatch(value):
        return queryset.none()
    return queryset.filter(**{field: int(value)})


def contains(queryset, field, value):
    """"%" -> bez filtera; inače deo teksta (poređenje po collation-u baze: bez razlike u velikim slovima i akcentima)."""
    if value == NO_FILTER:
        return queryset
    return queryset.filter(**{f"{field}__icontains": value})


def is_ascending(ascending_order):
    normalized = str(ascending_order).strip().lower()
    if normalized in ("asc", "true", "1"):
        return True
    if normalized in ("desc", "false", "0"):
        return False
    logger.warning("Unsupported ascendingOrder value '%s'. Falling back to 'ASC'.", ascending_order)
    return True


def ordering(order_by, ascending_order, columns, default):
    """
    order_by izrazi za orderBy/ascendingOrder iz zahteva. columns: {vrednost orderBy: polje};
    nepoznata vrednost -> columns[default]. Drugi ključ (pk, isti smer) čini redosled stranica stabilnim.
    """
    column = columns.get(order_by)
    if column is None:
        logger.warning(
            "Unsupported orderBy value '%s'. Falling back to '%s'. Allowed values: %s",
            order_by,
            default,
            ", ".join(columns),
        )
        column = columns[default]
    if is_ascending(ascending_order):
        return [F(column).asc(), F("pk").asc()]
    return [F(column).desc(), F("pk").desc()]


def _list_value(value):
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, dt.datetime) and value.tzinfo is not None:
        return value.astimezone(dt.UTC).replace(tzinfo=None)
    return value


def list_row(row):
    """Red liste (dict iz QuerySet.values()) u obliku koji FE očekuje."""
    return {key: _list_value(value) for key, value in row.items()}


def paginate(rows, page, key):
    """
    {"pageCount", "pageNum", key: redovi stranice}; rows je QuerySet.values() pa se u bazi radi COUNT i
    LIMIT/OFFSET. Nepostojeća ili neispravna stranica -> prva.
    """
    paginator = Paginator(rows, PAGE_SIZE)
    try:
        current = paginator.page(page)
    except (EmptyPage, PageNotAnInteger):
        current = paginator.page(1)
    return {
        "pageCount": paginator.num_pages,
        "pageNum": current.number,
        key: [list_row(row) for row in current.object_list],
    }
