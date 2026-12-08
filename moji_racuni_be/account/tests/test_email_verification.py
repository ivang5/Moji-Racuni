"""
Testovi: potvrda email adrese (registracija, link, prijava i refresh pre i posle potvrde, ponovno
slanje, izmena email-a na Profilu, podešavanja i migracija postojećih naloga).

Email se u testovima ne šalje: Django test okruženje koristi locmem backend (`mailoutbox`).
"""
import re
import smtplib
import time
from datetime import timedelta
from importlib import import_module
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import pytest
from django.apps import apps
from django.core import signing
from django.utils import timezone
from rest_framework.throttling import ScopedRateThrottle

from account import email_verification
from account.checks import check_email_settings
from account.email_verification import make_token
from account.models import User
from account.tests.factories import DEFAULT_PASSWORD, UserFactory

pytestmark = pytest.mark.django_db

VERIFY_URL = "/api/email-verification/"
RESEND_URL = "/api/email-verification/resend/"
REGISTRATION = {"email": "novi@example.com", "username": "novi", "password": "Nova-lozinka-123"}


def _link(message):
    links = re.findall(r"https?://\S+", message.body)
    assert len(links) == 1, message.body
    return links[0]


def _token(message):
    return parse_qs(urlsplit(_link(message)).query)["token"][0]


def _login(client, username="novi", password="Nova-lozinka-123"):
    return client.post("/api/token/", {"username": username, "password": password}, format="json")


def _verify(client, token):
    return client.post(VERIFY_URL, {"token": token}, format="json")


@pytest.fixture
def unverified_user(db):
    return UserFactory(username="nepotvrdjen", email="nepotvrdjen@example.com", unverified=True)


@pytest.fixture
def forget_sent_links():
    """Briše pauzu između dva linka za istu adresu (keš), kao da je prošao minut."""
    from django.core.cache import cache

    return cache.clear


# ----------------------------------------------------------
#  Registracija -> email -> potvrda -> prijava
# ----------------------------------------------------------

def test_registration_sends_verification_email(api_client, mailoutbox, settings):
    settings.FRONTEND_URL = "https://moji-racuni.example"

    response = api_client.post("/api/users/", REGISTRATION, format="json")

    assert response.status_code == 201
    assert len(mailoutbox) == 1
    message = mailoutbox[0]
    assert message.to == ["novi@example.com"]
    assert message.subject == "Potvrdite email adresu | Moji Računi"
    assert message.from_email == settings.DEFAULT_FROM_EMAIL
    assert "Zdravo, novi!" in message.body
    #* Link vodi na stranicu FE-a, ne na API
    link = urlsplit(_link(message))
    assert (link.scheme, link.netloc, link.path) == ("https", "moji-racuni.example", "/potvrda-emaila")
    #* Link ne sadrži adresu (vidi se u logovima servera)
    assert "novi@example.com" not in _link(message)
    #* HTML verzija ima isti link
    html, mimetype = message.alternatives[0]
    assert mimetype == "text/html"
    assert _link(message).replace("&", "&amp;") in html


def test_full_flow_registration_verification_login(api_client, mailoutbox):
    api_client.post("/api/users/", REGISTRATION, format="json")
    assert _login(api_client).status_code == 403

    response = _verify(api_client, _token(mailoutbox[0]))

    assert response.status_code == 200
    assert response.json() == {"username": "novi", "email": "novi@example.com", "result": "verified"}
    user = User.objects.get(username="novi")
    assert user.emailVerified is True
    assert timezone.now() - user.emailVerifiedAt < timedelta(minutes=1)
    #* Potvrda ne prijavljuje korisnika; prijava lozinkom sada uspeva
    assert set(_login(api_client).json()) == {"access", "refresh"}


