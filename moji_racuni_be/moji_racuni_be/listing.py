"""
Zajednički delovi lista: pretraga (`q`) i sortiranje (`sort`); paginacija je u moji_racuni_be/pagination.py,
a validacija parametara u moji_racuni_be/query_params.py.
"""
import re

from django.db.models import F, Q

from moji_racuni_be.transliteration import cyrillic_to_latin

#* Najviše cifara koje se porede sa id-jem (veći broj ne može biti id, a ne bi stao u BIGINT)
MAX_ID_DIGITS = 18

_DIGITS = re.compile(r"[0-9]+")


def search(queryset, q, text=(), exact=(), prefix=()):
    """
    Redovi u kojima se `q` nalazi u bar jednom tekstualnom polju (`text`, deo teksta, bez razlike u velikim
    slovima i akcentima po collation-u baze; `%` i `_` nisu džokeri). Tekst unet ćirilicom se traži i
    preslovljen u latinicu (nazivi sa računa se čuvaju latinicom). Ako je `q` ceo broj, traži se i tačno
    poklapanje sa poljima `exact` (id-jevi) i početak polja `prefix` (PIB). Prazan `q` -> bez filtera.
    """
    if not q:
        return queryset
    terms = dict.fromkeys((q, cyrillic_to_latin(q)))
    condition = Q()
    for field in text:
        for term in terms:
            condition |= Q(**{f"{field}__icontains": term})
    if _DIGITS.fullmatch(q):
        if len(q) <= MAX_ID_DIGITS:
            for field in exact:
                condition |= Q(**{field: int(q)})
        for field in prefix:
            condition |= Q(**{f"{field}__startswith": q})
    if not condition:
        return queryset.none()
    return queryset.filter(condition)


def sort_choices(columns):
    """Dozvoljene vrednosti `sort`: za svako polje "polje" (rastuće) i "-polje" (opadajuće)."""
    return [choice for name in columns for choice in (name, f"-{name}")]


def ordering(sort, columns, then=(), nulls_last=()):
    """
    order_by izrazi za validiranu vrednost `sort`. columns: {polje iz `sort`: kolona}; then: ključevi posle
    izabranog (npr. "-date"; preskaču se ako su ista kolona); nulls_last: polja čije su NULL vrednosti na kraju
    u oba smera. Poslednji ključ (pk, u smeru izabranog) čini redosled stranica stabilnim.
    """
    descending = sort.startswith("-")
    name = sort.removeprefix("-")
    column = columns[name]
    expression = F(column).desc() if descending else F(column).asc(nulls_last=name in nulls_last or None)
    order = [expression]
    for key in then:
        if key.removeprefix("-") != column:
            order.append(F(key[1:]).desc() if key.startswith("-") else F(key).asc())
    order.append(F("pk").desc() if descending else F("pk").asc())
    return order
