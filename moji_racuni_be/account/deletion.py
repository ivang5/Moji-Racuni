"""Brisanje naloga: korisnik i svi njegovi podaci; zajednički podaci ostaju."""
from django.db import transaction
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken


def delete_account(user):
    """
    Briše korisnika zajedno sa računima i stavkama, prijavama i ličnim tipovima preduzeća (kaskadno,
    preko stranih ključeva). Preduzeća i prodajna mesta su zajednička za sve korisnike, pa ostaju.
    """
    with transaction.atomic():
        #* simplejwt pri brisanju korisnika ne briše njegove refresh tokene (postavlja user = NULL), a
        #* tekst tokena sadrži i korisničko ime; zapisi na crnoj listi se brišu kaskadno
        OutstandingToken.objects.filter(user=user).delete()
        user.delete()
