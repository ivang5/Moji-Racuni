"""
Query parametri (period, limit, filteri lista) se validiraju DRF serializer-ima.

View navodi serializer po akciji (`QueryParamsMixin.query_serializer_classes`), a validirane vrednosti
čita iz `self.params`. Neispravan parametar daje 400 sa porukom po polju; isti serializer opisuje
parametre u OpenAPI šemi (moji_racuni_be/schema.py).
"""
import datetime as dt
from functools import cached_property

from django.utils import timezone
from rest_framework import serializers

MAX_LIMIT = 50

REQUIRED = "Parametar je obavezan."


class QueryDateField(serializers.DateField):
    """Datum GGGG-MM-DD."""

    default_error_messages = {
        "invalid": "Neispravan datum, očekivan format je GGGG-MM-DD.",
        "required": REQUIRED,
        "null": REQUIRED,
    }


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


class QueryChoiceField(serializers.ChoiceField):
    default_error_messages = {"invalid_choice": "Nepodržana vrednost \"{input}\".", "required": REQUIRED}


class PeriodQuerySerializer(serializers.Serializer):
    """Period sa uključivim granicama (ponoć datuma od do ponoći datuma do, po lokalnom vremenu)."""

    dateFrom = QueryDateField()
    dateTo = QueryDateField()

    def validate(self, attrs):
        if attrs["dateFrom"] > attrs["dateTo"]:
            raise serializers.ValidationError({"dateTo": "Datum do ne može biti pre datuma od."})
        return attrs


class PeriodLimitQuerySerializer(PeriodQuerySerializer):
    limit = LimitField()


def local_midnight(day):
    """Ponoć datuma po lokalnom vremenu (TIME_ZONE), kao svesni datetime."""
    return dt.datetime.combine(day, dt.time.min, tzinfo=timezone.get_default_timezone())


def period(params):
    """(od, do) za filter date__range iz validiranih dateFrom/dateTo; FE za dateTo šalje sledeći dan."""
    return local_midnight(params["dateFrom"]), local_midnight(params["dateTo"])


def is_schema_request(view):
    """drf-spectacular poziva view bez prijavljenog korisnika dok generiše OpenAPI šemu."""
    return getattr(view, "swagger_fake_view", False)


class QueryParamsMixin:
    """
    Validacija query parametara po akciji view-a: query_serializer_classes = {"list": Serializer, ...}.
    `self.params` su validirane vrednosti (ValidationError -> 400).
    """

    query_serializer_classes = {}

    def get_query_serializer_class(self):
        return self.query_serializer_classes.get(self.action)

    @cached_property
    def params(self):
        serializer_class = self.get_query_serializer_class()
        if serializer_class is None:
            return {}
        serializer = serializer_class(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data
