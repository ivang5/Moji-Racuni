"""
Query parametri (period, limit, pretraga, filteri i sortiranje lista) se validiraju DRF serializer-ima.

View navodi serializer po akciji (`QueryParamsMixin.query_serializer_classes`), a validirane vrednosti
čita iz `self.params`. Neispravan parametar daje 400 sa porukom po polju; isti serializer opisuje
parametre u OpenAPI šemi (moji_racuni_be/schema.py).
"""
import datetime as dt
from functools import cached_property

from django.utils import timezone
from rest_framework import serializers

MAX_LIMIT = 50
MAX_SEARCH_LENGTH = 100

REQUIRED = "Parametar je obavezan."


class QueryDateField(serializers.DateField):
    """Datum GGGG-MM-DD."""

    default_error_messages = {
        "invalid": "Neispravan datum, očekivan format je GGGG-MM-DD.",
        "required": REQUIRED,
        "null": REQUIRED,
    }


class SearchField(serializers.CharField):
    """Tekst pretrage liste (`q`); razmaci na krajevima se uklanjaju, a prazan tekst znači "bez pretrage"."""

    default_error_messages = {"max_length": f"Najviše {MAX_SEARCH_LENGTH} znakova."}

    def __init__(self, **kwargs):
        kwargs.setdefault("help_text", "Pretraga (deo teksta; ceo broj traži i id/PIB)")
        super().__init__(required=False, allow_blank=True, max_length=MAX_SEARCH_LENGTH, **kwargs)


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
    """Opcioni iznos (granica opsega cene) veći ili jednak 0."""

    default_error_messages = {
        "invalid": "Mora biti broj.",
        "min_value": "Ne može biti manje od 0.",
        "max_string_length": "Vrednost je predugačka.",
    }

    def __init__(self, **kwargs):
        super().__init__(max_digits=None, decimal_places=None, min_value=0, required=False, **kwargs)


class QueryChoiceField(serializers.ChoiceField):
    default_error_messages = {"invalid_choice": "Nepodržana vrednost \"{input}\".", "required": REQUIRED}


class SortField(QueryChoiceField):
    """Sortiranje liste: "polje" rastuće, "-polje" opadajuće (dozvoljene vrednosti iz listing.sort_choices)."""

    def __init__(self, choices, default, **kwargs):
        kwargs.setdefault("help_text", "Polje za sortiranje; prefiks \"-\" je opadajući redosled")
        super().__init__(choices=choices, default=default, **kwargs)


class PeriodQuerySerializer(serializers.Serializer):
    """Period sa uključivim granicama (ponoć datuma od do ponoći datuma do, po lokalnom vremenu)."""

    dateFrom = QueryDateField()
    dateTo = QueryDateField()

    def validate(self, attrs):
        date_from, date_to = attrs.get("dateFrom"), attrs.get("dateTo")
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({"dateTo": "Datum do ne može biti pre datuma od."})
        return super().validate(attrs)


class OptionalPeriodQuerySerializer(PeriodQuerySerializer):
    """Period liste: obe granice su opcione; granica koja nije zadata ne ograničava listu."""

    dateFrom = QueryDateField(required=False)
    dateTo = QueryDateField(required=False)


class PriceRangeQuerySerializer(serializers.Serializer):
    """Opseg cene sa uključivim granicama; obe granice su opcione."""

    priceFrom = PriceField()
    priceTo = PriceField()

    def validate(self, attrs):
        price_from, price_to = attrs.get("priceFrom"), attrs.get("priceTo")
        if price_from is not None and price_to is not None and price_from > price_to:
            raise serializers.ValidationError({"priceTo": "Cena do ne može biti manja od cene od."})
        return super().validate(attrs)


class PeriodLimitQuerySerializer(PeriodQuerySerializer):
    limit = LimitField()


def local_midnight(day):
    """Ponoć datuma po lokalnom vremenu (TIME_ZONE), kao svesni datetime."""
    return dt.datetime.combine(day, dt.time.min, tzinfo=timezone.get_default_timezone())


def period(params):
    """(od, do) za filter date__range iz validiranih dateFrom/dateTo; FE za dateTo šalje sledeći dan."""
    return local_midnight(params["dateFrom"]), local_midnight(params["dateTo"])


def period_filter(params, field="date"):
    """
    Uslovi filtera za opcioni period liste (OptionalPeriodQuerySerializer), sa istim granicama kao `period`:
    od ponoći datuma od do ponoći datuma do, uključivo. Granica koja nije zadata se ne dodaje.
    """
    conditions = {}
    if params.get("dateFrom"):
        conditions[f"{field}__gte"] = local_midnight(params["dateFrom"])
    if params.get("dateTo"):
        conditions[f"{field}__lte"] = local_midnight(params["dateTo"])
    return conditions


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
