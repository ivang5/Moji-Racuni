"""
Provera rada aplikacije (GET /api/health/): koriste je Docker healthcheck, provera posle deploy-a i
spoljni nadzor dostupnosti.
"""
import logging

from django.db import Error as DatabaseError
from django.db import connection
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from moji_racuni_be.exceptions import ServiceError

logger = logging.getLogger(__name__)


class DatabaseUnavailable(ServiceError):
    code = "DATABASE_UNAVAILABLE"
    status_code = 503
    default_detail = "Aplikacija trenutno ne radi, pokušajte ponovo kasnije."


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField(help_text='Uvek "ok" (kada baza ne odgovara, odgovor je greška 503).')


#* Odgovor uvek odražava trenutno stanje (ni browser ni proxy ga ne keširaju)
@method_decorator(never_cache, name="dispatch")
class HealthView(APIView):
    #* Bez prijave (i neispravan token se ignoriše) i bez ograničenja broja zahteva: poziva se često,
    #* sa servera i spolja, a odgovor ne otkriva ništa o okruženju.
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = []

    @extend_schema(responses=HealthSerializer)
    def get(self, request):
        """Aplikacija radi i baza odgovara. Greška: DATABASE_UNAVAILABLE (503)."""
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except DatabaseError as e:
            logger.warning("Provera rada: baza ne odgovara: %r", e)
            raise DatabaseUnavailable() from e
        return Response(HealthSerializer({"status": "ok"}).data)
