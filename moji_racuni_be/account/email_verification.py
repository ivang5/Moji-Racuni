"""
Potvrda email adrese: potpisan link sa rokom važenja, slanje poruke, potvrda i ponovno slanje.

Link nosi id korisnika i otisak adrese koju potvrđuje (trenutni email ili nova adresa sa Profila,
User.pendingEmail), pa posle izmene adrese stari link više ne važi. Potvrda ne prijavljuje korisnika.
"""
import hashlib
import logging
from urllib.parse import urlencode

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import models, transaction
from django.db.models.functions import Lower
from django.template.loader import render_to_string
from django.utils import timezone

from account.models import User
from account.selectors import email_taken
from moji_racuni_be.exceptions import ServiceError

logger = logging.getLogger(__name__)

TOKEN_SALT = "account.email-verification"
VERIFY_PATH = "/potvrda-emaila"
#* Ista adresa istog naloga dobija najviše jedan link u ovom roku (zaštita sandučeta od ponovljenih zahteva)
RESEND_COOLDOWN_SECONDS = 60


class TokenInvalid(ServiceError):
    code = "TOKEN_INVALID"
    status_code = 400
    default_detail = "Link za potvrdu email adrese nije ispravan."


class TokenExpired(ServiceError):
    code = "TOKEN_EXPIRED"
    status_code = 400
    default_detail = "Link za potvrdu email adrese je istekao."


class EmailTaken(ServiceError):
    code = "EMAIL_TAKEN"
    status_code = 409
    default_detail = "Ova email adresa je u međuvremenu iskorišćena za drugi nalog."


class EmailNotVerified(ServiceError):
    code = "EMAIL_NOT_VERIFIED"
    status_code = 403
    default_detail = "Email adresa nije potvrđena. Otvorite link koji smo poslali na nju, pa se prijavite."


class EmailUnavailable(ServiceError):
    code = "EMAIL_UNAVAILABLE"
    status_code = 503
    default_detail = "Slanje email-a trenutno ne radi, pokušajte ponovo za nekoliko minuta."


class VerificationResult(models.TextChoices):
    VERIFIED = "verified", "Adresa je potvrđena"
    ALREADY_VERIFIED = "already_verified", "Link je već iskorišćen"
    EMAIL_CHANGED = "email_changed", "Nova adresa sa Profila je potvrđena i zamenila je staru"


def _email_digest(email):
    #* Link (vidi se u logovima servera) ne sadrži adresu, nego samo njen otisak
    return hashlib.sha256(email.strip().lower().encode()).hexdigest()[:20]


def make_token(user, email):
    return signing.dumps({"u": user.pk, "e": _email_digest(email)}, salt=TOKEN_SALT)


def verification_url(token):
    return f"{settings.FRONTEND_URL}{VERIFY_PATH}?{urlencode({'token': token})}"


def send_verification_email(user, email=None):
    """
    Šalje link za potvrdu adrese `email` (podrazumevano trenutni email naloga). Vraća False kada
    slanje nije uspelo (greška se beleži u log). Ponovljen zahtev za istu adresu u
    RESEND_COOLDOWN_SECONDS se preskače i vraća True: link je upravo poslat.
    """
    email = email or user.email
    cooldown_key = f"email-verification:{user.pk}:{_email_digest(email)}"
    if not cache.add(cooldown_key, True, RESEND_COOLDOWN_SECONDS):
        return True

    change = email.lower() != user.email.lower()
    context = {
        "username": user.username,
        "url": verification_url(make_token(user, email)),
        "expires_at": timezone.now() + settings.EMAIL_VERIFICATION_MAX_AGE,
        "change": change,
    }
    subject = "Potvrdite novu email adresu" if change else "Potvrdite email adresu"
    text = render_to_string("account/email/verify_email.txt", context)
    html = render_to_string("account/email/verify_email.html", context)
    try:
        send_mail(f"{subject} | Moji Računi", text, None, [email], html_message=html)
    except OSError:
        #* SMTP i mrežne greške (smtplib.SMTPException je OSError): zahtev uspeva, a korisnik može da
        #* zatraži nov link odmah
        logger.exception("Slanje linka za potvrdu email-a nije uspelo (korisnik %s)", user.pk)
        cache.delete(cooldown_key)
        return False
    return True


def verify_email(token):
    """
    Potvrđuje adresu iz linka i vraća (korisnik, VerificationResult). Ponovo otvoren link istog
    naloga daje ALREADY_VERIFIED. Nepostojeći ili blokiran nalog i adresa koja se u međuvremenu
    promenila -> TokenInvalid.
    """
    try:
        data = signing.loads(token, salt=TOKEN_SALT, max_age=settings.EMAIL_VERIFICATION_MAX_AGE)
    except signing.SignatureExpired as e:
        raise TokenExpired() from e
    except signing.BadSignature as e:
        raise TokenInvalid() from e
    if not isinstance(data, dict):
        raise TokenInvalid()

    with transaction.atomic():
        user = User.objects.select_for_update().filter(pk=data.get("u"), is_active=True).first()
        if user is None:
            raise TokenInvalid()
        digest = data.get("e")
        now = timezone.now()

        if user.pendingEmail and digest == _email_digest(user.pendingEmail):
            if email_taken(user.pendingEmail, exclude=user):
                raise EmailTaken()
            user.email = user.pendingEmail
            user.pendingEmail = ""
            user.emailVerified = True
            user.emailVerifiedAt = now
            user.save(update_fields=["email", "pendingEmail", "emailVerified", "emailVerifiedAt"])
            return user, VerificationResult.EMAIL_CHANGED

        if digest != _email_digest(user.email):
            raise TokenInvalid()
        if user.emailVerified:
            return user, VerificationResult.ALREADY_VERIFIED
        user.emailVerified = True
        user.emailVerifiedAt = now
        user.save(update_fields=["emailVerified", "emailVerifiedAt"])
        return user, VerificationResult.VERIFIED


def resend_verification_email(*, email=None, username=None):
    """
    Nov link za aktivan nalog sa nepotvrđenom adresom, pronađen po email-u ili korisničkom imenu.
    Za nepostojeći, potvrđen ili blokiran nalog ne radi ništa (pozivalac uvek odgovara isto).
    """
    users = User.objects.filter(is_active=True, emailVerified=False)
    if email:
        users = users.annotate(email_lower=Lower("email")).filter(email_lower=email.lower())
    else:
        #* Collation baze: korisničko ime se poredi kao pri prijavi (velika i mala slova su isto)
        users = users.filter(username=username)
    user = users.first()
    if user is not None:
        send_verification_email(user)
