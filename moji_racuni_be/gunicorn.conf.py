"""
Podešavanja gunicorn-a, aplikacionog servera za produkciju (lokalni razvoj i dalje koristi runserver).

Pokretanje iz ovog direktorijuma (gunicorn sam učitava ./gunicorn.conf.py):

    uv run gunicorn moji_racuni_be.wsgi --bind 0.0.0.0:8000

Vrednosti ispod se menjaju env varijablama GUNICORN_* (vidi .env.example, sekcija "Produkcija").
"""
import os


def _env_int(name, default):
    value = os.getenv(name, "").strip()
    return int(value) if value else default


# Jedan proces sa više niti (gthread). Uvoz računa čeka odgovor PURS-a i do ~30 s, a sync worker bi za
# to vreme bio zauzet ceo; nit čeka, a ostale niti istog procesa obrađuju druge zahteve. Na serveru sa
# jednim jezgrom drugi proces ne bi ubrzao rad, a troši još ~110-270 MB RAM-a. Throttle brojači su u
# lokalnom kešu procesa: uz više od jednog worker-a ograničenja važe po procesu, pa tada treba deljeni keš.
worker_class = "gthread"
workers = _env_int("GUNICORN_WORKERS", 1)
threads = _env_int("GUNICORN_THREADS", 8)
# glibc svakoj niti daje posebnu malloc arenu, a oslobođenu memoriju arena zadržava: posle više PDF
# grafikona proces je rastao sa ~110 na ~365 MB. Uz MALLOC_ARENA_MAX=2 u okruženju procesa ostaje na
# ~230 MB. glibc tu varijablu čita pri pokretanju procesa, pa se zadaje u okruženju (npr. Docker slika), ne ovde.

# Kod gthread worker-a timeout ne ograničava trajanje zahteva, nego otkriva proces koji se zaglavio
# (ne javlja se glavnom procesu); takav proces se ubija i pokreće ponovo.
timeout = _env_int("GUNICORN_TIMEOUT", 30)
graceful_timeout = 30

# Proces se posle ovoliko zahteva zamenjuje novim, pa memorija koju Python i biblioteke ne vraćaju
# sistemu ne raste bez granice. Jitter raspoređuje restartove kada ima više worker-a.
max_requests = _env_int("GUNICORN_MAX_REQUESTS", 1000)
max_requests_jitter = _env_int("GUNICORN_MAX_REQUESTS_JITTER", 100)

# Greške i poruke gunicorn-a idu na stderr, a Django logovi na stdout; Docker skuplja oba.
# Log zahteva (access log) ovde nije uključen, jer ga piše reverse proxy ispred backend-a; za probu:
# GUNICORN_CMD_ARGS="--access-logfile -".
errorlog = "-"

# Fajl za heartbeat worker-a u memoriji (u kontejneru je /tmp na disku, pa fchmod može da blokira worker).
if os.path.isdir("/dev/shm"):
    worker_tmp_dir = "/dev/shm"

# Kontrolni socket (gunicornc) se ne koristi; podrazumevano bi se pravio u $HOME, koji u kontejneru
# korisnik bez root-a često ne može da menja.
control_socket_disable = True
