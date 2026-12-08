"""
Lista korisnika za administratora (GET /api/users/) i provera zauzetosti email adrese.
"""
from django.db.models import Q
from django.db.models.functions import Lower

from account.models import User
from moji_racuni_be.listing import ordering, search

#* Vrednosti parametra `sort` (bez "-") -> kolona; imena su ista kao polja u odgovoru
USER_SORT_COLUMNS = {
    "date_joined": "date_joined",
    "username": "username",
    "email": "email",
    "id": "id",
}

#* Vrednosti parametra `status` -> uslov; blokiran korisnik je neaktivan nalog
USER_STATUSES = {
    "active": Q(is_active=True),
    "blocked": Q(is_active=False),
}


def filter_users(params):
    """
    params: validirani parametri liste (q, status, sort), svi opcioni; samo REGULAR korisnici. q je deo
    korisničkog imena ili email-a, a ceo broj i id korisnika.
    """
    users = User.objects.filter(role=User.Role.REGULAR)
    if params.get("status"):
        users = users.filter(USER_STATUSES[params["status"]])
    users = search(users, params.get("q"), text=("username", "email"), exact=("id",))
    return users.order_by(*ordering(params["sort"], USER_SORT_COLUMNS))


def email_taken(email, exclude=None):
    """
    Da li drugi nalog (osim `exclude`) već koristi adresu. Email je jedinstven bez obzira na velika i
    mala slova; LOWER() to obezbeđuje nezavisno od collation-a kolone.
    """
    users = User.objects.annotate(email_lower=Lower("email")).filter(email_lower=email.lower())
    if exclude is not None:
        users = users.exclude(pk=exclude.pk)
    return users.exists()
