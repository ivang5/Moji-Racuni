"""
Django settings for moji_racuni_be project.

For more information on this file, see
https://docs.djangoproject.com/en/stable/topics/settings/

For the full list of settings and their values, see
https://docs.djangoproject.com/en/stable/ref/settings/
"""

from pathlib import Path
from datetime import timedelta
import os

from django.core.exceptions import ImproperlyConfigured


def _env_bool(name, default=False):
    value = os.getenv(name)
    #* Prazna vrednost (npr. "SMTP_USE_TLS=" u .env) znači podrazumevano, kao i kod brojeva
    if value is None or not value.strip():
        return default
    return value.strip().lower() in ["1", "true", "yes", "on"]


def _env_int(name, default):
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    try:
        return int(value)
    except ValueError as e:
        raise ImproperlyConfigured(f"{name} mora biti ceo broj, dobijeno: {value!r}") from e


def _env_list(name, default):
    value = os.getenv(name)
    if not value:
        return default
    return [item.strip() for item in value.split(",") if item.strip()]

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent


def _load_env_file(path):
    if not path.exists():
        return

    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue

        key, value = line.split('=', 1)
        key = key.strip()
        value = value.strip()

        if (
            (value.startswith('"') and value.endswith('"'))
            or (value.startswith("'") and value.endswith("'"))
        ):
            value = value[1:-1]

        os.environ.setdefault(key, value)


_load_env_file(BASE_DIR / '.env')


# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/stable/howto/deployment/checklist/

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = _env_bool('DJANGO_DEBUG', False)

# SECURITY WARNING: keep the secret key used in production secret!
# Podrazumevani ključ postoji samo za lokalni razvoj (DEBUG); van njega aplikacija ne sme da se
# pokrene bez sopstvenog ključa, jer se njime potpisuju JWT tokeni.
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', '')
if not DEBUG and (not SECRET_KEY or SECRET_KEY.startswith('django-insecure-')):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY mora biti postavljen na dugačku nasumičnu vrednost kada DJANGO_DEBUG nije "
        "uključen (npr. python -c \"from django.core.management.utils import get_random_secret_key; "
        "print(get_random_secret_key())\")."
    )
if not SECRET_KEY:
    SECRET_KEY = 'django-insecure-dev-only-change-me'

ALLOWED_HOSTS = _env_list('DJANGO_ALLOWED_HOSTS', ['localhost', '127.0.0.1', '0.0.0.0', 'testserver'])

# Django admin: aplikacija ga ne koristi (ADMIN uloga radi kroz API), a njegova prijava nema ograničenje
# broja pokušaja. Lokalno (DEBUG) je na /admin/; van DEBUG-a postoji samo kada je DJANGO_ADMIN_URL
# postavljen na putanju (npr. "uprava-x7k2/"), npr. privremeno za hitnu izmenu podataka.
ADMIN_URL = (os.getenv('DJANGO_ADMIN_URL') or '').strip().strip('/')
if ADMIN_URL:
    ADMIN_URL += '/'
elif DEBUG:
    ADMIN_URL = 'admin/'


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    'account.apps.AccountConfig',
    'company.apps.CompanyConfig',
    'receipt.apps.ReceiptConfig',
    'rest_framework',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'drf_spectacular',
]

