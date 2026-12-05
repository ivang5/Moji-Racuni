<p align="center">
  <img src="moji_racuni_fe/public/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">Moji Računi</h1>

<p align="center">Praćenje ličnih troškova na osnovu fiskalnih računa</p>

<p align="center">
  <a href="https://github.com/ivang5/Moji-Racuni/actions/workflows/ci.yml"><img src="https://github.com/ivang5/Moji-Racuni/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licenca-MIT-blue" alt="Licenca: MIT"></a>
</p>

Svaki fiskalni račun u Srbiji ima QR kod sa linkom ka sistemu Poreske uprave. Dovoljno je da link nalepite u aplikaciju, a ona sama preuzme prodavca, prodajno mesto i sve stavke sa računa, bez ručnog prepisivanja. Iz tih podataka pravi pregled potrošnje po periodima, prodavnicama i proizvodima.

## Mogućnosti

- **Uvoz računa jednim linkom** – podaci stižu direktno sa portala Poreske uprave, a isti račun ne može da se unese dvaput.
- **Računi i preduzeća** – pretraga, filteri po periodu i iznosu, sortiranje i detalji svakog računa sa stavkama.
- **Statistika** – potrošnja i broj računa po satu, danu i mesecu, prodavnice u kojima se najviše troši i koje se najčešće posećuju, najskuplji kupljeni proizvodi, itd.
- **PDF izveštaj** – statistika za izabrani period u jednom dokumentu.
- **Lične kategorije** – preduzeća se svrstavaju u sopstvene tipove (npr. market, apoteka), uz potrošnju po tipu.
- **Prijave** – korisnik prijavljuje problem sa računom, a administrator odgovara.
- **Administracija** – korisnici, logoi preduzeća i zbirna statistika svih korisnika.

## Tehnologije

| Deo                              | Tehnologije                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------- |
| **Backend** (`moji_racuni_be/`)  | Python 3.14, Django 6, Django REST Framework, JWT, MariaDB                      |
| **Frontend** (`moji_racuni_fe/`) | React 19, TypeScript, Vite, TanStack Query, Tailwind CSS 4, shadcn/ui, Recharts |

## Pokretanje lokalno

Potrebni su [uv](https://docs.astral.sh/uv/) (sam instalira Python 3.14), [Node.js](https://nodejs.org/) 22, 24 ili 26 i [MariaDB](https://mariadb.org/).

```bash
git clone https://github.com/ivang5/Moji-Racuni.git
cd Moji-Racuni
```

### 1. Baza

```sql
CREATE DATABASE moji_racuni CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Statistika se računa po vremenu u Srbiji, pa MariaDB mora da ima tabele vremenskih zona. Učitavaju se jednom po serveru (upozorenja za pojedine fajlove su očekivana); bez njih `migrate` javlja grešku `receipt.E001`:

```bash
mariadb-tzinfo-to-sql /usr/share/zoneinfo | sudo mariadb -u root mysql
```

### 2. Backend

```bash
cd moji_racuni_be
cp .env.example .env                       # upisati pristup bazi (DB_USER, DB_PASSWORD)
uv sync
uv run python manage.py migrate
uv run python manage.py createsuperuser    # administratorski nalog
uv run python manage.py runserver
```

Ostala podešavanja (trajanje prijave, ograničenje broja zahteva, HTTPS, logovanje) su opisana u `.env.example`.

### 3. Frontend

U drugom terminalu, iz korena repozitorijuma:

```bash
cd moji_racuni_fe
cp .env.example .env
npm ci
npm run dev
```

Aplikacija je na http://localhost:3000. Običan nalog se pravi registracijom u aplikaciji, a administratorski je onaj iz `createsuperuser`. Dokumentacija API-ja (Swagger UI) je na http://localhost:8000/api/schema/swagger/.

> [!TIP]
> Probne naloge sa računima i preduzećima dodaje `uv run python manage.py seed_dev_data` (iz `moji_racuni_be/`). Prijavite se kao `qa_regular` ili `qa_admin`, lozinka je `QaLozinka-2026`. Opcija `--delete-only` uklanja samo probne podatke.

### Pristup sa drugog uređaja (opciono)

Backend pokrenite sa `uv run python manage.py runserver 0.0.0.0:8000` i dodajte IP adresu računara u `DJANGO_ALLOWED_HOSTS` (`moji_racuni_be/.env`). U `moji_racuni_fe/.env` postavite `VITE_API_BASE_URL=http://<IP>:8000` i ponovo pokrenite frontend. Aplikacija je tada na `http://<IP>:3000`.

## Testovi

```bash
cd moji_racuni_be && uv run pytest     # backend (MariaDB korisnik mora moći da napravi test bazu)
cd ../moji_racuni_fe && npm test       # frontend
```

## Licenca

Projekat je objavljen pod [MIT licencom](LICENSE).
