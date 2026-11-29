"""
Jedinstven format grešaka API-ja:

    {"code": "VALIDATION_ERROR", "detail": "Poruka na srpskom.", "fieldErrors": {"polje": ["poruka"]}}

`fieldErrors` postoji samo kod grešaka validacije koje se odnose na polja. HTTP status ostaje isti
kao kod DRF-a (400, 401, 403, 404, 405, 429...). Greške poslovne logike (`ServiceError`, npr. uvoz
računa) nose sopstveni kod i status.
"""
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import exception_handler as drf_exception_handler


class ServiceError(Exception):
    """Greška poslovne logike sa kodom, HTTP statusom i porukom za korisnika na srpskom."""

    code = "SERVICE_ERROR"
    status_code = 500
    default_detail = "Došlo je do greške, pokušajte ponovo."

    def __init__(self, detail=None):
        self.detail = detail or self.default_detail
        super().__init__(self.detail)


#* (klasa izuzetka, kod, poruka); InvalidToken iz simplejwt je podklasa AuthenticationFailed
_ERRORS = (
    (exceptions.ValidationError, "VALIDATION_ERROR", "Podaci nisu ispravni."),
    (exceptions.ParseError, "BAD_REQUEST", "Telo zahteva nije ispravno."),
    (exceptions.NotAuthenticated, "NOT_AUTHENTICATED", "Niste prijavljeni."),
    (exceptions.AuthenticationFailed, "AUTHENTICATION_FAILED", "Sesija je istekla, prijavite se ponovo."),
    (exceptions.PermissionDenied, "PERMISSION_DENIED", "Nemate pravo na ovu akciju."),
    (exceptions.NotFound, "NOT_FOUND", "Traženi podatak ne postoji."),
    (exceptions.MethodNotAllowed, "METHOD_NOT_ALLOWED", "Ova akcija nije dozvoljena."),
    (exceptions.NotAcceptable, "NOT_ACCEPTABLE", "Traženi format odgovora nije podržan."),
    (exceptions.UnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "Format tela zahteva nije podržan."),
    (exceptions.Throttled, "THROTTLED", "Previše zahteva, pokušajte ponovo kasnije."),
)

#* Izuzeci čiju poruku view sam zadaje na srpskom
_OWN_DETAIL = (exceptions.NotFound, exceptions.PermissionDenied)


def _code_and_detail(exc, view):
    for exc_class, code, detail in _ERRORS:
        if isinstance(exc, exc_class):
            if isinstance(exc, exceptions.Throttled) and exc.wait is not None:
                #* DRF zaokružuje na gore, isto kao u zaglavlju Retry-After
                detail = f"Previše zahteva, pokušajte ponovo za {exc.wait} s."
            if isinstance(exc, exceptions.AuthenticationFailed):
                #* View može da zada sopstvenu poruku (prijava: pogrešno korisničko ime ili lozinka)
                detail = getattr(view, "authentication_failed_detail", detail)
            if isinstance(exc, _OWN_DETAIL) and str(exc.detail) != str(exc.default_detail):
                #* Poruka koju je naš kod naveo (npr. NotFound("Još nemate nijedan račun.")); ostale poruke
                #* DRF-a i simplejwt-a su na engleskom i zamenjuju se opštom
                detail = str(exc.detail)
            return code, detail
    return "ERROR", "Došlo je do greške, pokušajte ponovo."


def _messages(value):
    if isinstance(value, (list, tuple)):
        return [message for item in value for message in _messages(item)]
    if isinstance(value, dict):
        return [message for item in value.values() for message in _messages(item)]
    return [str(value)]


def _field_errors(detail, prefix=""):
    """{"polje": [poruke]}; ugnježdena polja dobijaju ime sa tačkom ("items.0.name")."""
    errors = {}
    if isinstance(detail, dict):
        for key, value in detail.items():
            name = f"{prefix}{key}"
            if isinstance(value, dict) or (isinstance(value, list) and any(isinstance(v, dict) for v in value)):
                errors.update(_field_errors(value, f"{name}."))
            else:
                errors[name] = _messages(value)
    elif isinstance(detail, list):
        for index, value in enumerate(detail):
            if isinstance(value, dict):
                errors.update(_field_errors(value, f"{prefix}{index}."))
    return errors


def _validation_body(exc):
    detail = exc.detail
    if not isinstance(detail, dict):
        #* raise ValidationError("poruka") bez polja
        return {"detail": " ".join(_messages(detail)) or "Podaci nisu ispravni."}
    field_errors = _field_errors(detail)
    non_field = field_errors.pop(api_settings.NON_FIELD_ERRORS_KEY, [])
    body = {"detail": " ".join(non_field) or "Podaci nisu ispravni."}
    if field_errors:
        body["fieldErrors"] = field_errors
    return body


def exception_handler(exc, context):
    if isinstance(exc, ServiceError):
        return Response({"code": exc.code, "detail": exc.detail}, status=exc.status_code)

    #* DRF-ov handler pretvara Http404/PermissionDenied u odgovor i postavlja zaglavlja (Retry-After, WWW-Authenticate)
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    code, detail = _code_and_detail(exc, context.get("view"))
    body = {"code": code, "detail": detail}
    if isinstance(exc, exceptions.ValidationError):
        body.update(_validation_body(exc))
    response.data = body
    return response
