"""
Lista korisnika za administratora (GET /api/users/).
"""
from django.db.models import Q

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
