"""
Uvoz računa sa portala Poreske uprave (PURS, https://suf.purs.gov.rs).

- client.py: provera i normalizacija linka, preuzimanje računa kao JSON;
- parser.py: JSON -> dataclass-e (čiste funkcije);
- importer.py: import_receipt(user, url) u jednoj transakciji;
- exceptions.py: greške sa kodom, HTTP statusom i porukom za korisnika.
"""
