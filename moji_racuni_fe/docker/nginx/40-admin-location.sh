#!/bin/sh
# Django admin je van DEBUG-a isključen i postoji samo na putanji iz DJANGO_ADMIN_URL. Kada je ona zadata,
# nginx tu putanju prosleđuje backend-u; inače je prazan fajl i putanja je ruta aplikacije (FE).
# nginx slika pokreće ovu skriptu pri startu, posle šablona (20-envsubst-on-templates.sh).
set -eu

out=/etc/nginx/conf.d/admin-location.inc
path=$(printf '%s' "${DJANGO_ADMIN_URL:-}" | sed -e 's#^/*##' -e 's#/*$##')

if [ -z "$path" ]; then
    : > "$out"
    exit 0
fi

# Putanja ide u konfiguraciju nginx-a, pa sme da sadrži samo bezbedne znakove
case "$path" in
    *[!A-Za-z0-9._~/-]* | *..*)
        echo "$0: DJANGO_ADMIN_URL sme da sadrži samo slova, cifre i znakove . _ ~ - /" >&2
        exit 1
        ;;
esac

printf 'location ^~ /%s/ {\n    include /etc/nginx/snippets/proxy-backend.conf;\n}\n' "$path" > "$out"
echo "$0: /$path/ (Django admin) se prosleđuje backend-u"
