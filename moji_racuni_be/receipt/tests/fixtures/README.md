# Fixture-i za testove parsera računa

Ovde se čuvaju snapshot-ovi stvarnih računa sa `suf.purs.gov.rs` i očekivani rezultati
parsiranja. Sadrže podatke o kupovini, pa se **ne commit-uju** (`*.json` i `*.html` su u
`moji_racuni_be/.gitignore`). Ako u ovom direktorijumu nema fixture-a, parametrizovani test u
`receipt/tests/test_purs_parser.py` se preskače, a ostali testovi (sintetički račun, greške) se izvršavaju.

Za svaki primer postoje dva fajla:

- `<naziv>.purs.json` - odgovor PURS-a na `GET <link računa>` sa `Accept: application/json`
  (polja `invoiceRequest`, `invoiceResult`, `journal`, `isValid`),
- `<naziv>.expected.json` - očekivani rezultat `parse_receipt` (vidi `parsed_as_json` u
  `test_purs_parser.py`).

## Dodavanje novog primera

```bash
cd moji_racuni_be
source .venv/bin/activate
python -m receipt.tests.make_fixture market_kg "https://suf.purs.gov.rs/v/?vl=..."
pytest receipt/tests/test_purs_parser.py
```

Skripta generiše `.expected.json` iz **trenutnog** izlaza parsera, zato svaku vrednost (PIB,
naziv, prodajno mesto, datum, ukupno, PDV, stavke i jedinice mere) obavezno ručno uporediti sa
PURS stranicom. Već sačuvan odgovor može da se obradi i bez mreže:
`python -m receipt.tests.make_fixture <naziv> --from-file <odgovor.json>`.
