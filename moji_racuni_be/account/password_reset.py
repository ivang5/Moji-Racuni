"""
Zaboravljena lozinka: link za novu lozinku poslat email-om, provera linka i postavljanje lozinke.

Token pravi Django PasswordResetTokenGenerator. Zavisi od lozinke, vremena poslednje prijave i email
adrese naloga, pa link prestaje da važi posle promene lozinke (i posle iskorišćenog linka), nove
prijave ili izmene adrese, a najkasnije posle PASSWORD_RESET_TIMEOUT.

Id naloga i token su u fragmentu linka (#uid=...&token=...). Browser fragment ne šalje serveru, pa ne
završavaju u access logovima; FE ih šalje u telu POST zahteva.
"""
import logging
from datetime import timedelta
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models.functions import Lower
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.crypto import constant_time_compare
from django.utils.encoding import force_bytes
from django.utils.http import base36_to_int, urlsafe_base64_decode, urlsafe_base64_encode

from account.models import User
from account.sessions import blacklist_refresh_tokens
from moji_racuni_be.exceptions import ServiceError

logger = logging.getLogger(__name__)

RESET_PATH = "/nova-lozinka"
#* Isti nalog dobija najviše jedan link u ovom roku (zaštita sandučeta od ponovljenih zahteva)
RESEND_COOLDOWN_SECONDS = 60


class ResetTokenInvalid(ServiceError):
    code = "TOKEN_INVALID"
    status_code = 400
    default_detail = "Link za novu lozinku nije ispravan ili je već iskorišćen."


class ResetTokenExpired(ServiceError):
    code = "TOKEN_EXPIRED"
    status_code = 400
    default_detail = "Link za novu lozinku je istekao."


class ResetTokenGenerator(PasswordResetTokenGenerator):
    """Django-ov generator koji uz to razlikuje istekao link od neispravnog (check_token za oba vraća False)."""

    def is_expired(self, user, token):
        """Token je napravljen za ovaj nalog u ovom stanju, ali je stariji od PASSWORD_RESET_TIMEOUT."""
        try:
            ts_b36, _ = token.split("-")
            timestamp = base36_to_int(ts_b36)
        except ValueError:
            return False
        if self._num_seconds(self._now()) - timestamp <= settings.PASSWORD_RESET_TIMEOUT:
            return False
        return any(
            constant_time_compare(self._make_token_with_timestamp(user, timestamp, secret), token)
            for secret in [self.secret, *self.secret_fallbacks]
        )


token_generator = ResetTokenGenerator()


def encode_uid(user):
    return urlsafe_base64_encode(force_bytes(user.pk))


def reset_url(user):
    fragment = urlencode({"uid": encode_uid(user), "token": token_generator.make_token(user)})
    return f"{settings.FRONTEND_URL}{RESET_PATH}#{fragment}"


def send_password_reset_email(user):
    """
    Šalje link za novu lozinku na email adresu naloga. Ponovljen zahtev u RESEND_COOLDOWN_SECONDS se
    preskače. Greška pri slanju se beleži u log (pozivalac odgovara isto, da ne bi otkrio nalog).
    """
    cooldown_key = f"password-reset:{user.pk}"
    if not cache.add(cooldown_key, True, RESEND_COOLDOWN_SECONDS):
        return

    context = {
        "username": user.username,
        "url": reset_url(user),
        "expires_at": timezone.now() + timedelta(seconds=settings.PASSWORD_RESET_TIMEOUT),
    }
    text = render_to_string("account/email/password_reset.txt", context)
    html = render_to_string("account/email/password_reset.html", context)
    try:
        send_mail("Nova lozinka | Moji Računi", text, None, [user.email], html_message=html)
    except OSError:
        #* SMTP i mrežne greške (smtplib.SMTPException je OSError); korisnik može odmah da pokuša ponovo
        logger.exception("Slanje linka za novu lozinku nije uspelo (korisnik %s)", user.pk)
        cache.delete(cooldown_key)


def request_password_reset(email):
    """
    Link za novu lozinku za aktivne naloge sa ovom email adresom (velika i mala slova nisu bitna), i
    kada adresa još nije potvrđena. Za nepostojeću adresu i blokiran nalog ne radi ništa.
    """
    users = User.objects.annotate(email_lower=Lower("email")).filter(email_lower=email.lower(), is_active=True)
    for user in users:
        send_password_reset_email(user)


def _decode_uid(uid):
    try:
        value = urlsafe_base64_decode(uid).decode()
    except (ValueError, UnicodeDecodeError):
        return None
    #* Samo id kakav pravi encode_uid (ceo broj u opsegu kolone), da upit ne bi pao na nečem drugom
    if not (value.isascii() and value.isdigit()) or len(value) > 18:
        return None
    return int(value)


def get_user_for_reset(uid, token, *, lock=False):
    """
    Aktivan nalog iz linka za novu lozinku. Neispravan ili iskorišćen link -> ResetTokenInvalid,
    istekao -> ResetTokenExpired. lock: red korisnika ostaje zaključan do kraja transakcije (isti
    link ne može dva puta da postavi lozinku).
    """
    pk = _decode_uid(uid)
    users = User.objects.select_for_update() if lock else User.objects.all()
    user = users.filter(pk=pk, is_active=True).first() if pk is not None else None
    if user is None:
        raise ResetTokenInvalid()
    if token_generator.check_token(user, token):
        return user
    if token_generator.is_expired(user, token):
        raise ResetTokenExpired()
    raise ResetTokenInvalid()


def reset_password(user, password):
    """
    Postavlja novu lozinku i odjavljuje sve sesije naloga (refresh tokene); poziva se u transakciji.
    Otvoren link dokazuje pristup sandučetu, pa je time potvrđena i email adresa naloga.
    """
    user.set_password(password)
    fields = ["password"]
    if not user.emailVerified:
        user.emailVerified = True
        user.emailVerifiedAt = timezone.now()
        fields += ["emailVerified", "emailVerifiedAt"]
    user.save(update_fields=fields)
    blacklist_refresh_tokens(user)
