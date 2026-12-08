#!/bin/sh
# Pokretanje backend kontejnera. Pre aplikacionog servera (gunicorn):
#   1. sačeka bazu (najviše DB_WAIT_SECONDS sekundi, podrazumevano 60);
#   2. primeni migracije (isključuje se sa MIGRATE_ON_START=false).
# Ostale komande se izvršavaju direktno, bez čekanja i migracija, npr.
#   docker compose exec backend python manage.py createsuperuser
set -eu

is_true() {
    case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
        1 | true | yes | on) return 0 ;;
        *) return 1 ;;
    esac
}

if [ "${1:-}" = "gunicorn" ]; then
    python - <<'PY'
import os
import sys
import time

import django
from django.db import connection
from django.db.utils import OperationalError

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "moji_racuni_be.settings")
django.setup()

timeout = int(os.getenv("DB_WAIT_SECONDS") or 60)
deadline = time.monotonic() + timeout
while True:
    try:
        connection.ensure_connection()
        break
    except OperationalError as error:
        if time.monotonic() >= deadline:
            sys.exit(f"Baza nije dostupna ni posle {timeout} s: {error}")
        print("Čekam bazu...", flush=True)
        time.sleep(2)
PY

    if is_true "${MIGRATE_ON_START:-true}"; then
        python manage.py migrate --noinput
    fi
fi

exec "$@"
