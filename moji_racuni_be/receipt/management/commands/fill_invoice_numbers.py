"""
Popunjava PFR broj (invoiceNumber) računima koji ga nemaju, ponovnim preuzimanjem računa sa PURS-a.

    python manage.py fill_invoice_numbers --dry-run     # samo prikaži šta bi se upisalo
    python manage.py fill_invoice_numbers               # upiši
    python manage.py fill_invoice_numbers --user ivan --delay 3 --limit 50

Ostali podaci računa se ne menjaju. Između zahteva ka PURS-u je pauza (--delay sekundi).
Računi čiji link nije PURS link (npr. seed podaci) se preskaču bez zahteva. Ako korisnik već ima
račun sa istim PFR brojem (isti račun unet dva puta, pre nego što je PFR broj čuvan), račun se
preskače i ispisuje, a duplikat korisnik briše sam.
"""
import time

from django.core.management.base import BaseCommand, CommandError

from account.models import User
from receipt.models import Receipt
from receipt.services.purs.client import fetch_receipt, normalize_receipt_url
from receipt.services.purs.exceptions import InvalidReceiptUrl, ReceiptImportError
from receipt.services.purs.parser import parse_invoice_number


class Command(BaseCommand):
    help = "Popunjava PFR broj računa bez njega (preuzima račune sa PURS-a, sa pauzom između zahteva)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="ne upisuj ništa, samo prikaži")
        parser.add_argument("--user", help="samo računi ovog korisnika (korisničko ime)")
        parser.add_argument("--delay", type=float, default=2.0, help="pauza između zahteva ka PURS-u u sekundama (2)")
        parser.add_argument("--limit", type=int, default=None, help="najviše ovoliko računa")

    def handle(self, *args, **options):
        if options["delay"] < 0:
            raise CommandError("--delay ne može biti negativan.")
        receipts = Receipt.objects.filter(invoiceNumber__isnull=True).select_related("user").order_by("id")
        if options["user"]:
            user = User.objects.filter(username=options["user"]).first()
            if user is None:
                raise CommandError(f"Korisnik {options['user']} ne postoji.")
            receipts = receipts.filter(user=user)
        if options["limit"] is not None:
            receipts = receipts[: options["limit"]]

        counts = {"upisano": 0, "preskočeno": 0, "greška": 0}
        requested = False
        #* PFR brojevi upisani u ovom pokretanju (i u --dry-run, kada se ne upisuju u bazu)
        assigned = {}
        for receipt in receipts:
            label = f"Račun #{receipt.id} ({receipt.user.username})"
            try:
                link = normalize_receipt_url(receipt.link)
            except InvalidReceiptUrl:
                self.stdout.write(f"{label}: link nije link računa sa PURS-a, preskočeno")
                counts["preskočeno"] += 1
                continue

            if requested and options["delay"]:
                time.sleep(options["delay"])
            requested = True
            try:
                invoice_number = parse_invoice_number(fetch_receipt(link))
            except ReceiptImportError as e:
                self.stdout.write(f"{label}: {e.code} - {e.detail}")
                counts["greška"] += 1
                continue

            duplicate = assigned.get((receipt.user_id, invoice_number)) or (
                receipt.user.receipt_set.filter(invoiceNumber=invoice_number).exclude(id=receipt.id)
                .values_list("id", flat=True).first()
            )
            if duplicate is not None:
                self.stdout.write(f"{label}: isti račun kao #{duplicate} ({invoice_number}), preskočeno")
                counts["preskočeno"] += 1
                continue
            assigned[(receipt.user_id, invoice_number)] = receipt.id

            if not options["dry_run"]:
                receipt.invoiceNumber = invoice_number
                receipt.save(update_fields=["invoiceNumber"])
            self.stdout.write(f"{label}: {invoice_number}")
            counts["upisano"] += 1

        prefix = "Bez upisa (--dry-run). " if options["dry_run"] else ""
        summary = ", ".join(f"{name}: {count}" for name, count in counts.items())
        self.stdout.write(self.style.SUCCESS(f"{prefix}{summary}"))
