"""
Console email backend za lokalni razvoj (moji_racuni_be/email_backends.py).
"""
from io import StringIO

from django.core.mail import EmailMultiAlternatives

from moji_racuni_be.email_backends import ConsoleEmailBackend

LINK = "http://localhost:3000/potvrda-emaila?token=eyJ1Ijo0NywiZSI6IjllNzI2MzhkOGM2ZDgzNTRhZmU0In0:1vSm5x:" + "a" * 43


def test_console_backend_prints_readable_text_with_whole_link():
    stream = StringIO()
    message = EmailMultiAlternatives(
        subject="Potvrdite email adresu | Moji Računi",
        body=f"Zdravo, čika Đorđe!\n\n{LINK}\n",
        from_email="Moji Računi <noreply@localhost>",
        to=["novi@example.com"],
    )
    message.attach_alternative(f'<a href="{LINK}">Potvrdi</a>', "text/html")

    sent = ConsoleEmailBackend(stream=stream).send_messages([message])

    output = stream.getvalue()
    assert sent == 1
    #* Bez quoted-printable kodiranja: dijakritici i ceo link u jednoj liniji
    assert "Naslov: Potvrdite email adresu | Moji Računi" in output
    assert "Za: novi@example.com" in output
    assert "Zdravo, čika Đorđe!" in output
    assert f"\n{LINK}\n" in output
    assert "=3D" not in output