def test_registration_succeeds_when_email_cannot_be_sent(api_client, mailoutbox, caplog):
    with mock.patch.object(email_verification, "send_mail", side_effect=smtplib.SMTPServerDisconnected("veza")):
        response = api_client.post("/api/users/", REGISTRATION, format="json")

    assert response.status_code == 201
    assert response.json()["verificationEmailSent"] is False
    assert User.objects.filter(username="novi", emailVerified=False).exists()
    assert "Slanje linka za potvrdu email-a nije uspelo" in caplog.text
    #* Neuspeh ne pokreće pauzu: nov link može odmah
    assert api_client.post(RESEND_URL, {"email": "novi@example.com"}, format="json").status_code == 204
    assert len(mailoutbox) == 1


def test_verification_link_opened_again_reports_already_verified(api_client, mailoutbox):
    api_client.post("/api/users/", REGISTRATION, format="json")
    token = _token(mailoutbox[0])
    _verify(api_client, token)

    response = _verify(api_client, token)

    assert response.status_code == 200
    assert response.json()["result"] == "already_verified"


def test_verification_ignores_session_token(api_client, unverified_user):
    #* Istekla sesija u browser-u ne sme da obori potvrdu (endpoint ne čita Authorization)
    api_client.credentials(HTTP_AUTHORIZATION="Bearer istekao-token")

    response = _verify(api_client, make_token(unverified_user, unverified_user.email))

    assert response.status_code == 200


# ----------------------------------------------------------
#  Neispravan i istekao link
# ----------------------------------------------------------

def test_expired_token_returns_400(api_client, unverified_user, settings):
    settings.EMAIL_VERIFICATION_MAX_AGE = timedelta(hours=48)
    with mock.patch("time.time", return_value=time.time() - 49 * 3600):
        token = make_token(unverified_user, unverified_user.email)

    response = _verify(api_client, token)

    assert response.status_code == 400
    assert response.json() == {"code": "TOKEN_EXPIRED", "detail": "Link za potvrdu email adrese je istekao."}
    unverified_user.refresh_from_db()
    assert unverified_user.emailVerified is False


def test_token_within_max_age_is_accepted(api_client, unverified_user, settings):
    settings.EMAIL_VERIFICATION_MAX_AGE = timedelta(hours=48)
    with mock.patch("time.time", return_value=time.time() - 47 * 3600):
        token = make_token(unverified_user, unverified_user.email)

    assert _verify(api_client, token).status_code == 200


def _other_salt_token(user):
    return signing.dumps({"u": user.pk, "e": email_verification._email_digest(user.email)}, salt="drugi-salt")


@pytest.mark.parametrize(
    "make",
    [
        pytest.param(lambda user: "nije-token", id="nije-token"),
        pytest.param(lambda user: make_token(user, user.email)[:-2] + "xx", id="izmenjen-potpis"),
        pytest.param(_other_salt_token, id="drugi-salt"),
        pytest.param(lambda user: make_token(user, "drugi@example.com"), id="druga-adresa"),
    ],
)
def test_invalid_token_returns_400(api_client, unverified_user, make):
    response = _verify(api_client, make(unverified_user))

    assert response.status_code == 400
    assert response.json() == {"code": "TOKEN_INVALID", "detail": "Link za potvrdu email adrese nije ispravan."}
    unverified_user.refresh_from_db()
    assert unverified_user.emailVerified is False


def test_token_without_body_returns_400(api_client):
    response = api_client.post(VERIFY_URL, {}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"token": ["Polje je obavezno."]}


@pytest.mark.parametrize("change", ["blokiran", "obrisan"])
def test_token_of_blocked_or_deleted_user_is_invalid(api_client, unverified_user, change):
    token = make_token(unverified_user, unverified_user.email)
    if change == "blokiran":
        unverified_user.is_active = False
        unverified_user.save()
    else:
        unverified_user.delete()

    response = _verify(api_client, token)

    assert response.status_code == 400
    assert response.json()["code"] == "TOKEN_INVALID"


def test_token_for_previous_email_is_invalid(api_client, unverified_user):
    token = make_token(unverified_user, unverified_user.email)
    unverified_user.email = "drugi@example.com"
    unverified_user.save()

    assert _verify(api_client, token).json()["code"] == "TOKEN_INVALID"


def test_verification_is_throttled(api_client, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "email_verify", "2/min")

    statuses = [_verify(api_client, "nije-token").status_code for _ in range(3)]

    assert statuses == [400, 400, 429]