REST_FRAMEWORK = {
    # Greške: {"code", "detail", "fieldErrors"} (moji_racuni_be/exceptions.py)
    'EXCEPTION_HANDLER': 'moji_racuni_be.exceptions.exception_handler',
    # Liste: {"results", "page", "pageCount", "count"}, 12 po strani
    'DEFAULT_PAGINATION_CLASS': 'moji_racuni_be.pagination.PagePagination',
    'DEFAULT_SCHEMA_CLASS': 'moji_racuni_be.schema.AutoSchema',
    # DECIMAL (iznosi, količine) je u JSON-u broj, kao i u statistici
    'COERCE_DECIMAL_TO_STRING': False,
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    # Svaki endpoint traži prijavu; javni (prijava, refresh, registracija) to navode eksplicitno.
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    # Van DEBUG-a samo JSON, bez DRF-ove HTML stranice za pregled API-ja (browsable API)
    **({} if DEBUG else {'DEFAULT_RENDERER_CLASSES': ('rest_framework.renderers.JSONRenderer',)}),
    # Ograničava samo view-ove sa atributom throttle_scope (prijava, refresh, registracija, lozinka,
    # potvrda email-a i ponovno slanje linka, zaboravljena lozinka, brisanje naloga, uvoz računa, koji
    # šalje zahtev PURS-u) i izmenu email-a na Profilu (EmailChangeThrottle).
    # Brojači su u podrazumevanom (lokalnom, po procesu) kešu; uz više procesa (GUNICORN_WORKERS > 1)
    # treba deljeni keš.
    'DEFAULT_THROTTLE_CLASSES': (
        'rest_framework.throttling.ScopedRateThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'login': os.getenv('THROTTLE_LOGIN_RATE', '10/min'),
        'token_refresh': os.getenv('THROTTLE_TOKEN_REFRESH_RATE', '30/min'),
        'register': os.getenv('THROTTLE_REGISTER_RATE', '10/hour'),
        'password': os.getenv('THROTTLE_PASSWORD_RATE', '10/hour'),
        'email_verify': os.getenv('THROTTLE_EMAIL_VERIFY_RATE', '30/min'),
        'email_resend': os.getenv('THROTTLE_EMAIL_RESEND_RATE', '10/hour'),
        'email_change': os.getenv('THROTTLE_EMAIL_CHANGE_RATE', '10/hour'),
        # Zahtev za link za novu lozinku (šalje email) i provera linka i nove lozinke
        'password_reset': os.getenv('THROTTLE_PASSWORD_RESET_RATE', '10/hour'),
        'password_reset_confirm': os.getenv('THROTTLE_PASSWORD_RESET_CONFIRM_RATE', '30/min'),
        # Brisanje sopstvenog naloga uz lozinku (po korisniku)
        'account_delete': os.getenv('THROTTLE_ACCOUNT_DELETE_RATE', '10/hour'),
        'receipt_import': os.getenv('THROTTLE_RECEIPT_IMPORT_RATE', '20/min'),
    },
    # Klijent bez prijave (prijava, refresh, registracija) se prepoznaje po IP adresi. 0 = adresa TCP
    # konekcije (REMOTE_ADDR); X-Forwarded-For se tada ne čita, jer ga klijent može sam napisati i tako
    # zaobići ograničenje. Iza reverse proxy-ja: broj proxy-ja koji dopisuju adresu u X-Forwarded-For
    # (adresa klijenta je N-ta zdesna; ono što je klijent sam poslao ostaje levo od nje).
    'NUM_PROXIES': _env_int('THROTTLE_NUM_PROXIES', 0),
}

# OpenAPI šema: /api/schema/ (van DEBUG-a samo za prijavljene), Swagger UI samo u DEBUG-u
SPECTACULAR_SETTINGS = {
    'TITLE': 'Moji Računi API',
    'DESCRIPTION': 'API aplikacije Moji Računi. Greške imaju oblik {code, detail, fieldErrors}.',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'SERVE_PERMISSIONS': [
        'rest_framework.permissions.AllowAny' if DEBUG else 'rest_framework.permissions.IsAuthenticated'
    ],
    # Posebne komponente za zahtev i odgovor (npr. read-only polja nisu deo zahteva)
    'COMPONENT_SPLIT_REQUEST': True,
    # Ime enum-a koje bi se inače izvelo iz imena polja ("ResultEnum")
    'ENUM_NAME_OVERRIDES': {
        'EmailVerificationResultEnum': 'account.email_verification.VerificationResult',
    },
}

