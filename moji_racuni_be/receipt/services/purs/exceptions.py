"""
Greške pri uvozu računa sa PURS-a.

Svaka greška nosi kod (`code`), HTTP status i poruku za korisnika na srpskom (`detail`);
view ih pretvara u odgovor {"code": "...", "detail": "..."}.
"""


class ReceiptImportError(Exception):
    code = "IMPORT_ERROR"
    status_code = 500
    default_detail = "Došlo je do greške pri unosu računa, pokušajte ponovo."

    def __init__(self, detail=None):
        self.detail = detail or self.default_detail
        super().__init__(self.detail)


class InvalidReceiptUrl(ReceiptImportError):
    """Link nije link računa sa PURS-a ili ga PURS odbija kao nevalidan."""

    code = "INVALID_URL"
    status_code = 400
    default_detail = "Uneti link nije validan. Unesite link koji dobijete skeniranjem QR koda sa fiskalnog računa."


class DuplicateReceipt(ReceiptImportError):
    code = "DUPLICATE"
    status_code = 409
    default_detail = "Ovaj račun ste već uneli!"


class ReceiptNotAvailable(ReceiptImportError):
    """PURS (još) nema podatke o računu."""

    code = "NOT_AVAILABLE"
    status_code = 422
    default_detail = "Račun još uvek nije dostupan u sistemu Poreske uprave, pokušajte kasnije."


class UnsupportedReceiptType(ReceiptImportError):
    """Račun nije promet-prodaja (npr. refundacija, kopija, predračun, obuka, avans)."""

    code = "UNSUPPORTED_TYPE"
    status_code = 422
    default_detail = (
        "Mogu se uneti samo fiskalni računi prodaje "
        "(ne refundacije, kopije, predračuni, avansni računi ni računi za obuku)."
    )


class ReceiptParseError(ReceiptImportError):
    """Odgovor PURS-a nema očekivani format."""

    code = "PARSE_ERROR"
    status_code = 422
    default_detail = "Podaci o računu sa sajta Poreske uprave nisu u očekivanom formatu, pa račun ne može da se unese."


class PursUnavailable(ReceiptImportError):
    """PURS ne odgovara (timeout, mrežna greška, 5xx, previše zahteva)."""

    code = "PURS_UNAVAILABLE"
    status_code = 502
    default_detail = "Sajt Poreske uprave trenutno nije dostupan, pokušajte ponovo kasnije."