# ----------------------------------------------------------
#  Prijava i refresh pre potvrde
# ----------------------------------------------------------

def test_login_of_unverified_user_with_correct_password_returns_403(api_client, unverified_user):
    response = _login(api_client, "nepotvrdjen", DEFAULT_PASSWORD)

    assert response.status_code == 403
    assert response.json() == {
        "code": "EMAIL_NOT_VERIFIED",
        "detail": "Email adresa nije potvrđena. Otvorite link koji smo poslali na nju, pa se prijavite.",
    }


def test_login_of_unverified_user_with_wrong_password_does_not_reveal_status(api_client, unverified_user):
    #* Bez tačne lozinke nepotvrđen nalog izgleda isto kao pogrešna lozinka
    unverified = _login(api_client, "nepotvrdjen", "pogresna")
    unknown = _login(api_client, "ne_postoji", "pogresna")

    assert unverified.status_code == unknown.status_code == 401
    assert unverified.json() == unknown.json()


def test_login_of_blocked_unverified_user_returns_401(api_client, unverified_user):
    unverified_user.is_active = False
    unverified_user.save()

    response = _login(api_client, "nepotvrdjen", DEFAULT_PASSWORD)

    assert response.status_code == 401
    assert response.json()["detail"] == "Pogrešno korisničko ime ili lozinka."


def test_refresh_requires_verified_email(api_client, regular_user):
    tokens = _login(api_client, "regular", DEFAULT_PASSWORD).json()
    regular_user.emailVerified = False
    regular_user.save()

    response = api_client.post("/api/token/refresh/", {"refresh": tokens["refresh"]}, format="json")

    #* Nepotvrđen nalog ne dobija nov access token, ni sa ispravnim refresh tokenom
    assert response.status_code == 401
    assert response.json()["code"] == "AUTHENTICATION_FAILED"


def test_refresh_works_after_verification(api_client, unverified_user):
    _verify(api_client, make_token(unverified_user, unverified_user.email))
    tokens = _login(api_client, "nepotvrdjen", DEFAULT_PASSWORD).json()

    response = api_client.post("/api/token/refresh/", {"refresh": tokens["refresh"]}, format="json")

    assert response.status_code == 200


# ----------------------------------------------------------
#  POST /api/email-verification/resend/
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "payload",
    [{"email": "NEPOTVRDJEN@example.com"}, {"username": "Nepotvrdjen"}],
    ids=["email", "korisnicko-ime"],
)
def test_resend_sends_new_link(api_client, unverified_user, mailoutbox, payload):
    response = api_client.post(RESEND_URL, payload, format="json")

    assert response.status_code == 204
    assert [message.to for message in mailoutbox] == [["nepotvrdjen@example.com"]]
    assert _verify(api_client, _token(mailoutbox[0])).json()["result"] == "verified"


@pytest.mark.parametrize(
    "payload",
    [
        pytest.param({"email": "ne_postoji@example.com"}, id="nepostojeci-email"),
        pytest.param({"username": "ne_postoji"}, id="nepostojece-ime"),
        pytest.param({"email": "regular@example.com"}, id="potvrdjen"),
        pytest.param({"email": "blokiran@example.com"}, id="blokiran"),
    ],
)
def test_resend_response_does_not_reveal_account(api_client, regular_user, mailoutbox, payload):
    UserFactory(username="blokiran", email="blokiran@example.com", unverified=True, is_active=False)

    response = api_client.post(RESEND_URL, payload, format="json")

    #* Isti odgovor kao za nalog kome je link poslat
    assert response.status_code == 204
    assert response.content == b""
    assert mailoutbox == []


@pytest.mark.parametrize(
    "payload",
    [{}, {"email": "a@example.com", "username": "a"}, {"email": ""}],
    ids=["bez-polja", "oba-polja", "prazan-email"],
)
def test_resend_requires_email_or_username(api_client, payload):
    response = api_client.post(RESEND_URL, payload, format="json")

    assert response.status_code == 400


