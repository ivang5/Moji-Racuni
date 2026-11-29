"""
Validacija query parametara (period, limit) za statistiku i liste.

Neispravan parametar daje 400 sa porukom po polju ({"limit": ["..."]}) umesto greške baze (500).
"""
import datetime as dt

from rest_framework import serializers

MAX_LIMIT = 50

REQUIRED = "Parametar je obavezan."


class QueryDateField(serializers.DateField):
    """Datum GGGG-MM-DD. Završno "/" se ignoriše (FE ga šalje uz dateTo, npr. "2025-12-31/")."""

    default_error_messages = {
        "invalid": "Neispravan datum, očekivan format je GGGG-MM-DD.",
        "required": REQUIRED,
        "null": REQUIRED,
    }

    def to_internal_value(self, value):
        if isinstance(value, str):
            value = value.strip().removesuffix("/")
        return super().to_internal_value(value)


class TextParamField(serializers.CharField):
    """Obavezan neprazan tekst, bez skraćivanja razmaka (u poljima pretrage "%" znači "bez filtera")."""

    default_error_messages = {"required": REQUIRED, "blank": REQUIRED, "null": REQUIRED}

    def __init__(self, **kwargs):
        super().__init__(trim_whitespace=False, **kwargs)


class LimitField(serializers.IntegerField):
    default_error_messages = {
        "invalid": f"Mora biti ceo broj od 1 do {MAX_LIMIT}.",
        "min_value": f"Mora biti ceo broj od 1 do {MAX_LIMIT}.",
        "max_value": f"Mora biti ceo broj od 1 do {MAX_LIMIT}.",
        "max_string_length": f"Mora biti ceo broj od 1 do {MAX_LIMIT}.",
        "required": REQUIRED,
        "null": REQUIRED,
    }

    def __init__(self, **kwargs):
        super().__init__(min_value=1, max_value=MAX_LIMIT, **kwargs)


class PriceField(serializers.DecimalField):
    default_error_messages = {"invalid": "Mora biti broj.", "required": REQUIRED, "null": REQUIRED}

    def __init__(self, **kwargs):
        super().__init__(max_digits=None, decimal_places=None, **kwargs)


class PeriodSerializer(serializers.Serializer):
    dateFrom = QueryDateField()
    dateTo = QueryDateField()


class PeriodLimitSerializer(PeriodSerializer):
    limit = LimitField()


def parse_query(serializer_class, request):
    """Validira query parametre zahteva (ValidationError -> 400) i vraća validated_data."""
    serializer = serializer_class(data=request.query_params)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def period(params):
    """
    (od, do) za filter date__range: ponoć zadatih dana (uključivo), kao raniji SQL
    `date BETWEEN 'dateFrom' AND 'dateTo'`; FE zato za dateTo šalje sledeći dan.
    """
    return tuple(
        dt.datetime.combine(params[key], dt.time.min, tzinfo=dt.UTC) for key in ("dateFrom", "dateTo")
    )


def query_period(request):
    """Period iz dateFrom/dateTo zahteva (neispravni parametri -> 400)."""
    return period(parse_query(PeriodSerializer, request))


def query_period_and_limit(request):
    """(period, limit) iz dateFrom/dateTo/limit zahteva (neispravni parametri -> 400)."""
    params = parse_query(PeriodLimitSerializer, request)
    return period(params), params["limit"]
