"""
Testovi: zaboravljena lozinka (zahtev za link, email, provera linka, nova lozinka, poništavanje
sesija, istekao i iskorišćen link, throttling).

Email se u testovima ne šalje: Django test okruženje koristi locmem backend (`mailoutbox`).
"""
import re
import smtplib
from datetime import UTC, datetime, timedelta
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import pytest
from django.core.cache import cache
from rest_framework.throttling import ScopedRateThrottle

from account.models import User
from account.password_reset import ResetTokenGenerator, encode_uid, token_generator
from account.tests.factories import DEFAULT_PASSWORD, UserFactory

pytestmark = pytest.mark.django_db

REQUEST_URL = "/api/password-reset/"
CHECK_URL = "/api/password-reset/check/"
CONFIRM_URL = "/api/password-reset/confirm/"
NEW_PASSWORD = "Nova-lozinka-456"


def _link(message):
    links = re.findall(r"https?://\S+", message.body)
    assert len(links) == 1, message.body
    return links[0]


def _link_params(message):
    """uid i token iz fragmenta linka (#uid=...&token=...)."""
    params = parse_qs(urlsplit(_link(message)).fragment)
    return {"uid": params["uid"][0], "token": params["token"][0]}


def _params(user):
    return {"uid": encode_uid(user), "token": token_generator.make_token(user)}


def _confirm(client, params, password=NEW_PASSWORD):
    return client.post(CONFIRM_URL, {**params, "password": password}, format="json")


def _login(client, username, password):
    return client.post("/api/token/", {"username": username, "password": password}, format="json")


def _token_made_minutes_ago(user, minutes):
    with mock.patch.object(ResetTokenGenerator, "_now", return_value=datetime.now() - timedelta(minutes=minutes)):
        return token_generator.make_token(user)


# ----------------------------------------------------------
#  POST /api/password-reset/ (zahtev za link)
# ----------------------------------------------------------

def test_request_sends_reset_link(api_client, regular_user, mailoutbox, settings):
    settings.FRONTEND_URL = "https://moji-racuni.example"

    response = api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    assert response.status_code == 204
    assert len(mailoutbox) == 1
    message = mailoutbox[0]
    assert message.to == ["regular@example.com"]
    assert message.subject == "Nova lozinka | Moji Računi"
    assert message.from_email == settings.DEFAULT_FROM_EMAIL
    #* Korisničko ime je u poruci: prijava traži ime, a ne email
    assert "Zdravo, regular!" in message.body
    assert "nalog „regular”" in message.body
    #* uid i token su u fragmentu, koji browser ne šalje serveru (ne ulaze u access log)
    link = urlsplit(_link(message))
    assert (link.scheme, link.netloc, link.path, link.query) == ("https", "moji-racuni.example", "/nova-lozinka", "")
    assert _link_params(message) == {"uid": encode_uid(regular_user), "token": mock.ANY}
    html, mimetype = message.alternatives[0]
    assert mimetype == "text/html"
    #* U HTML-u je & u adresi zapisan kao &amp;
    assert _link(message).replace("&", "&amp;") in html


def test_link_expiry_time_is_in_email(api_client, regular_user, mailoutbox, settings):
    settings.PASSWORD_RESET_TIMEOUT = 3600
    fixed_now = datetime(2026, 12, 9, 10, 30, tzinfo=UTC)

    with mock.patch("account.password_reset.timezone.now", return_value=fixed_now):
        api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    #* 11:30 UTC = 12:30 po lokalnom vremenu (Europe/Belgrade, zimsko računanje vremena)
    assert "Link važi do 09.12.2026. u 12:30" in mailoutbox[0].body


@pytest.mark.parametrize(
    "email",
    ["nepostojeci@example.com", "blokiran@example.com"],
    ids=["nepostojeca-adresa", "blokiran-nalog"],
)
def test_request_response_does_not_reveal_account(api_client, regular_user, mailoutbox, email):
    UserFactory(username="blokiran", email="blokiran@example.com", is_active=False)

    response = api_client.post(REQUEST_URL, {"email": email}, format="json")
    existing = api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    #* Isti odgovor kao za postojeći nalog; email dobija samo postojeći aktivan nalog
    assert (response.status_code, response.content) == (existing.status_code, existing.content) == (204, b"")
    assert [message.to for message in mailoutbox] == [["regular@example.com"]]