def test_resend_within_cooldown_sends_one_email(api_client, unverified_user, mailoutbox, forget_sent_links):
    payload = {"email": "nepotvrdjen@example.com"}

    statuses = [api_client.post(RESEND_URL, payload, format="json").status_code for _ in range(2)]

    assert statuses == [204, 204]
    assert len(mailoutbox) == 1
    forget_sent_links()
    api_client.post(RESEND_URL, payload, format="json")
    assert len(mailoutbox) == 2


def test_resend_is_throttled(api_client, unverified_user, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "email_resend", "2/min")
    payload = {"email": "ne_postoji@example.com"}

    statuses = [api_client.post(RESEND_URL, payload, format="json").status_code for _ in range(3)]

    assert statuses == [204, 204, 429]


def test_old_link_still_works_after_resend(api_client, unverified_user, mailoutbox):
    old = make_token(unverified_user, unverified_user.email)
    api_client.post(RESEND_URL, {"email": "nepotvrdjen@example.com"}, format="json")

    assert _verify(api_client, old).json()["result"] == "verified"


# ----------------------------------------------------------
#  Izmena email-a na Profilu (PUT /api/users/<id>/)
# ----------------------------------------------------------

def _change_email(client, user, email, username=None):
    payload = {"username": username or user.username, "email": email}
    return client.put(f"/api/users/{user.id}/", payload, format="json")


def test_new_email_replaces_old_only_after_verification(regular_client, regular_user, api_client, mailoutbox):
    _change_email(regular_client, regular_user, "novo@example.com")
    message = mailoutbox[0]
    assert message.subject == "Potvrdite novu email adresu | Moji Računi"
    assert "Zatražili ste promenu email adrese" in message.body
    #* Do potvrde nalog koristi staru adresu i prijava radi kao ranije
    assert _login(api_client, "regular", DEFAULT_PASSWORD).status_code == 200

    response = _verify(api_client, _token(message))

    assert response.json() == {"username": "regular", "email": "novo@example.com", "result": "email_changed"}
    regular_user.refresh_from_db()
    assert (regular_user.email, regular_user.pendingEmail, regular_user.emailVerified) == ("novo@example.com", "", True)
    assert regular_user.emailVerifiedAt is not None
    #* Isti link otvoren ponovo
    assert _verify(api_client, _token(message)).json()["result"] == "already_verified"


def test_link_for_old_email_is_invalid_after_change(regular_client, regular_user, api_client, mailoutbox):
    old = make_token(regular_user, regular_user.email)
    _change_email(regular_client, regular_user, "novo@example.com")
    _verify(api_client, _token(mailoutbox[0]))

    assert _verify(api_client, old).json()["code"] == "TOKEN_INVALID"


def test_current_email_cancels_pending_change(regular_client, regular_user, api_client, mailoutbox):
    _change_email(regular_client, regular_user, "novo@example.com")
    token = _token(mailoutbox[0])

    response = _change_email(regular_client, regular_user, "regular@example.com")

    assert response.json()["pendingEmail"] == ""
    assert len(mailoutbox) == 1
    #* Link za otkazanu adresu više ne važi
    assert _verify(api_client, token).json()["code"] == "TOKEN_INVALID"


def test_other_new_email_replaces_pending_one(regular_client, regular_user, api_client, mailoutbox):
    _change_email(regular_client, regular_user, "prvo@example.com")
    first = _token(mailoutbox[0])

    _change_email(regular_client, regular_user, "drugo@example.com")

    assert [message.to for message in mailoutbox] == [["prvo@example.com"], ["drugo@example.com"]]
    assert _verify(api_client, first).json()["code"] == "TOKEN_INVALID"
    assert _verify(api_client, _token(mailoutbox[1])).json()["email"] == "drugo@example.com"


def test_same_pending_email_resends_link_after_cooldown(regular_client, regular_user, mailoutbox, forget_sent_links):
    _change_email(regular_client, regular_user, "novo@example.com")
    _change_email(regular_client, regular_user, "novo@example.com")
    assert len(mailoutbox) == 1

    forget_sent_links()
    _change_email(regular_client, regular_user, "novo@example.com")

    assert len(mailoutbox) == 2


