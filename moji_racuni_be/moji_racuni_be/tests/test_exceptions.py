"""
Format grešaka API-ja ({code, detail, fieldErrors}) i srpske poruke validacije ulaznih serializer-a.
"""
import pytest
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions, serializers
from rest_framework_simplejwt.exceptions import InvalidToken

from moji_racuni_be.exceptions import ServiceError, exception_handler
from moji_racuni_be.serializers import SerbianMessagesMixin


def _handle(exc, view=None):
    response = exception_handler(exc, {"view": view})
    return response.status_code, response.data


@pytest.mark.parametrize(
    "exc, status, code, detail",
    [
        (exceptions.NotAuthenticated(), 401, "NOT_AUTHENTICATED", "Niste prijavljeni."),
        (InvalidToken(), 401, "AUTHENTICATION_FAILED", "Sesija je istekla, prijavite se ponovo."),
        (exceptions.PermissionDenied(), 403, "PERMISSION_DENIED", "Nemate pravo na ovu akciju."),
        (DjangoPermissionDenied(), 403, "PERMISSION_DENIED", "Nemate pravo na ovu akciju."),
        (Http404("No Receipt matches the given query."), 404, "NOT_FOUND", "Traženi podatak ne postoji."),
        (exceptions.NotFound("Još nemate nijedan račun."), 404, "NOT_FOUND", "Još nemate nijedan račun."),
        (exceptions.MethodNotAllowed("PATCH"), 405, "METHOD_NOT_ALLOWED", "Ova akcija nije dozvoljena."),
        (exceptions.ParseError("JSON parse error"), 400, "BAD_REQUEST", "Telo zahteva nije ispravno."),
        (exceptions.UnsupportedMediaType("text/xml"), 415, "UNSUPPORTED_MEDIA_TYPE", "Format tela zahteva nije podržan."),
        (exceptions.Throttled(wait=42.4), 429, "THROTTLED", "Previše zahteva, pokušajte ponovo za 43 s."),
        (exceptions.Throttled(), 429, "THROTTLED", "Previše zahteva, pokušajte ponovo kasnije."),
    ],
)
def test_errors_have_code_and_serbian_detail(exc, status, code, detail):
    assert _handle(exc) == (status, {"code": code, "detail": detail})


def test_authentication_failed_detail_can_be_set_by_view():
    class LoginView:
        authentication_failed_detail = "Pogrešno korisničko ime ili lozinka."

    _, body = _handle(exceptions.AuthenticationFailed("No active account found", "no_active_account"), LoginView())

    assert body == {"code": "AUTHENTICATION_FAILED", "detail": "Pogrešno korisničko ime ili lozinka."}


def test_throttled_response_keeps_retry_after_header():
    response = exception_handler(exceptions.Throttled(wait=30), {"view": None})

    assert response["Retry-After"] == "30"


def test_validation_error_with_field_errors():
    exc = exceptions.ValidationError({"name": ["Polje je obavezno."], "description": ["Polje ne sme biti prazno."]})

    assert _handle(exc) == (400, {
        "code": "VALIDATION_ERROR",
        "detail": "Podaci nisu ispravni.",
        "fieldErrors": {"name": ["Polje je obavezno."], "description": ["Polje ne sme biti prazno."]},
    })


def test_validation_error_without_fields_goes_to_detail():
    _, body = _handle(exceptions.ValidationError(["Prva poruka.", "Druga poruka."]))

    assert body == {"code": "VALIDATION_ERROR", "detail": "Prva poruka. Druga poruka."}


def test_non_field_errors_go_to_detail():
    exc = exceptions.ValidationError({"non_field_errors": ["Datum od je posle datuma do."], "limit": ["Najviše 50."]})

    _, body = _handle(exc)

    assert body == {"code": "VALIDATION_ERROR", "detail": "Datum od je posle datuma do.", "fieldErrors": {"limit": ["Najviše 50."]}}


def test_nested_field_errors_are_flattened():
    exc = exceptions.ValidationError({"items": [{}, {"name": ["Polje je obavezno."]}], "unit": {"name": ["Predugačko."]}})

    _, body = _handle(exc)

    assert body["fieldErrors"] == {"items.1.name": ["Polje je obavezno."], "unit.name": ["Predugačko."]}


def test_service_error_has_own_code_and_status():
    class Unavailable(ServiceError):
        code = "PURS_UNAVAILABLE"
        status_code = 502
        default_detail = "Sajt Poreske uprave trenutno nije dostupan."

    assert _handle(Unavailable()) == (502, {"code": "PURS_UNAVAILABLE", "detail": "Sajt Poreske uprave trenutno nije dostupan."})


def test_unexpected_exception_is_not_handled():
    #* Django vraća 500 (u DEBUG-u sa tragom greške)
    assert exception_handler(ValueError("bug"), {"view": None}) is None


# ----------------------------------------------------------
#  Srpske poruke validacije (SerbianMessagesMixin)
# ----------------------------------------------------------

class SampleSerializer(SerbianMessagesMixin, serializers.Serializer):
    name = serializers.CharField(max_length=5)
    email = serializers.EmailField()
    count = serializers.IntegerField(min_value=1, max_value=10)
    custom = serializers.CharField(required=False, error_messages={"blank": "Sopstvena poruka."})


@pytest.mark.parametrize(
    "data, errors",
    [
        ({}, {"name": ["Polje je obavezno."], "email": ["Polje je obavezno."], "count": ["Polje je obavezno."]}),
        (
            {"name": "", "email": "x", "count": "a", "custom": ""},
            {
                "name": ["Polje ne sme biti prazno."],
                "email": ["Unesite ispravnu email adresu."],
                "count": ["Mora biti ceo broj."],
                "custom": ["Sopstvena poruka."],
            },
        ),
        (
            {"name": "predugacko", "email": "a@b.rs", "count": 11},
            {"name": ["Najviše 5 znakova."], "count": ["Najviše 10."]},
        ),
        ({"name": "ok", "email": "a@b.rs", "count": 0}, {"count": ["Najmanje 1."]}),
    ],
    ids=["obavezna-polja", "neispravne-vrednosti", "max", "min"],
)
def test_serbian_validation_messages(data, errors):
    serializer = SampleSerializer(data=data)

    assert not serializer.is_valid()
    assert {field: [str(message) for message in messages] for field, messages in serializer.errors.items()} == errors


@pytest.mark.django_db
def test_model_validators_are_not_changed_globally():
    from django.core.validators import MaxValueValidator

    from company.models import Company

    [validator] = [v for v in Company._meta.get_field("tin").validators if isinstance(v, MaxValueValidator)]
    message = validator.message

    class CompanySerializer(SerbianMessagesMixin, serializers.ModelSerializer):
        class Meta:
            model = Company
            fields = ["tin"]

    serializer = CompanySerializer(data={"tin": 1_000_000_000})

    assert not serializer.is_valid()
    assert serializer.errors == {"tin": ["Najviše 999999999."]}
    #* Validator modela (deljen sa Django admin-om) zadržava svoju poruku
    assert validator.message == message
