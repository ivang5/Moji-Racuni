"""
Testovi: upravljanje korisnicima (lista, detalji, izmena, lozinka).

Prijavljen korisnik bez prava na akciju dobija 403, a 401 samo neprijavljen korisnik. Tuđi nalog
se REGULAR korisniku ponaša kao nepostojeći (404).
"""
import jwt
import pytest
from django.conf import settings
from django.utils import timezone

from account.models import User
from account.tests.factories import DEFAULT_PASSWORD, UserFactory
from receipt.tests.datasets import assert_json

pytestmark = pytest.mark.django_db

USER_FIELDS = {"id", "username", "email", "role", "date_joined", "is_active", "emailVerified", "pendingEmail"}


# ----------------------------------------------------------
#  Uklonjeni endpoint-i (FE ih ne koristi)
# ----------------------------------------------------------

@pytest.mark.parametrize("method", ["delete", "patch"])
def test_user_delete_and_partial_update_return_405(admin_api_client, regular_user, method):
    response = getattr(admin_api_client, method)(f"/api/users/{regular_user.id}/")

    assert response.status_code == 405
    assert User.objects.filter(id=regular_user.id).exists()


@pytest.mark.parametrize("path", ["/api/users/filter/", "/api/users/update-password/{id}/"])
def test_old_user_paths_are_removed(admin_api_client, admin_user, path):
    assert admin_api_client.get(path.format(id=admin_user.id)).status_code == 404


@pytest.mark.parametrize("client_fixture", ["admin_api_client", "regular_client", "api_client"])
def test_create_admin_endpoint_is_removed(request, client_fixture):
    client = request.getfixturevalue(client_fixture)

    response = client.post("/api/admins/", {"username": "haker", "email": "h@example.com", "role": "ADMIN"}, format="json")

    assert response.status_code == 404
    assert not User.objects.filter(username="haker").exists()


# ----------------------------------------------------------
#  GET /api/users/ (ADMIN, stranica "Korisnici")
# ----------------------------------------------------------

LIST_URL = "/api/users/"


def _usernames(rows):
    return [row["username"] for row in rows]


def test_users_list_returns_only_regular_users_newest_first(admin_api_client, admin_user):
    users = [UserFactory(username=f"korisnik_{i:02d}") for i in range(13)]

    response = admin_api_client.get(LIST_URL)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"results", "page", "pageCount", "count"}
    assert (body["page"], body["pageCount"], body["count"]) == (1, 2, 13)
    #* 12 po stranici, samo REGULAR (admin se ne prikazuje); podrazumevano od najnovijeg naloga
    assert [u["id"] for u in body["results"]] == [u.id for u in reversed(users[1:])]

    page2 = admin_api_client.get(LIST_URL, {"page": 2}).json()
    assert page2["page"] == 2
    assert _usernames(page2["results"]) == ["korisnik_00"]

    #* Nepostojeća ili neispravna stranica -> prva stranica
    assert admin_api_client.get(LIST_URL, {"page": 99}).json()["page"] == 1
    assert admin_api_client.get(LIST_URL, {"page": "x"}).json()["page"] == 1


@pytest.mark.parametrize(
    "sort, expected",
    [
        pytest.param("id", ["marko", "marija", "jovan"], id="id"),
        pytest.param("-id", ["jovan", "marija", "marko"], id="id-opadajuce"),
        pytest.param("date_joined", ["marko", "marija", "jovan"], id="najstariji"),
        pytest.param("username", ["jovan", "marija", "marko"], id="korisnicko-ime"),
        pytest.param("-username", ["marko", "marija", "jovan"], id="korisnicko-ime-opadajuce"),
        pytest.param("email", ["jovan", "marija", "marko"], id="email"),
    ],
)
def test_users_list_sort(admin_api_client, sort, expected):
    UserFactory(username="marko", email="c@example.com")
    UserFactory(username="marija", email="b@example.com")
    UserFactory(username="jovan", email="a@example.com")

    rows = admin_api_client.get(LIST_URL, {"sort": sort}).json()["results"]

    assert _usernames(rows) == expected


def test_users_list_search_and_sort(admin_api_client):
    UserFactory(username="marko", email="marko@example.com")
    UserFactory(username="marija", email="marija@example.com")
    UserFactory(username="jovan", email="jovan@example.com")

    response = admin_api_client.get(LIST_URL, {"q": "mar", "sort": "-username"})

    assert _usernames(response.json()["results"]) == ["marko", "marija"]


