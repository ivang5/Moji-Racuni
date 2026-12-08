"""
Provere podešavanja email-a: van DEBUG-a novi korisnici ne mogu da se prijave bez linka iz email-a, pa
poruke moraju zaista da odlaze, a link mora da vodi na adresu FE-a.
"""
from django.conf import settings
from django.core.checks import Warning, register

DEFAULT_FRONTEND_URL = "http://localhost:3000"


@register()
def check_email_settings(app_configs, **kwargs):
    if settings.DEBUG:
        return []
    warnings = []
    if settings.MAILERS["default"].get("BACKEND") == settings.EMAIL_CONSOLE_BACKEND:
        warnings.append(
            Warning(
                "Email se ne šalje, nego ispisuje na stdout (SMTP_HOST nije postavljen).",
                hint="Postavite SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD i DEFAULT_FROM_EMAIL.",
                id="account.W001",
            )
        )
    if settings.FRONTEND_URL == DEFAULT_FRONTEND_URL:
        warnings.append(
            Warning(
                f"Linkovi u email-ovima vode na {DEFAULT_FRONTEND_URL} (FRONTEND_URL nije postavljen).",
                hint="Postavite FRONTEND_URL na adresu aplikacije, npr. https://moj-domen.rs.",
                id="account.W002",
            )
        )
    return warnings
