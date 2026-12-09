"""
Bezbednosna podešavanja iz env-a (moji_racuni_be/settings.py).

Settings se izvršava pri importu, pa se svaka kombinacija env varijabli proverava u zasebnom
procesu. Env varijable imaju prednost nad .env fajlom; prazna vrednost znači "podrazumevano".
"""
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

BE_DIR = Path(__file__).resolve().parents[2]
STRONG_KEY = "test-" + "x7Kp2mQ9vR4sT1wZ" * 4

PRINT_SETTINGS = """
import json
from moji_racuni_be import settings as s
print(json.dumps({
    "debug": s.DEBUG,
    "access_minutes": s.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds() / 60,
    "refresh_days": s.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].days,
    "ssl_redirect": s.SECURE_SSL_REDIRECT,
    "session_cookie_secure": s.SESSION_COOKIE_SECURE,
    "csrf_cookie_secure": s.CSRF_COOKIE_SECURE,
    "hsts_seconds": s.SECURE_HSTS_SECONDS,
    "proxy_ssl_header": getattr(s, "SECURE_PROXY_SSL_HEADER", None),
    "permissions": s.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"],
    "renderers": s.REST_FRAMEWORK.get("DEFAULT_RENDERER_CLASSES"),
    "num_proxies": s.REST_FRAMEWORK["NUM_PROXIES"],
    "admin_url": s.ADMIN_URL,
    "cors_allow_all": s.CORS_ALLOW_ALL_ORIGINS,
    "cors_allowed_origins": s.CORS_ALLOWED_ORIGINS,
    "csrf_trusted_origins": s.CSRF_TRUSTED_ORIGINS,
    "static_root": str(s.STATIC_ROOT),
    "media_root": str(s.MEDIA_ROOT),
    "mailers": s.MAILERS,
    "from_email": s.DEFAULT_FROM_EMAIL,
    "frontend_url": s.FRONTEND_URL,
    "verification_hours": s.EMAIL_VERIFICATION_MAX_AGE.total_seconds() / 3600,
    "password_reset_timeout": s.PASSWORD_RESET_TIMEOUT,
}))
"""

#* Rute se prave pri importu urls.py, pa se i one proveravaju u zasebnom procesu
PRINT_ROUTES = """
import json
import django
django.setup()
from django.urls import Resolver404, resolve

def resolves(path):
    try:
        resolve(path)
    except Resolver404:
        return False
    return True

print(json.dumps({path: resolves(path) for path in ["/admin/", "/uprava-x7k2/", "/api/health/"]}))
"""

#* Varijable koje test postavlja; one iz .env fajla (ako postoje) ovim se poništavaju
CONTROLLED_VARS = [
    "DJANGO_DEBUG", "DJANGO_SECRET_KEY", "JWT_ACCESS_TOKEN_MINUTES", "JWT_REFRESH_TOKEN_DAYS",
    "DJANGO_HTTPS", "DJANGO_SECURE_HSTS_SECONDS", "DJANGO_SECURE_PROXY_SSL_HEADER", "DJANGO_ADMIN_URL",
    "CORS_ALLOW_ALL_ORIGINS", "CORS_ALLOWED_ORIGINS", "DJANGO_CSRF_TRUSTED_ORIGINS", "THROTTLE_NUM_PROXIES",
    "DJANGO_STATIC_ROOT", "DJANGO_MEDIA_ROOT", "SMTP_HOST", "SMTP_PORT", "SMTP_USERNAME", "SMTP_PASSWORD",
    "SMTP_USE_TLS", "SMTP_TIMEOUT", "DEFAULT_FROM_EMAIL", "FRONTEND_URL", "EMAIL_VERIFICATION_HOURS",
    "PASSWORD_RESET_MINUTES",
]


def _load_settings(script=PRINT_SETTINGS, **env_overrides):
    env = {
        **os.environ,
        **{name: "" for name in CONTROLLED_VARS},
        "DJANGO_SETTINGS_MODULE": "moji_racuni_be.settings",
        **env_overrides,
    }
    return subprocess.run(
        [sys.executable, "-c", script], cwd=BE_DIR, env=env, capture_output=True, text=True, timeout=60
    )