@pytest.mark.parametrize(
    "q",
    [
        pytest.param("MAR", id="korisnicko-ime-velika-slova"),
        pytest.param("márk", id="korisnicko-ime-akcenat"),
        pytest.param("МАРКО", id="korisnicko-ime-cirilicom"),
        pytest.param("MARKO@EXAMPLE", id="email-velika-slova"),
        pytest.param("ko@ex", id="deo-email-a"),
    ],
)
def test_users_list_search_is_case_and_accent_insensitive(admin_api_client, q):
    #* Collation baze (utf8mb4_unicode_ci) ne razlikuje velika i mala slova ni akcente
    UserFactory(username="Marko", email="marko@example.com")
    UserFactory(username="jovan", email="jovan@example.com")

    response = admin_api_client.get(LIST_URL, {"q": q})

    assert _usernames(response.json()["results"]) == ["Marko"]


def test_users_list_search_by_id_is_exact(admin_api_client):
    #* Imena bez cifara: broj se poklapa samo sa id-jem
    users = [UserFactory(username=f"korisnik_{chr(ord('a') + i)}") for i in range(12)]
    target = users[1]

    rows = admin_api_client.get(LIST_URL, {"q": target.id}).json()["results"]

    #* Kao ID u pretrazi računa i prijava. Ranije deo broja: "1" je nalazio i 10, 11, 21...
    assert [u["id"] for u in rows] == [target.id]
    assert admin_api_client.get(LIST_URL, {"q": "1x"}).json()["results"] == []


@pytest.mark.parametrize(
    "status, expected",
    [
        pytest.param("active", ["aktivan"], id="aktivni"),
        pytest.param("blocked", ["blokiran"], id="blokirani"),
    ],
)
def test_users_list_by_status(admin_api_client, status, expected):
    UserFactory(username="aktivan")
    UserFactory(username="blokiran", is_active=False)

    rows = admin_api_client.get(LIST_URL, {"status": status}).json()["results"]

    assert _usernames(rows) == expected


def test_users_list_row_shape(admin_api_client, regular_user):
    row = admin_api_client.get(LIST_URL).json()["results"][0]

    #* Isti oblik kao detalj korisnika: is_active true/false, datum sa pomakom lokalne zone
    assert_json(row, {
        "id": regular_user.id,
        "username": "regular",
        "email": "regular@example.com",
        "role": "REGULAR",
        "date_joined": timezone.localtime(regular_user.date_joined).isoformat(),
        "is_active": True,
        "emailVerified": True,
        "pendingEmail": "",
    })
    assert row == admin_api_client.get(f"/api/users/{regular_user.id}/").json()
    assert set(row) == USER_FIELDS


def test_users_list_does_not_expose_password_hash(admin_api_client, regular_user):
    row = admin_api_client.get(LIST_URL).json()["results"][0]

    assert "password" not in row


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"status": "inactive"}, "status", id="nepoznat-status"),
        #* Sortiranje po statusu, imenu i prezimenu ne postoji (lista ga nije podržavala)
        pytest.param({"sort": "is_active"}, "sort", id="sort-status"),
        pytest.param({"sort": "first_name"}, "sort", id="sort-ime"),
        pytest.param({"q": "x" * 101}, "q", id="predugacka-pretraga"),
    ],
)
def test_users_list_with_invalid_params_returns_400(admin_api_client, params, field):
    response = admin_api_client.get(LIST_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == [field]


def test_users_list_for_regular_returns_403(regular_client):
    assert regular_client.get(LIST_URL).status_code == 403


def test_users_list_for_anonymous_returns_401(api_client):
    assert api_client.get(LIST_URL).status_code == 401


# ----------------------------------------------------------
#  GET /api/users/<id>/
# ----------------------------------------------------------

def test_user_retrieve_own_profile(regular_client, regular_user):
    response = regular_client.get(f"/api/users/{regular_user.id}/")

    assert response.status_code == 200
    body = response.json()
    assert set(body) == USER_FIELDS
    assert body["id"] == regular_user.id
    assert body["username"] == "regular"
    assert body["role"] == "REGULAR"


def test_user_retrieve_other_user_as_regular_returns_404(regular_client, other_regular_user):
    assert regular_client.get(f"/api/users/{other_regular_user.id}/").status_code == 404


def test_user_retrieve_as_anonymous_returns_401(api_client, regular_user):
    assert api_client.get(f"/api/users/{regular_user.id}/").status_code == 401


def test_user_retrieve_any_user_as_admin(admin_api_client, regular_user):
    response = admin_api_client.get(f"/api/users/{regular_user.id}/")

    assert response.status_code == 200
    assert response.json()["username"] == "regular"


def test_user_retrieve_unknown_user_as_admin_returns_404(admin_api_client):
    assert admin_api_client.get("/api/users/999999/").status_code == 404


# ----------------------------------------------------------
#  PUT /api/users/<id>/
# ----------------------------------------------------------

def test_user_update_own_username_and_email(regular_client, regular_user, mailoutbox):
    #* Isti oblik kao Profile.tsx
    payload = {"username": "regular_novo", "email": "novo@example.com", "is_active": False}

    response = regular_client.put(f"/api/users/{regular_user.id}/", payload, format="json")

    assert response.status_code == 200
    assert response.json()["username"] == "regular_novo"
    #* Ranije se email menjao odmah; sada nova adresa čeka potvrdu linkom poslatim na nju
    assert response.json()["email"] == "regular@example.com"
    assert response.json()["pendingEmail"] == "novo@example.com"
    assert [message.to for message in mailoutbox] == [["novo@example.com"]]
    regular_user.refresh_from_db()
    assert regular_user.username == "regular_novo"
    assert (regular_user.email, regular_user.pendingEmail) == ("regular@example.com", "novo@example.com")
    #* REGULAR ne može sam sebe da (de)aktivira: is_active se ignoriše
    assert regular_user.is_active is True


@pytest.mark.parametrize("username", ["other_regular", "OTHER_REGULAR"])
def test_user_update_to_taken_username_returns_400(regular_client, regular_user, other_regular_user, username):
    #* Ranije 409 bez tela
    response = regular_client.put(
        f"/api/users/{regular_user.id}/", {"username": username, "email": "x@example.com"}, format="json"
    )

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"username": ["Korisničko ime je zauzeto."]}
    regular_user.refresh_from_db()
    assert regular_user.username == "regular"


