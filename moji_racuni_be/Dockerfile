# syntax=docker/dockerfile:1

# Backend (Django + gunicorn). Pravi se iz ovog direktorijuma:
#   docker build -t moji-racuni-backend moji_racuni_be
# Dve faze: "builder" ima kompajler i zaglavlja za mysqlclient, a u konačnu sliku ide samo virtuelno
# okruženje sa zavisnostima i kod aplikacije (manja slika, bez alata za build).

# Ista verzija kao u .python-version
ARG PYTHON_VERSION=3.14

FROM python:${PYTHON_VERSION}-slim AS builder

# mysqlclient za Linux nema gotov wheel, pa se build-uje iz izvora uz MariaDB Connector/C
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc libc6-dev libmariadb-dev pkg-config \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.13.7 /uv /bin/uv

# - Python iz slike (uv ne preuzima svoj), isti u obe faze, pa okruženje radi i u konačnoj slici;
# - .pyc fajlovi se prave unapred (brže pokretanje);
# - kopije umesto linkova, jer je keš uv-a na drugom fajl sistemu (cache mount).
ENV UV_PYTHON_DOWNLOADS=0 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /app
# Tačno verzije iz uv.lock (--locked: build pada ako lock ne odgovara pyproject.toml), bez grupe dev
RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    uv sync --locked --no-dev --no-install-project


FROM python:${PYTHON_VERSION}-slim

# Klijentska biblioteka za MariaDB (mysqlclient je dinamički vezan za nju)
RUN apt-get update \
    && apt-get install -y --no-install-recommends libmariadb3 \
    && rm -rf /var/lib/apt/lists/*

# Aplikacija ne radi kao root. UID je fiksan, pa je vlasnik fajlova u volume-u (logoi) uvek isti.
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /home/app --create-home app

# - MALLOC_ARENA_MAX: glibc bi svakoj niti gunicorn-a dao posebnu malloc arenu koja zadržava
#   oslobođenu memoriju (vidi gunicorn.conf.py); čita se pri pokretanju procesa, pa mora biti ovde;
# - logovi odmah idu na stdout/stderr (bez bafera), a kod u /app je samo za čitanje (.pyc se prave pri build-u).
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MALLOC_ARENA_MAX=2 \
    DJANGO_STATIC_ROOT=/app/staticfiles \
    DJANGO_MEDIA_ROOT=/app/media

COPY --from=builder /opt/venv /opt/venv

WORKDIR /app
COPY . .

# - .pyc za kod aplikacije;
# - statika Django admina u STATIC_ROOT (servira je WhiteNoise); ključ važi samo za ovu komandu, pravi se
#   zadaje pri pokretanju kontejnera;
# - direktorijum za logoe pripada korisniku aplikacije: prazan named volume pri prvom montiranju preuzima
#   sadržaj i vlasnika ovog direktorijuma.
RUN python -m compileall -q . \
    && DJANGO_SECRET_KEY=samo-za-collectstatic-pri-buildu python manage.py collectstatic --noinput \
    && mkdir -p /app/media \
    && chown app:app /app/media

USER app

# Keš fontova matplotlib-a se pravi sada, a ne pri prvom PDF izveštaju
RUN python -c "import matplotlib.font_manager"

EXPOSE 8000

# Pre gunicorn-a: čekanje baze i migracije (docker-entrypoint.sh)
ENTRYPOINT ["/app/docker-entrypoint.sh"]
# Podešavanja su u gunicorn.conf.py (čita ga iz tekućeg direktorijuma)
CMD ["gunicorn", "moji_racuni_be.wsgi", "--bind", "0.0.0.0:8000"]
