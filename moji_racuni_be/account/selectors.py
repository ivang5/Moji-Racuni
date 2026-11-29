"""
Lista korisnika za administratora (GET /api/users/filter/).
"""
from account.models import User
from moji_racuni_be.listing import contains, exact_or_any, ordering

USER_ORDER_COLUMNS = {
    "id": "id",
    "username": "username",
    "email": "email",
}
#* Eksplicitna polja: heš lozinke i ostala interna polja ne smeju u odgovor
USER_LIST_FIELDS = ("id", "username", "email", "role", "date_joined", "is_active")


def filter_users(params):
    """params: validirani parametri (id, username, email, orderBy, ascendingOrder); samo REGULAR korisnici."""
    users = User.objects.filter(role=User.Role.REGULAR)
    users = exact_or_any(users, "id", params["id"])
    users = contains(users, "username", params["username"])
    users = contains(users, "email", params["email"])
    order = ordering(params["orderBy"], params["ascendingOrder"], USER_ORDER_COLUMNS, "id")
    return users.order_by(*order).values(*USER_LIST_FIELDS)