def test_user_update_keeps_own_username_in_other_case(regular_client, regular_user):
    response = regular_client.put(
        f"/api/users/{regular_user.id}/", {"username": "Regular", "email": "regular@example.com"}, format="json"
    )

    assert response.status_code == 200


def test_user_update_without_email_returns_400(regular_client, regular_user):
    response = regular_client.put(f"/api/users/{regular_user.id}/", {"username": "regular"}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"email": ["Polje je obavezno."]}


@pytest.mark.parametrize("email", ["nije-email", "OTHER_REGULAR@example.com"], ids=["nevalidan", "zauzet"])
def test_user_update_with_invalid_or_taken_email_returns_400(regular_client, regular_user, other_regular_user, email):
    response = regular_client.put(f"/api/users/{regular_user.id}/", {"username": "regular", "email": email}, format="json")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["email"]
    regular_user.refresh_from_db()
    assert regular_user.email == "regular@example.com"


def test_user_update_keeps_own_email(regular_client, regular_user, mailoutbox):
    response = regular_client.put(
        f"/api/users/{regular_user.id}/", {"username": "regular", "email": "Regular@example.com"}, format="json"
    )

    assert response.status_code == 200
    #* Ista adresa sa drugačijim velikim i malim slovima se menja odmah, bez potvrde
    assert (response.json()["email"], response.json()["pendingEmail"]) == ("Regular@example.com", "")
    assert mailoutbox == []


def test_user_update_ignores_read_only_fields(regular_client, regular_user):
    payload = {"username": "regular", "email": "regular@example.com", "role": "ADMIN", "date_joined": "2000-01-01"}

    response = regular_client.put(f"/api/users/{regular_user.id}/", payload, format="json")

    assert response.status_code == 200
    regular_user.refresh_from_db()
    assert regular_user.role == "REGULAR"
    assert regular_user.date_joined.year != 2000


def test_user_update_other_user_as_regular_returns_404(regular_client, other_regular_user):
    response = regular_client.put(
        f"/api/users/{other_regular_user.id}/", {"username": "preuzet", "email": "x@example.com"}, format="json"
    )

    assert response.status_code == 404
    other_regular_user.refresh_from_db()
    assert other_regular_user.username == "other_regular"


def test_admin_can_block_and_unblock_user(admin_api_client, regular_user):
    #* Isti oblik kao toggleUserBlock u Users.tsx
    payload = {"username": "regular", "first_name": "", "last_name": "", "email": "regular@example.com"}

    blocked = admin_api_client.put(f"/api/users/{regular_user.id}/", {**payload, "is_active": False}, format="json")
    assert blocked.status_code == 200
    assert blocked.json()["is_active"] is False
    regular_user.refresh_from_db()
    assert regular_user.is_active is False

    unblocked = admin_api_client.put(f"/api/users/{regular_user.id}/", {**payload, "is_active": True}, format="json")
    assert unblocked.json()["is_active"] is True


def test_blocked_user_access_token_stops_working(admin_api_client, auth_client, regular_user):
    client = auth_client(regular_user)
    payload = {"username": "regular", "email": "regular@example.com", "is_active": False}

    admin_api_client.put(f"/api/users/{regular_user.id}/", payload, format="json")

    assert client.get(f"/api/users/{regular_user.id}/").status_code == 401