# Logoi preduzeća. U produkciji ih servira reverse proxy iz istog direktorijuma (volume), ne Django.
MEDIA_URL = '/media/'
MEDIA_ROOT = Path(os.getenv('DJANGO_MEDIA_ROOT') or BASE_DIR / 'media')

# Ograničenja zahteva: telo bez fajlova (JSON, polja forme) najviše 1 MB, najviše 5 fajlova po zahtevu.
# Veličina slike preduzeća se proverava posebno (COMPANY_IMAGE_MAX_SIZE).
DATA_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024
DATA_UPLOAD_MAX_NUMBER_FILES = 5
COMPANY_IMAGE_MAX_SIZE = 2 * 1024 * 1024

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=_env_int('JWT_ACCESS_TOKEN_MINUTES', 30)),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=_env_int('JWT_REFRESH_TOKEN_DAYS', 14)),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    # Prijava upisuje last_login; od njega zavisi i link za novu lozinku, pa posle prijave više ne važi
    'UPDATE_LAST_LOGIN': True,

    'ALGORITHM': 'HS256',
    'VERIFYING_KEY': None,
    'AUDIENCE': None,
    'ISSUER': None,
    'JWK_URL': None,
    'LEEWAY': 0,

    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_HEADER_NAME': 'HTTP_AUTHORIZATION',
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
    # Tokene (prijava i refresh) dobija samo aktivan nalog sa potvrđenom email adresom
    'USER_AUTHENTICATION_RULE': 'account.authentication.user_authentication_rule',

    'AUTH_TOKEN_CLASSES': ('rest_framework_simplejwt.tokens.AccessToken',),
    'TOKEN_TYPE_CLAIM': 'token_type',
    'TOKEN_USER_CLASS': 'rest_framework_simplejwt.models.TokenUser',

    'JTI_CLAIM': 'jti',
}

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    # Statika (/static/, samo Django admin) iz STATIC_ROOT, sa kompresijom i dugim keširanjem
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'moji_racuni_be.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'moji_racuni_be.wsgi.application'


# Database
# https://docs.djangoproject.com/en/stable/ref/settings/#databases

# Charset i collation baze (postojeću bazu na njih prebacuje migracija
# receipt 0011_convert_database_to_utf8mb4). Poređenja ne razlikuju velika i mala slova ni akcente.
_DB_CHARSET = 'utf8mb4'
_DB_COLLATION = 'utf8mb4_unicode_ci'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': os.getenv('DB_NAME', 'moji_racuni'),
        'USER': os.getenv('DB_USER', 'root'),
        'PASSWORD': os.getenv('DB_PASSWORD', 'root'),
        'HOST': os.getenv('DB_HOST', 'localhost'),
        'PORT': os.getenv('DB_PORT', '3306'),
        'OPTIONS': {
            # Konekcija koristi isti collation kao kolone; inače bi MariaDB za literale i CAST(... AS CHAR)
            # uzeo podrazumevani collation servera za utf8mb4 (može da se razlikuje od collation-a kolona).
            'charset': _DB_CHARSET,
            'collation': _DB_COLLATION,
            # sql_mode ne zavisi od konfiguracije servera: podrazumevani mod MariaDB-a, uključujući
            # strict mod (greška umesto tihog odsecanja ili gubitka podataka pri upisu).
            'init_command': "SET sql_mode='STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'",
        },
        # Test baza (test_<NAME>) se pravi sa istim charset-om/collation-om kao glavna baza.
        'TEST': {
            'CHARSET': _DB_CHARSET,
            'COLLATION': _DB_COLLATION,
        },
    }
}


# Password validation
# https://docs.djangoproject.com/en/stable/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/stable/topics/i18n/

LANGUAGE_CODE = 'en-us'

# Vremena se u bazi čuvaju u UTC-u; statistika (sat, dan, datum) i periodi se računaju po lokalnom vremenu.
# Na MariaDB/MySQL-u to traži učitane tabele vremenskih zona (mariadb-tzinfo-to-sql, vidi README.md).
TIME_ZONE = 'Europe/Belgrade'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/stable/howto/static-files/

