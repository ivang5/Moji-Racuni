"""
Email backend za lokalni razvoj (bez SMTP servera): poruke se ispisuju na stdout.
"""
from django.core.mail.backends.console import EmailBackend as DjangoConsoleEmailBackend


class ConsoleEmailBackend(DjangoConsoleEmailBackend):
    """
    Kao Django-ov console backend, ali umesto MIME poruke ispisuje zaglavlja i tekst poruke. MIME
    poruka je u quoted-printable kodiranju (dijakritici, dugačke linije), pa bi link u njoj bio
    prelomljen i sa "=3D" umesto "=", a ovako se kopira iz terminala.
    """

    def write_message(self, message):
        self.stream.write(
            f"Od: {message.from_email}\n"
            f"Za: {', '.join(message.to)}\n"
            f"Naslov: {message.subject}\n\n"
            f"{message.body.rstrip()}\n"
        )
        self.stream.write("-" * 79 + "\n")