def test_admin_cannot_deactivate_own_account(admin_api_client, admin_user):
    payload = {"username": "admin", "email": "admin@example.com", "is_active": False}

    response = admin_api_client.put(f"/api/users/{admin_user.id}/", payload, format="json")

    assert response.status_code == 200
    admin_user.refresh_from_db()
    assert admin_user.is_active is True


# ----------------------------------------------------------
#  PUT /api/users/<id>/password/
# ----------------------------------------------------------

NEW_PASSWORD = "Nova-lozinka-456"


def _password_payload(**overrides):
    #* Isti oblik kao Profile.tsx (passRepeat BE ignoriše)
    payload = {"currentPassword": DEFAULT_PASSWORD, "password": NEW_PASSWORD, "passRepeat": NEW_PASSWORD}
    payload.update(overrides)
    return payload


def test_update_own_password(regular_client, regular_user, api_client):
    response = regular_client.put(f"/api/users/{regular_user.id}/password/", _password_payload(), format="json")

    assert response.status_code == 200
    #* Tekuća sesija dobija nov par tokena (stari refresh tokeni su poništeni)
    assert set(response.json()) == {"access", "refresh"}
    claims = jwt.decode(response.json()["access"], settings.SECRET_KEY, algorithms=["HS256"])
    assert claims["user_id"] == str(regular_user.id)
    regular_user.refresh_from_db()
    assert regular_user.check_password(NEW_PASSWORD)
    assert api_client.post(
        "/api/token/", {"username": "regular", "password": NEW_PASSWORD}, format="json"
    ).status_code == 200


def test_update_password_blacklists_existing_refresh_tokens(regular_client, regular_user, api_client):
    old = api_client.post("/api/token/", {"username": "regular", "password": DEFAULT_PASSWORD}, format="json").json()

    new = regular_client.put(
        f"/api/users/{regular_user.id}/password/", _password_payload(), format="json"
    ).json()

    assert api_client.post("/api/token/refresh/", {"refresh": old["refresh"]}, format="json").status_code == 401
    assert api_client.post("/api/token/refresh/", {"refresh": new["refresh"]}, format="json").status_code == 200


def test_update_password_without_password_returns_400(regular_client, regular_user):
    response = regular_client.put(f"/api/users/{regular_user.id}/password/", {}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"currentPassword": ["Polje je obavezno."], "password": ["Polje je obavezno."]}


def test_update_password_of_other_user_as_regular_returns_404(regular_client, other_regular_user):
    response = regular_client.put(
        f"/api/users/{other_regular_user.id}/password/", _password_payload(), format="json"
    )

    assert response.status_code == 404
    other_regular_user.refresh_from_db()
    assert other_regular_user.check_password(DEFAULT_PASSWORD)


def test_admin_cannot_change_password_of_other_user(admin_api_client, regular_user):
    #* Lozinku menja samo vlasnik naloga (uz trenutnu lozinku)
    response = admin_api_client.put(f"/api/users/{regular_user.id}/password/", _password_payload(), format="json")

    assert response.status_code == 404
    regular_user.refresh_from_db()
    assert regular_user.check_password(DEFAULT_PASSWORD)


@pytest.mark.parametrize("current", [None, "pogresna-lozinka"], ids=["bez-trenutne", "pogresna-trenutna"])
def test_update_own_password_requires_current_password(regular_client, regular_user, current):
    payload = _password_payload(currentPassword=current)
    if current is None:
        del payload["currentPassword"]

    response = regular_client.put(f"/api/users/{regular_user.id}/password/", payload, format="json")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["currentPassword"]
    regular_user.refresh_from_db()
    assert regular_user.check_password(DEFAULT_PASSWORD)


def test_update_own_password_rejects_weak_password(regular_client, regular_user):
    response = regular_client.put(
        f"/api/users/{regular_user.id}/password/", _password_payload(password="12345678"), format="json"
    )

    assert response.status_code == 400
    assert response.json()["fieldErrors"]["password"] == [
        "Ova lozinka je među najčešće korišćenim lozinkama.",
        "Ova lozinka sadrži samo cifre.",
    ]
    regular_user.refresh_from_db()
    assert regular_user.check_password(DEFAULT_PASSWORD)


def test_update_password_is_throttled(regular_client, regular_user, monkeypatch):
    from rest_framework.throttling import ScopedRateThrottle

    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "password", "2/min")
    url = f"/api/users/{regular_user.id}/password/"
    payload = _password_payload(currentPassword="pogresna-lozinka")

    statuses = [regular_client.put(url, payload, format="json").status_code for _ in range(3)]

    assert statuses == [400, 400, 429]