STATIC_URL = 'static/'
# collectstatic kopira statiku ovde (u produkciji pri pravljenju slike), a WhiteNoise je odatle servira.
# Aplikaciji (API) statika nije potrebna; koristi je samo Django admin.
STATIC_ROOT = Path(os.getenv('DJANGO_STATIC_ROOT') or BASE_DIR / 'staticfiles')

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    # Imena fajlova sa hash-om sadržaja (browser ih kešira trajno) i unapred kompresovane kopije.
    # Van DEBUG-a {% static %} traži manifest, pa admin radi tek posle collectstatic.
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}

# Default primary key field type
# https://docs.djangoproject.com/en/stable/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

AUTH_USER_MODEL = "account.User"

# HTTPS podešavanja (check --deploy). Podrazumevano su isključena, jer se aplikacija koristi i preko
# http://<ip> u lokalnoj mreži: SSL redirect bi takav pristup prekinuo, a "secure" kolačići (sesija i
# CSRF koriste samo Django admin; API radi sa JWT u zaglavlju) se preko http-a ne bi slali.
# Uključiti tek kada aplikacija radi iza HTTPS-a.
_https_enabled = _env_bool('DJANGO_HTTPS', False)
SECURE_SSL_REDIRECT = _https_enabled
# Provera rada se poziva i iznutra (Docker healthcheck direktno na aplikacioni server, preko http-a)
SECURE_REDIRECT_EXEMPT = [r'^api/health/$']
SESSION_COOKIE_SECURE = _https_enabled
CSRF_COOKIE_SECURE = _https_enabled
# HSTS se u browser-u pamti i posle isključivanja, pa se uključuje posebno i tek kada HTTPS sigurno radi.
SECURE_HSTS_SECONDS = _env_int('DJANGO_SECURE_HSTS_SECONDS', 0)
SECURE_HSTS_INCLUDE_SUBDOMAINS = _env_bool('DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS', False)
# Samo iza reverse proxy-ja koji uvek postavlja X-Forwarded-Proto (inače klijent može da ga lažira).
if _env_bool('DJANGO_SECURE_PROXY_SSL_HEADER', False):
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
# Origin-i (npr. https://moj-domen.rs) sa kojih se šalju forme Django admina, kada se adresa koju vidi
# browser ne poklapa sa Host zaglavljem koje stiže do Django-a. API (JWT u zaglavlju) CSRF ne koristi.
CSRF_TRUSTED_ORIGINS = _env_list('DJANGO_CSRF_TRUSTED_ORIGINS', [])


# Logovanje: upozorenja i greške (uključujući 5xx sa stack trace-om) idu na stdout (u Docker-u ih
# skuplja Docker), a ako je postavljen DJANGO_LOG_FILE, i u fajl (rotira se na 5 MB, čuvaju se 3 stara
# fajla). U DEBUG-u Django beleži i INFO (kao podrazumevano), a biblioteke samo upozorenja. Logger
# "django.server" (zahtevi koje ispisuje runserver) se navodi eksplicitno, jer bi ga podešavanje
# "django" logger-a inače prebacilo na isti nivo i handler.
_LOG_LEVEL = os.getenv('DJANGO_LOG_LEVEL') or 'WARNING'
_DJANGO_LOG_LEVEL = os.getenv('DJANGO_LOG_LEVEL') or ('INFO' if DEBUG else 'WARNING')
_LOG_HANDLERS = ['console']
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'standard': {
            'format': '{asctime} {levelname} {name}: {message}',
            'style': '{',
        },
        'django.server': {
            '()': 'django.utils.log.ServerFormatter',
            'format': '[{server_time}] {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'stream': 'ext://sys.stdout',
            'formatter': 'standard',
        },
        'django.server': {
            'class': 'logging.StreamHandler',
            'formatter': 'django.server',
        },
    },
    'root': {
        'handlers': _LOG_HANDLERS,
        'level': _LOG_LEVEL,
    },
    'loggers': {
        'django': {
            'handlers': _LOG_HANDLERS,
            'level': _DJANGO_LOG_LEVEL,
            'propagate': False,
        },
        'django.server': {
            'handlers': ['django.server'],
            'level': 'INFO',
            'propagate': False,
        },
    },
}
if os.getenv('DJANGO_LOG_FILE'):
    LOGGING['handlers']['file'] = {
        'class': 'logging.handlers.RotatingFileHandler',
        'filename': os.getenv('DJANGO_LOG_FILE'),
        'maxBytes': 5 * 1024 * 1024,
        'backupCount': 3,
        'encoding': 'utf-8',
        'formatter': 'standard',
    }
    _LOG_HANDLERS.append('file')


