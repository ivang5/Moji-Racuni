"""
Zajednički delovi filtera lista (pretraga i sortiranje); paginacija je u moji_racuni_be/pagination.py.
"""
import logging
import re

from django.db.models import F

logger = logging.getLogger(__name__)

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
