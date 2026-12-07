"""
Provera rada aplikacije (GET /api/health/): Docker healthcheck, provera posle deploy-a i spoljni nadzor.
"""
import pytest
from django.db import OperationalError
from rest_framework.throttling import ScopedRateThrottle

from moji_racuni_be import health

URL = "/api/health/"


@pytest.mark.django_db
def test_health_is_ok_without_login(api_client):
    response = api_client.get(URL)

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    #* Odgovor uvek odražava trenutno stanje
    assert "no-store" in response["Cache-Control"]


@pytest.mark.django_db
def test_health_ignores_invalid_token(api_client):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer nije-token")

    assert api_client.get(URL).status_code == 200


@pytest.mark.django_db
def test_health_reports_unavailable_database(api_client, monkeypatch, caplog):
    class UnavailableDatabase:
        def cursor(self):
            raise OperationalError(2002, "Can't connect to server on 'db' (115)")

    monkeypatch.setattr(health, "connection", UnavailableDatabase())

    response = api_client.get(URL)

    assert response.status_code == 503
    assert response.json() == {
        "code": "DATABASE_UNAVAILABLE",
        "detail": "Aplikacija trenutno ne radi, pokušajte ponovo kasnije.",
    }
    assert "no-store" in response["Cache-Control"]
    #* Detalji greške su samo u logu, ne u odgovoru
    assert "Can't connect" in caplog.text


@pytest.mark.django_db
def test_health_is_not_throttled(api_client, monkeypatch):
    for scope in ScopedRateThrottle.THROTTLE_RATES:
        monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, scope, "2/min")

    statuses = {api_client.get(URL).status_code for _ in range(10)}

    assert statuses == {200}


@pytest.mark.django_db
def test_health_is_not_redirected_to_https(api_client, settings):
    #* Docker healthcheck zove aplikacioni server direktno, preko http-a i bez X-Forwarded-Proto
    settings.SECURE_SSL_REDIRECT = True

    assert api_client.get(URL).status_code == 200
    other = api_client.get("/api/company-types/")
    assert other.status_code == 301
    assert other["Location"].startswith("https://")