def _settings(script=PRINT_SETTINGS, **env_overrides):
    result = _load_settings(script, **env_overrides)
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


@pytest.mark.parametrize("secret_key", ["", "django-insecure-dev-only-change-me"], ids=["bez-kljuca", "insecure-kljuc"])
def test_production_refuses_to_start_without_secret_key(secret_key):
    result = _load_settings(DJANGO_DEBUG="False", DJANGO_SECRET_KEY=secret_key)

    assert result.returncode != 0
    assert "ImproperlyConfigured" in result.stderr
    assert "DJANGO_SECRET_KEY" in result.stderr


def test_production_starts_with_strong_secret_key():
    assert _settings(DJANGO_DEBUG="False", DJANGO_SECRET_KEY=STRONG_KEY)["debug"] is False


def test_debug_starts_without_secret_key():
    assert _settings(DJANGO_DEBUG="True")["debug"] is True


def test_defaults_are_safe_for_lan_http():
    s = _settings(DJANGO_DEBUG="False", DJANGO_SECRET_KEY=STRONG_KEY)

    assert (s["access_minutes"], s["refresh_days"]) == (30, 14)
    #* HTTPS podešavanja su podrazumevano isključena (pristup preko http://<ip> u lokalnoj mreži)
    assert (s["ssl_redirect"], s["session_cookie_secure"], s["csrf_cookie_secure"]) == (False, False, False)
    assert (s["hsts_seconds"], s["proxy_ssl_header"]) == (0, None)
    assert s["permissions"] == ["rest_framework.permissions.IsAuthenticated"]


def test_production_defaults():
    s = _settings(DJANGO_DEBUG="False", DJANGO_SECRET_KEY=STRONG_KEY)

    #* Admin je isključen, API vraća samo JSON, a FE i API su na istom origin-u (bez CORS-a)
    assert s["admin_url"] == ""
    assert s["renderers"] == ["rest_framework.renderers.JSONRenderer"]
    assert (s["cors_allow_all"], s["cors_allowed_origins"], s["csrf_trusted_origins"]) == (False, [], [])
    #* Throttling prepoznaje klijenta po adresi TCP konekcije, ne po X-Forwarded-For koji klijent sam piše
    assert s["num_proxies"] == 0
    assert (s["static_root"], s["media_root"]) == (str(BE_DIR / "staticfiles"), str(BE_DIR / "media"))


def test_debug_defaults_for_local_development():
    s = _settings(DJANGO_DEBUG="True")

    assert s["admin_url"] == "admin/"
    #* Podrazumevani renderer-i DRF-a (JSON i browsable API)
    assert s["renderers"] is None
    #* FE dev server (:3000) zove API na drugom portu
    assert s["cors_allowed_origins"] == ["http://localhost:3000", "http://127.0.0.1:3000"]


def test_production_settings_from_env():
    s = _settings(
        DJANGO_DEBUG="False",
        DJANGO_SECRET_KEY=STRONG_KEY,
        DJANGO_ADMIN_URL="/uprava-x7k2",
        DJANGO_CSRF_TRUSTED_ORIGINS="https://moji-racuni.example, https://www.moji-racuni.example",
        THROTTLE_NUM_PROXIES="2",
        DJANGO_STATIC_ROOT="/app/staticfiles",
        DJANGO_MEDIA_ROOT="/data/media",
    )

    assert s["admin_url"] == "uprava-x7k2/"
    assert s["csrf_trusted_origins"] == ["https://moji-racuni.example", "https://www.moji-racuni.example"]
    assert s["num_proxies"] == 2
    assert (s["static_root"], s["media_root"]) == ("/app/staticfiles", "/data/media")