# Domeni sa kojih se preuzimaju računi (link sa QR koda fiskalnog računa).
PURS_ALLOWED_HOSTS = _env_list('PURS_ALLOWED_HOSTS', ['suf.purs.gov.rs'])


# Email (potvrda adrese, nova lozinka). Sa SMTP_HOST se šalje preko SMTP servera (u produkciji transakcioni servis,
# port 587 + STARTTLS; Hetzner blokira odlazne portove 25 i 465), a bez njega se poruke ispisuju na
# stdout (console backend sa čitljivim tekstom i linkom; lokalni razvoj). Slanje je sinhrono, pa
# timeout ograničava koliko dugo zahtev (npr. registracija) čeka SMTP server.
_SMTP_HOST = (os.getenv('SMTP_HOST') or '').strip()
EMAIL_CONSOLE_BACKEND = 'moji_racuni_be.email_backends.ConsoleEmailBackend'
if _SMTP_HOST:
    MAILERS = {
        'default': {
            'BACKEND': 'django.core.mail.backends.smtp.EmailBackend',
            'OPTIONS': {
                'host': _SMTP_HOST,
                'port': _env_int('SMTP_PORT', 587),
                'username': os.getenv('SMTP_USERNAME', ''),
                'password': os.getenv('SMTP_PASSWORD', ''),
                'use_tls': _env_bool('SMTP_USE_TLS', True),
                'timeout': _env_int('SMTP_TIMEOUT', 10),
            },
        },
    }
else:
    MAILERS = {'default': {'BACKEND': EMAIL_CONSOLE_BACKEND}}

# Pošiljalac (adresa mora pripadati domenu podešenom kod dobavljača: SPF/DKIM/DMARC)
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL') or 'Moji Računi <noreply@localhost>'

# Adresa FE-a za linkove u email-ovima. Ne izvodi se iz zahteva (Host, Origin), jer bi klijent tako
# mogao da podmetne link ka tuđem sajtu.
FRONTEND_URL = (os.getenv('FRONTEND_URL') or 'http://localhost:3000').strip().rstrip('/')

# Koliko dugo važi link za potvrdu email adrese (sati)
EMAIL_VERIFICATION_MAX_AGE = timedelta(hours=_env_int('EMAIL_VERIFICATION_HOURS', 48))

# Koliko dugo važi link za novu lozinku (Django ga čita u sekundama). Link prestaje da važi i ranije:
# posle promene lozinke, nove prijave ili izmene email adrese naloga.
PASSWORD_RESET_TIMEOUT = _env_int('PASSWORD_RESET_MINUTES', 60) * 60


# CORS treba samo kada FE i API nisu na istoj adresi (lokalni razvoj: FE na :3000, API na :8000). U
# produkciji je API iza istog domena (/api/ preko reverse proxy-ja), pa van DEBUG-a podrazumevano nijedan
# drugi origin nema pristup.
CORS_ALLOW_ALL_ORIGINS = _env_bool('CORS_ALLOW_ALL_ORIGINS', False)

CORS_ALLOWED_ORIGINS = _env_list(
    'CORS_ALLOWED_ORIGINS',
    [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ] if DEBUG else [],
)