def test_pending_email_taken_meanwhile_returns_409(regular_client, regular_user, api_client, mailoutbox):
    _change_email(regular_client, regular_user, "novo@example.com")
    UserFactory(username="brzi", email="Novo@example.com")

    response = _verify(api_client, _token(mailoutbox[0]))

    assert response.status_code == 409
    assert response.json()["code"] == "EMAIL_TAKEN"
    regular_user.refresh_from_db()
    assert regular_user.email == "regular@example.com"


def test_email_change_is_not_saved_when_email_cannot_be_sent(regular_client, regular_user):
    with mock.patch.object(email_verification, "send_mail", side_effect=OSError("nema mreže")):
        response = _change_email(regular_client, regular_user, "novo@example.com", username="regular_novo")

    assert response.status_code == 503
    assert response.json()["code"] == "EMAIL_UNAVAILABLE"
    regular_user.refresh_from_db()
    assert (regular_user.username, regular_user.pendingEmail) == ("regular", "")


def test_email_change_is_throttled(regular_client, regular_user, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "email_change", "2/min")

    statuses = [_change_email(regular_client, regular_user, f"novo{i}@example.com").status_code for i in range(3)]

    assert statuses == [200, 200, 429]
    #* Izmena samo korisničkog imena nije ograničena
    assert _change_email(regular_client, regular_user, "regular@example.com", username="regular2").status_code == 200


def test_admin_changes_other_users_email_directly(admin_api_client, regular_user, mailoutbox):
    payload = {"username": "regular", "email": "novo@example.com", "is_active": True}

    response = admin_api_client.put(f"/api/users/{regular_user.id}/", payload, format="json")

    assert (response.json()["email"], response.json()["pendingEmail"]) == ("novo@example.com", "")
    assert mailoutbox == []


def test_admin_own_email_change_requires_verification(admin_api_client, admin_user, mailoutbox):
    response = _change_email(admin_api_client, admin_user, "novi-admin@example.com")

    assert response.json()["pendingEmail"] == "novi-admin@example.com"
    assert len(mailoutbox) == 1


# ----------------------------------------------------------
#  Postojeći nalozi i superuser
# ----------------------------------------------------------

def test_migration_marks_existing_users_verified():
    migration = import_module("account.migrations.0005_email_verification")
    users = [UserFactory(unverified=True), UserFactory(unverified=True, is_active=False)]

    migration.mark_existing_users_verified(apps, None)

    assert all(User.objects.get(pk=user.pk).emailVerified for user in users)


def test_createsuperuser_account_is_verified():
    user = User.objects.create_superuser(username="glavni", email="glavni@example.com", password=DEFAULT_PASSWORD)

    assert user.emailVerified is True
    assert user.emailVerifiedAt is not None


def test_new_user_is_unverified_by_default():
    user = User.objects.create_user(username="obican", email="obican@example.com", password=DEFAULT_PASSWORD)

    assert user.emailVerified is False


# ----------------------------------------------------------
#  Provere podešavanja (manage.py check)
# ----------------------------------------------------------

def _check_ids():
    return [warning.id for warning in check_email_settings(None)]


def test_email_checks_pass_with_production_settings(settings):
    settings.DEBUG = False
    settings.MAILERS = {"default": {"BACKEND": "django.core.mail.backends.smtp.EmailBackend", "OPTIONS": {}}}
    settings.FRONTEND_URL = "https://moji-racuni.example"

    assert _check_ids() == []


def test_email_checks_warn_about_console_backend_and_default_frontend_url(settings):
    settings.DEBUG = False
    settings.MAILERS = {"default": {"BACKEND": settings.EMAIL_CONSOLE_BACKEND}}
    settings.FRONTEND_URL = "http://localhost:3000"

    assert _check_ids() == ["account.W001", "account.W002"]


def test_email_checks_are_silent_in_debug(settings):
    settings.DEBUG = True
    settings.MAILERS = {"default": {"BACKEND": settings.EMAIL_CONSOLE_BACKEND}}
    settings.FRONTEND_URL = "http://localhost:3000"

    assert _check_ids() == []