@pytest.mark.parametrize(
    "env, expected",
    [
        ({"DJANGO_DEBUG": "False", "DJANGO_SECRET_KEY": STRONG_KEY}, {"/admin/": False, "/uprava-x7k2/": False}),
        (
            {"DJANGO_DEBUG": "False", "DJANGO_SECRET_KEY": STRONG_KEY, "DJANGO_ADMIN_URL": "uprava-x7k2/"},
            {"/admin/": False, "/uprava-x7k2/": True},
        ),
        ({"DJANGO_DEBUG": "True"}, {"/admin/": True, "/uprava-x7k2/": False}),
    ],
    ids=["produkcija", "produkcija-sa-adminom", "debug"],
)
def test_admin_routes(env, expected):
    routes = _settings(PRINT_ROUTES, **env)

    assert routes == {**expected, "/api/health/": True}


def test_https_and_jwt_settings_from_env():
    s = _settings(
        DJANGO_DEBUG="False",
        DJANGO_SECRET_KEY=STRONG_KEY,
        JWT_ACCESS_TOKEN_MINUTES="15",
        JWT_REFRESH_TOKEN_DAYS="7",
        DJANGO_HTTPS="True",
        DJANGO_SECURE_HSTS_SECONDS="3600",
        DJANGO_SECURE_PROXY_SSL_HEADER="True",
    )

    assert (s["access_minutes"], s["refresh_days"]) == (15, 7)
    assert (s["ssl_redirect"], s["session_cookie_secure"], s["csrf_cookie_secure"]) == (True, True, True)
    assert s["hsts_seconds"] == 3600
    assert s["proxy_ssl_header"] == ["HTTP_X_FORWARDED_PROTO", "https"]


def test_invalid_integer_env_value_is_reported():
    result = _load_settings(DJANGO_DEBUG="True", JWT_ACCESS_TOKEN_MINUTES="pola sata")

    assert result.returncode != 0
    assert "JWT_ACCESS_TOKEN_MINUTES" in result.stderr


def test_email_defaults_print_messages_to_console():
    s = _settings(DJANGO_DEBUG="True")

    #* Bez SMTP servera poruke (i link za potvrdu) se ispisuju u konzolu servera
    assert s["mailers"] == {"default": {"BACKEND": "moji_racuni_be.email_backends.ConsoleEmailBackend"}}
    assert s["from_email"] == "Moji Računi <noreply@localhost>"
    assert s["frontend_url"] == "http://localhost:3000"
    assert s["verification_hours"] == 48
    #* Link za novu lozinku važi sat vremena (Django ga čita u sekundama)
    assert s["password_reset_timeout"] == 3600


def test_email_smtp_settings_from_env():
    s = _settings(
        DJANGO_DEBUG="False",
        DJANGO_SECRET_KEY=STRONG_KEY,
        SMTP_HOST="smtp-relay.example.com",
        SMTP_USERNAME="korisnik",
        SMTP_PASSWORD="tajna",
        DEFAULT_FROM_EMAIL="Moji Računi <noreply@moji-racuni.example>",
        FRONTEND_URL="https://moji-racuni.example/",
        EMAIL_VERIFICATION_HOURS="24",
        PASSWORD_RESET_MINUTES="30",
    )

    #* Port 587 sa STARTTLS-om (Hetzner blokira 25 i 465) i kratak timeout, jer se šalje sinhrono
    assert s["mailers"] == {
        "default": {
            "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
            "OPTIONS": {
                "host": "smtp-relay.example.com",
                "port": 587,
                "username": "korisnik",
                "password": "tajna",
                "use_tls": True,
                "timeout": 10,
            },
        },
    }
    assert s["from_email"] == "Moji Računi <noreply@moji-racuni.example>"
    assert s["frontend_url"] == "https://moji-racuni.example"
    assert s["verification_hours"] == 24
    assert s["password_reset_timeout"] == 1800


def test_email_smtp_without_tls_for_local_mail_catcher():
    s = _settings(DJANGO_DEBUG="True", SMTP_HOST="localhost", SMTP_PORT="1025", SMTP_USE_TLS="False")

    options = s["mailers"]["default"]["OPTIONS"]
    assert (options["host"], options["port"], options["use_tls"]) == ("localhost", 1025, False)