def test_request_ignores_letter_case_of_email(api_client, regular_user, mailoutbox):
    response = api_client.post(REQUEST_URL, {"email": "Regular@Example.COM"}, format="json")

    assert response.status_code == 204
    assert mailoutbox[0].to == ["regular@example.com"]


def test_request_for_unverified_email_sends_link(api_client, mailoutbox):
    UserFactory(username="nepotvrdjen", email="nepotvrdjen@example.com", unverified=True)

    api_client.post(REQUEST_URL, {"email": "nepotvrdjen@example.com"}, format="json")

    assert mailoutbox[0].to == ["nepotvrdjen@example.com"]


def test_request_does_not_use_pending_email(api_client, regular_user, mailoutbox):
    regular_user.pendingEmail = "nova@example.com"
    regular_user.save()

    api_client.post(REQUEST_URL, {"email": "nova@example.com"}, format="json")
    api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    #* Nova adresa sa Profila još nije potvrđena, pa link ide samo na trenutnu
    assert [message.to for message in mailoutbox] == [["regular@example.com"]]


@pytest.mark.parametrize(
    "payload, errors",
    [
        ({}, {"email": ["Polje je obavezno."]}),
        ({"email": "nije-adresa"}, {"email": ["Unesite ispravnu email adresu."]}),
    ],
    ids=["bez-adrese", "neispravna-adresa"],
)
def test_request_validates_email(api_client, payload, errors):
    response = api_client.post(REQUEST_URL, payload, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == errors


def test_request_within_cooldown_sends_one_email(api_client, regular_user, mailoutbox):
    for _ in range(2):
        assert api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json").status_code == 204
    assert len(mailoutbox) == 1

    #* Kada pauza prođe (keš obrisan, kao da je prošao minut), stiže nov link
    cache.clear()
    api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")
    assert len(mailoutbox) == 2


def test_request_when_email_cannot_be_sent(api_client, regular_user, mailoutbox, caplog):
    with mock.patch("account.password_reset.send_mail", side_effect=smtplib.SMTPException("ne radi")):
        response = api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    #* Odgovor je isti (ne otkriva nalog); greška je u logu, a nov pokušaj može odmah
    assert response.status_code == 204
    assert "Slanje linka za novu lozinku nije uspelo" in caplog.text
    api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")
    assert len(mailoutbox) == 1


def test_request_is_throttled_by_ip(api_client, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "password_reset", "2/min")

    statuses = [
        api_client.post(REQUEST_URL, {"email": f"adresa{i}@example.com"}, format="json").status_code
        for i in range(3)
    ]

    assert statuses == [204, 204, 429]


def test_request_ignores_session_token(api_client, regular_user, mailoutbox):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer istekao-token")

    response = api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")

    assert response.status_code == 204


# ----------------------------------------------------------
#  Ceo tok: email -> provera linka -> nova lozinka -> prijava
# ----------------------------------------------------------

def test_full_flow_request_check_confirm_login(api_client, regular_user, mailoutbox):
    api_client.post(REQUEST_URL, {"email": "regular@example.com"}, format="json")
    params = _link_params(mailoutbox[0])

    check = api_client.post(CHECK_URL, params, format="json")
    assert check.status_code == 200
    assert check.json() == {"username": "regular"}

    response = _confirm(api_client, params)
    assert response.status_code == 200
    assert response.json() == {"username": "regular"}

    #* Reset ne prijavljuje korisnika; prijava radi samo novom lozinkom
    assert _login(api_client, "regular", DEFAULT_PASSWORD).status_code == 401
    assert _login(api_client, "regular", NEW_PASSWORD).status_code == 200


def test_check_does_not_use_up_link(api_client, regular_user):
    params = _params(regular_user)

    for _ in range(2):
        assert api_client.post(CHECK_URL, params, format="json").status_code == 200
    assert _confirm(api_client, params).status_code == 200


def test_link_cannot_be_used_twice(api_client, regular_user):
    params = _params(regular_user)
    assert _confirm(api_client, params).status_code == 200

    again = _confirm(api_client, params, password="Treca-lozinka-789")
    check = api_client.post(CHECK_URL, params, format="json")

    expected = {"code": "TOKEN_INVALID", "detail": "Link za novu lozinku nije ispravan ili je već iskorišćen."}
    assert (again.status_code, again.json()) == (400, expected)
    assert (check.status_code, check.json()) == (400, expected)
    regular_user.refresh_from_db()
    assert regular_user.check_password(NEW_PASSWORD)


def test_reset_logs_out_all_sessions(api_client, regular_user):
    old = _login(api_client, "regular", DEFAULT_PASSWORD).json()
    #* Link zatražen posle prijave (prijava menja last_login, od kog zavisi token)
    regular_user.refresh_from_db()

    assert _confirm(api_client, _params(regular_user)).status_code == 200

    #* Stara sesija (npr. u drugom tabu) se odjavljuje pri sledećem osvežavanju tokena
    response = api_client.post("/api/token/refresh/", {"refresh": old["refresh"]}, format="json")
    assert response.status_code == 401


def test_reset_verifies_unverified_email(api_client):
    user = UserFactory(username="nepotvrdjen", email="nepotvrdjen@example.com", unverified=True)

    _confirm(api_client, _params(user))

    #* Otvoren link dokazuje pristup sandučetu, pa prijava odmah radi
    user.refresh_from_db()
    assert user.emailVerified is True
    assert user.emailVerifiedAt is not None
    assert _login(api_client, "nepotvrdjen", NEW_PASSWORD).status_code == 200


def test_reset_keeps_verification_time_of_verified_email(api_client, regular_user):
    assert regular_user.emailVerifiedAt is None

    _confirm(api_client, _params(regular_user))

    regular_user.refresh_from_db()
    assert regular_user.emailVerified is True
    assert regular_user.emailVerifiedAt is None


def test_confirm_ignores_session_token(api_client, regular_user):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer istekao-token")

    assert api_client.post(CHECK_URL, _params(regular_user), format="json").status_code == 200
    assert _confirm(api_client, _params(regular_user)).status_code == 200


# ----------------------------------------------------------
#  Neispravan, istekao i zastareo link
# ----------------------------------------------------------

def test_expired_link_returns_400(api_client, regular_user, settings):
    settings.PASSWORD_RESET_TIMEOUT = 3600
    params = {"uid": encode_uid(regular_user), "token": _token_made_minutes_ago(regular_user, 61)}

    check = api_client.post(CHECK_URL, params, format="json")
    response = _confirm(api_client, params)

    expected = {"code": "TOKEN_EXPIRED", "detail": "Link za novu lozinku je istekao."}
    assert (check.status_code, check.json()) == (400, expected)
    assert (response.status_code, response.json()) == (400, expected)
    regular_user.refresh_from_db()
    assert regular_user.check_password(DEFAULT_PASSWORD)


def test_link_within_timeout_is_accepted(api_client, regular_user, settings):
    settings.PASSWORD_RESET_TIMEOUT = 3600
    params = {"uid": encode_uid(regular_user), "token": _token_made_minutes_ago(regular_user, 59)}

    assert _confirm(api_client, params).status_code == 200


def _tampered(params):
    return {**params, "token": params["token"][:-2] + ("00" if params["token"][-2:] != "00" else "11")}


@pytest.mark.parametrize(
    "make",
    [
        pytest.param(lambda user, other: {**_params(user), "token": "nije-token"}, id="nije-token"),
        pytest.param(lambda user, other: _tampered(_params(user)), id="izmenjen-token"),
        pytest.param(lambda user, other: {**_params(user), "uid": encode_uid(other)}, id="tudji-uid"),
        pytest.param(lambda user, other: {**_params(user), "uid": "!!!"}, id="neispravan-uid"),
        pytest.param(lambda user, other: {**_params(user), "uid": "YWJj"}, id="uid-nije-broj"),
        pytest.param(lambda user, other: {**_params(user), "uid": "OTk5OTk5OTk5OTk5OTk5OTk5OTk5OQ"}, id="uid-prevelik"),
        pytest.param(lambda user, other: {**_params(user), "uid": "OTk5OTk5"}, id="nepostojeci-nalog"),
        pytest.param(
            lambda user, other: {**_params(user), "token": "zzzzzzzzzzzzzz-" + _params(user)["token"].split("-")[1]},
            id="izmenjeno-vreme",
        ),
    ],
)
def test_invalid_link_returns_400(api_client, regular_user, other_regular_user, make):
    params = make(regular_user, other_regular_user)

    check = api_client.post(CHECK_URL, params, format="json")
    response = _confirm(api_client, params)

    assert check.status_code == response.status_code == 400
    assert check.json()["code"] == response.json()["code"] == "TOKEN_INVALID"
    for user in (regular_user, other_regular_user):
        user.refresh_from_db()
        assert user.check_password(DEFAULT_PASSWORD)


def test_tampered_old_token_is_invalid_not_expired(api_client, regular_user, settings):
    settings.PASSWORD_RESET_TIMEOUT = 3600
    token = _token_made_minutes_ago(regular_user, 61)
    params = _tampered({"uid": encode_uid(regular_user), "token": token})

    #* "Istekao" se kaže samo za link koji je server zaista napravio
    assert api_client.post(CHECK_URL, params, format="json").json()["code"] == "TOKEN_INVALID"


def test_link_is_invalid_after_login(api_client, regular_user):
    params = _params(regular_user)

    #* Korisnik se setio lozinke: prijava menja last_login, pa stari link više ne važi
    assert _login(api_client, "regular", DEFAULT_PASSWORD).status_code == 200

    assert _confirm(api_client, params).json()["code"] == "TOKEN_INVALID"


def test_link_is_invalid_after_password_change(api_client, regular_client, regular_user):
    params = _params(regular_user)
    regular_client.put(
        f"/api/users/{regular_user.id}/password/",
        {"currentPassword": DEFAULT_PASSWORD, "password": NEW_PASSWORD},
        format="json",
    )

    assert _confirm(api_client, params, password="Treca-lozinka-789").json()["code"] == "TOKEN_INVALID"


def test_link_is_invalid_after_email_change(api_client, regular_user):
    params = _params(regular_user)
    regular_user.email = "druga@example.com"
    regular_user.save()

    assert _confirm(api_client, params).json()["code"] == "TOKEN_INVALID"


@pytest.mark.parametrize("change", ["blokiran", "obrisan"])
def test_link_of_blocked_or_deleted_user_is_invalid(api_client, regular_user, change):
    params = _params(regular_user)
    if change == "blokiran":
        regular_user.is_active = False
        regular_user.save()
    else:
        regular_user.delete()

    response = _confirm(api_client, params)

    assert response.status_code == 400
    assert response.json()["code"] == "TOKEN_INVALID"
    if change == "blokiran":
        regular_user.refresh_from_db()
        assert regular_user.check_password(DEFAULT_PASSWORD)


def test_check_without_body_returns_400(api_client):
    response = api_client.post(CHECK_URL, {}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"uid": ["Polje je obavezno."], "token": ["Polje je obavezno."]}


# ----------------------------------------------------------
#  Nova lozinka: pravila
# ----------------------------------------------------------

def test_weak_password_returns_400_and_keeps_link_valid(api_client, regular_user):
    params = _params(regular_user)

    response = _confirm(api_client, params, password="12345678")

    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert response.json()["fieldErrors"] == {
        "password": ["Ova lozinka je među najčešće korišćenim lozinkama.", "Ova lozinka sadrži samo cifre."]
    }
    regular_user.refresh_from_db()
    assert regular_user.check_password(DEFAULT_PASSWORD)
    #* Lozinka nije promenjena, pa isti link i dalje važi
    assert _confirm(api_client, params).status_code == 200


def test_password_similar_to_username_is_rejected(api_client):
    user = UserFactory(username="milanovic", email="milanovic@example.com")

    response = _confirm(api_client, _params(user), password="milanovic1")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["password"]


def test_confirm_without_password_returns_400(api_client, regular_user):
    response = api_client.post(CONFIRM_URL, _params(regular_user), format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"password": ["Polje je obavezno."]}


def test_password_keeps_spaces(api_client, regular_user):
    _confirm(api_client, _params(regular_user), password="  razmaci u lozinki  ")

    #* Razmaci su deo lozinke (kao pri registraciji i promeni lozinke)
    regular_user.refresh_from_db()
    assert regular_user.check_password("  razmaci u lozinki  ")


# ----------------------------------------------------------
#  Throttling provere linka i nove lozinke
# ----------------------------------------------------------

def test_check_and_confirm_are_throttled(api_client, monkeypatch):
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "password_reset_confirm", "2/min")
    params = {"uid": "MQ", "token": "nije-token"}

    statuses = [
        api_client.post(CHECK_URL, params, format="json").status_code,
        _confirm(api_client, params).status_code,
        _confirm(api_client, params).status_code,
    ]

    #* Provera i postavljanje lozinke dele isto ograničenje po IP adresi
    assert statuses == [400, 400, 429]


# ----------------------------------------------------------
#  Prijava beleži vreme (od njega zavisi važenje linka)
# ----------------------------------------------------------

def test_login_updates_last_login(api_client, regular_user):
    assert regular_user.last_login is None

    _login(api_client, "regular", DEFAULT_PASSWORD)

    assert User.objects.get(pk=regular_user.pk).last_login is not None
