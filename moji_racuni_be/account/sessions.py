"""Sesije korisnika (refresh tokeni): odjava sa svih uređaja posle promene ili reseta lozinke."""
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken


def blacklist_refresh_tokens(user):
    """Poništava sve refresh tokene korisnika (već izdati access tokeni važe do isteka)."""
    tokens = OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True)
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=token) for token in tokens], ignore_conflicts=True
    )
