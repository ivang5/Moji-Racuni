# Moji Računi

Web aplikacija za praćenje finansija. Skladišti podatke sa fiskalnih računa i na osnovu tih podataka pruža korisniku uvid u razne vrste statistika.

## Instalacija:

- `git clone https://github.com/ivang5/Moji-Racuni.git`
- Napraviti MariaDB bazu `moji_racuni` sa charset-om `utf8mb4` i collation-om `utf8mb4_unicode_ci` (podešavanja konekcije se menjaju u `.env`):
  ```sql
  CREATE DATABASE moji_racuni CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  ```
- Učitati tabele vremenskih zona na MariaDB serveru (jednom po serveru, ne po bazi). Vremena se čuvaju u UTC-u, a statistika (sat, dan, datum) se računa po vremenu u Srbiji (`Europe/Belgrade`), za šta baza mora da zna vremenske zone. Upozorenje za `SECURITY` fajl je očekivano:
  ```bash
  mariadb-tzinfo-to-sql /usr/share/zoneinfo | sudo mariadb -u root mysql
  ```
  Bez njih `manage.py migrate` (i `manage.py check --database default`) prijavljuje grešku `receipt.E001`.
- Unutar `moji_racuni_be` direktorijuma:
  - Izvršiti `uv sync` (instalira Python 3.14 i zavisnosti iz `uv.lock`)
  - Kreirati `.env` fajl po uzoru na `moji_racuni_be/.env.example`.
    - Za lokalni razvoj obavezno postaviti `DJANGO_DEBUG=True`.
    - Kada `DJANGO_DEBUG` nije uključen, `DJANGO_SECRET_KEY` mora biti dugačka nasumična vrednost (komanda za generisanje je u `.env.example`); bez nje se aplikacija ne pokreće.
    - Ako pristupate sa drugih uređaja u mreži, u `DJANGO_ALLOWED_HOSTS` dodajte IP host uređaja (npr. `192.168.1.10`).
    - Za frontend lokalno, ostaviti `CORS_ALLOW_ALL_ORIGINS=True` ili podesiti `CORS_ALLOWED_ORIGINS` na frontend adrese.
    - Opciona podešavanja (trajanje JWT tokena, ograničenje broja zahteva za prijavu i uvoz računa, HTTPS, logovanje) su opisana u `.env.example`. HTTPS podešavanja su podrazumevano isključena, da bi pristup preko `http://<ip>` u lokalnoj mreži radio.
    - Logoi preduzeća se čuvaju u `moji_racuni_be/media/` (Django ih servira samo uz `DJANGO_DEBUG=True`).
  - Izvršiti `uv run python manage.py migrate`
  - Izvršiti `uv run python manage.py createsuperuser` (za kreiranje administratora koji treba da bude predefinisan)
- Unutar `moji_racuni_fe` direktorijuma:
  - Izvršiti `npm ci` (instalira tačne verzije iz `package-lock.json`)
  - Kreirati `.env` fajl po uzoru na `moji_racuni_fe/.env.example`.
    - Obavezno podesiti `VITE_API_BASE_URL` na backend adresu u formatu `http://{IPv4 adresa host uređaja}:8000` (npr. `http://192.168.1.1:8000`).

## Pokretanje:

- Unutar `moji_racuni_be` direktorijuma izvršiti `uv run python manage.py runserver 0.0.0.0:8000`.
- Unutar `moji_racuni_fe` direktorijuma izvršiti `npm start` (ili `npm run dev`); Vite dev server sluša na portu 3000 na svim mrežnim interfejsima.
- Preko bilo kog uređaja na mreži pristupite aplikaciji na adresi `http://{IPv4 adresa host uređaja}:3000` (npr. `http://192.168.1.1:3000`)

## API:

- OpenAPI šema: `GET /api/schema/` (van `DJANGO_DEBUG` samo za prijavljene korisnike); Swagger UI na `/api/schema/swagger/` samo uz `DJANGO_DEBUG=True`.
- Greške imaju oblik `{"code": "...", "detail": "poruka", "fieldErrors": {"polje": ["poruka"]}}`, a liste `{"results": [...], "page", "pageCount", "count"}` (12 po strani).
- Šema je i u repozitorijumu (`moji_racuni_be/openapi.yaml`); FE iz nje generiše TypeScript tipove. Posle izmene API-ja:
  ```bash
  cd moji_racuni_be && uv run python manage.py spectacular --file openapi.yaml
  cd ../moji_racuni_fe && npm run gen:api
  ```
  Testovi na obe strane padaju ako šema ili generisani tipovi nisu ažurni.

## Testovi (backend):

- Unutar `moji_racuni_be` direktorijuma pokrenuti `uv run pytest`. Testovi rade nad MariaDB bazom `test_<DB_NAME>` (DB korisnik mora imati pravo `CREATE DATABASE`), koja se pravi sa istim charset-om i collation-om kao glavna (`utf8mb4_unicode_ci`); posle izmene modela/migracija pokrenuti `uv run pytest --create-db`.
- `uv run pytest --endpoint-coverage` ispisuje koji API endpoint-i su pokriveni testovima.
- Snapshot-ovi stvarnih računa za testove parsera se ne čuvaju u repozitorijumu (vidi `moji_racuni_be/receipt/tests/fixtures/README.md`).

## Frontend (testovi, provere i build):

Unutar `moji_racuni_fe` direktorijuma:

```bash
npm test             # Vitest (jednom; npm run test:watch za watch režim)
npm run type-check   # TypeScript
npm run lint         # ESLint
npm run knip         # nekorišćeni fajlovi, export-i i zavisnosti
npm run format       # Prettier (sortira i Tailwind klase); npm run format:check samo proverava
npm run build        # produkcioni build u dist/ (npm run preview ga servira na portu 3000)
npm run gen:api      # TypeScript tipovi API-ja iz ../moji_racuni_be/openapi.yaml
```

## Zavisnosti (backend):

- Zavisnosti su navedene u `moji_racuni_be/pyproject.toml`, a tačne verzije u `uv.lock`. Dodavanje paketa: `uv add <paket>`, ažuriranje: `uv lock --upgrade-package <paket>` pa `uv sync`.

## Backup i restore baze:

- `scripts/db_backup.sh [baza]` — pravi backup u `backups/` (kredencijali se čitaju iz `moji_racuni_be/.env`).
- `scripts/db_restore.sh <fajl> <ciljna_baza> [--replace]` — vraća backup; bazu koja već ima tabele menja samo uz `--replace`.
- `scripts/db_row_counts.sh [baza]` — broj redova po tabeli.

## Podaci za razvoj i testiranje:

Unutar `moji_racuni_be` direktorijuma (radi samo uz `DJANGO_DEBUG=True`):

```bash
uv run python manage.py seed_dev_data                # dodaje test podatke i naloge (qa_admin, qa_regular...)
uv run python manage.py seed_dev_data --delete-only  # uklanja samo test podatke
```
