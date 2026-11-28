"""
Snima račun sa PURS-a kao fixture za testove parsera (<naziv>.purs.json, odgovor PURS-a u JSON-u)
i generiše <naziv>.expected.json iz trenutnog rezultata parsera.

Upotreba (iz direktorijuma moji_racuni_be/):
    python -m receipt.tests.make_fixture <naziv> "<link računa>"
    python -m receipt.tests.make_fixture <naziv> --from-file <odgovor.json>

VAŽNO: generisani .expected.json je samo polazna tačka - svaku vrednost ručno
proveriti naspram PURS stranice pre nego što se fixture prihvati.
Fixture fajlovi se ne commit-uju (vidi .gitignore i README.md u fixtures/).
"""
import json
import os
import sys
from decimal import Decimal
from pathlib import Path

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def main(argv):
    if len(argv) == 3:
        name, url, source = argv[1], argv[2], None
    elif len(argv) == 4 and argv[2] == "--from-file":
        name, url, source = argv[1], None, Path(argv[3])
    else:
        print(__doc__)
        return 1

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "moji_racuni_be.settings")
    import django
    django.setup()

    from receipt.services.purs.client import fetch_receipt
    from receipt.services.purs.parser import parse_receipt
    from receipt.tests.test_purs_parser import parsed_as_json

    if source is None:
        data = fetch_receipt(url)
    else:
        data = json.loads(source.read_bytes().decode("utf-8-sig"), parse_float=Decimal)
    expected = parsed_as_json(parse_receipt(data))

    FIXTURES_DIR.mkdir(exist_ok=True)
    #* Decimal -> JSON broj (float zadržava zapis iznosa i količina sa PURS-a, npr. 1.26)
    purs_json = json.dumps(data, ensure_ascii=False, indent=1, default=float)
    (FIXTURES_DIR / f"{name}.purs.json").write_text(purs_json + "\n", encoding="utf-8")
    expected_json = json.dumps(expected, ensure_ascii=False, indent=2)
    (FIXTURES_DIR / f"{name}.expected.json").write_text(expected_json + "\n", encoding="utf-8")

    print(expected_json)
    print(f"\nSačuvano u {FIXTURES_DIR}/{name}.(purs.json|expected.json) - proveriti vrednosti ručno!")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
