"""
Poruke validacije na srpskom za ulazne serializer-e.

DRF nema srpski prevod, pa `SerbianMessagesMixin` zamenjuje podrazumevane (engleske) poruke polja i
validatora srpskim. Poruke koje je polje dobilo eksplicitno (error_messages, sopstveni validator) se
ne menjaju.
"""
import copy

from django.core import validators as django_validators
from rest_framework import serializers

FIELD_MESSAGES = {
    "required": "Polje je obavezno.",
    "null": "Polje je obavezno.",
    "blank": "Polje ne sme biti prazno.",
    "max_length": "Najviše {max_length} znakova.",
    "min_length": "Najmanje {min_length} znakova.",
    "max_value": "Najviše {max_value}.",
    "min_value": "Najmanje {min_value}.",
    "max_string_length": "Vrednost je predugačka.",
    "max_digits": "Najviše {max_digits} cifara.",
    "max_decimal_places": "Najviše {max_decimal_places} decimala.",
    "max_whole_digits": "Najviše {max_whole_digits} cifara pre decimalnog zareza.",
    "does_not_exist": "Izabrani podatak ne postoji.",
    "incorrect_type": "Neispravna vrednost.",
    "invalid_choice": "Nepodržana vrednost \"{input}\".",
    "invalid_image": "Fajl nije ispravna slika.",
    "empty": "Fajl je prazan.",
    "no_name": "Fajl nema naziv.",
}

#* Poruka "invalid" zavisi od vrste polja; podklase pre osnovnih klasa
INVALID_MESSAGES = (
    (serializers.EmailField, "Unesite ispravnu email adresu."),
    (serializers.ImageField, "Fajl nije ispravna slika."),
    (serializers.FileField, "Pošaljite fajl."),
    (serializers.BooleanField, "Mora biti tačno ili netačno."),
    (serializers.IntegerField, "Mora biti ceo broj."),
    (serializers.DecimalField, "Mora biti broj."),
    (serializers.FloatField, "Mora biti broj."),
    (serializers.DateTimeField, "Neispravan datum i vreme."),
    (serializers.DateField, "Neispravan datum."),
    (serializers.CharField, "Mora biti tekst."),
)

#* Validatori koje DRF dodaje poljima (max_length, min_value...) sa porukom polja na engleskom:
#* (klasa, ključ poruke polja iz koje DRF pravi poruku validatora, srpska poruka; Django formatira %(...)s)
VALIDATOR_MESSAGES = (
    (django_validators.MaxLengthValidator, "max_length", "Najviše %(limit_value)s znakova."),
    (django_validators.MinLengthValidator, "min_length", "Najmanje %(limit_value)s znakova."),
    (django_validators.MaxValueValidator, "max_value", "Najviše %(limit_value)s."),
    (django_validators.MinValueValidator, "min_value", "Najmanje %(limit_value)s."),
    (django_validators.EmailValidator, "invalid", "Unesite ispravnu email adresu."),
    (django_validators.ProhibitNullCharactersValidator, None, "Tekst ne sme da sadrži NUL znak."),
)


def _default_messages(field):
    messages = {}
    for cls in reversed(type(field).__mro__):
        messages.update(getattr(cls, "default_error_messages", {}))
    return messages


def _field_messages(field):
    messages = dict(FIELD_MESSAGES)
    invalid = next((message for cls, message in INVALID_MESSAGES if isinstance(field, cls)), None)
    if invalid:
        messages["invalid"] = invalid
    return messages


def _has_default_message(validator, key, defaults):
    """Poruka validatora je Django-ova podrazumevana ili ona koju DRF pravi iz podrazumevane poruke polja."""
    current = str(validator.message)
    if current == str(type(validator).message):
        return True
    if key not in defaults:
        return False
    return current == str(defaults[key]).format(**{key: getattr(validator, "limit_value", None)})


def localize_field(field):
    """Srpske poruke za polje (u mestu); poruke koje nisu podrazumevane ostaju."""
    defaults = _default_messages(field)
    serbian = _field_messages(field)
    for key, message in field.error_messages.items():
        if key in serbian and str(message) == str(defaults.get(key)):
            field.error_messages[key] = serbian[key]

    localized = []
    for validator in field.validators:
        for cls, key, message in VALIDATOR_MESSAGES:
            if type(validator) is cls and _has_default_message(validator, key, defaults):
                #* Validator modela je deljen objekat; menja se kopija
                validator = copy.copy(validator)
                validator.message = message
                break
        localized.append(validator)
    field.validators = localized
    return field


class SerbianMessagesMixin:
    """Za serializer-e koji primaju podatke od korisnika (forme na FE-u)."""

    def get_fields(self):
        fields = super().get_fields()
        for field in fields.values():
            if not field.read_only:
                localize_field(field)
        return fields
