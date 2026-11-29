from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from moji_racuni_be.permissions import IsAdminRole, IsRegularRole
from moji_racuni_be.query_params import (
    PeriodLimitQuerySerializer,
    PeriodQuerySerializer,
    QueryParamsMixin,
    is_schema_request,
    period,
)
from receipt import selectors, statistics
from receipt.models import Receipt, Report
from receipt.services.plots import build_statistics_plots
from receipt.services.purs import importer

from .serializers import (
    CompanyStatSerializer,
    CompanyTypeStatSerializer,
    ReceiptDetailSerializer,
    ReceiptImportSerializer,
    ReceiptListQuerySerializer,
    ReceiptListSerializer,
    ReportCreateSerializer,
    ReportListQuerySerializer,
    ReportResponseSerializer,
    ReportSerializer,
    StatPlotsSerializer,
    SummarySerializer,
    TimeSeriesPointSerializer,
    TimeSeriesQuerySerializer,
    TopQuerySerializer,
    ValuableItemSerializer,
)


class ReceiptViewSet(
    QueryParamsMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """
    Računi: lista (12 po strani), detalj sa stavkama, prodajnim mestom i preduzećem, brisanje,
    poslednji račun i uvoz sa PURS-a.
    """

    query_serializer_classes = {"list": ReceiptListQuerySerializer}
    #* Postavlja ga @action (ScopedRateThrottle ograničava samo akcije sa throttle_scope)
    throttle_scope = None

    def get_permissions(self):
        #* Račune unose i poslednji račun gledaju samo REGULAR korisnici
        if self.action in ("import_receipt", "last"):
            return [IsRegularRole()]
        return super().get_permissions()

    def get_queryset(self):
        if is_schema_request(self):
            return Receipt.objects.none()
        user = self.request.user
        if self.action == "list":
            return selectors.filter_receipts(user, self.params, period(self.params))
        if self.action == "destroy":
            #* I ADMIN briše samo svoje račune (tuđi -> 404)
            return user.receipt_set.all()
        return selectors.with_details(selectors.visible_receipts(user))

    def get_serializer_class(self):
        if self.action == "list":
            return ReceiptListSerializer
        if self.action == "import_receipt":
            return ReceiptImportSerializer
        return ReceiptDetailSerializer

    @extend_schema(responses={201: ReceiptDetailSerializer})
    @action(detail=False, methods=["post"], url_path="import", url_name="import", throttle_scope="receipt_import")
    def import_receipt(self, request):
        """
        Uvoz računa sa linka iz QR koda. Greške: INVALID_URL (400), DUPLICATE (409), NOT_AVAILABLE,
        UNSUPPORTED_TYPE, PARSE_ERROR (422), PURS_UNAVAILABLE (502).
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        receipt = importer.import_receipt(request.user, serializer.validated_data.get("url"))
        receipt = selectors.with_details(Receipt.objects.filter(pk=receipt.pk)).get()
        return Response(ReceiptDetailSerializer(receipt, context=self.get_serializer_context()).data, status=status.HTTP_201_CREATED)

    @action(detail=False, url_path="last", url_name="last")
    def last(self, request):
        """Poslednji račun korisnika; 404 kada nema nijednog."""
        receipt = selectors.last_receipt(request.user)
        if receipt is None:
            raise NotFound("Još nemate nijedan račun.")
        return Response(self.get_serializer(receipt).data)


class ReportViewSet(
    QueryParamsMixin,
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Prijave nepravilnosti na računu: REGULAR ih podnosi i označava odgovor kao viđen, ADMIN odgovara."""

    query_serializer_classes = {"list": ReportListQuerySerializer}

    def get_permissions(self):
        if self.action in ("create", "seen"):
            return [IsRegularRole()]
        if self.action in ("update", "last"):
            return [IsAdminRole()]
        return super().get_permissions()

    def get_queryset(self):
        if is_schema_request(self):
            return Report.objects.none()
        user = self.request.user
        if self.action == "list":
            return selectors.filter_reports(user, self.params, period(self.params))
        if self.action == "seen":
            return user.report_set.select_related("user")
        return selectors.visible_reports(user).select_related("user")

    def get_serializer_class(self):
        if self.action == "create":
            return ReportCreateSerializer
        if self.action == "update":
            return ReportResponseSerializer
        return ReportSerializer

    @extend_schema(responses={201: ReportSerializer})
    def create(self, request, *args, **kwargs):
        """Nova prijava; korisnika i datum postavlja server."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = serializer.save(user=request.user, date=timezone.now().replace(microsecond=0))
        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)

    @extend_schema(responses=ReportSerializer)
    def update(self, request, *args, **kwargs):
        """Odgovor administratora; nov odgovor korisnik još nije video."""
        report = self.get_object()
        serializer = self.get_serializer(report, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(seen=False)
        return Response(ReportSerializer(report).data)

    @extend_schema(request=None, responses=ReportSerializer)
    @action(detail=True, methods=["put"], url_path="seen", url_name="seen")
    def seen(self, request, pk=None):
        """Korisnik je video odgovor na svoju prijavu."""
        report = self.get_object()
        report.seen = True
        report.save(update_fields=["seen"])
        return Response(ReportSerializer(report).data)

    @action(detail=False, url_path="last", url_name="last")
    def last(self, request):
        """Najnovija prijava (ADMIN); 404 kada nema nijedne."""
        report = selectors.last_report()
        if report is None:
            raise NotFound("Još nema nijedne prijave.")
        return Response(ReportSerializer(report).data)


class StatsViewSet(QueryParamsMixin, viewsets.GenericViewSet):
    """
    Statistika za period dateFrom-dateTo (uključive granice). REGULAR: sopstveni računi, ADMIN: računi
    svih korisnika bez duplikata.
    """

    #* Rangiranja i vremenske serije su kratke liste (najviše 50 redova), bez paginacije
    pagination_class = None
    query_serializer_classes = {
        "summary": PeriodQuerySerializer,
        "time_series": TimeSeriesQuerySerializer,
        "companies": TopQuerySerializer,
        "company_types": TopQuerySerializer,
        "items": PeriodLimitQuerySerializer,
        "plots": PeriodQuerySerializer,
    }

    def _period(self):
        return period(self.params)

    def _respond(self, serializer_class, data, many=False):
        return Response(serializer_class(data, many=many).data)

    @extend_schema(responses=SummarySerializer)
    @action(detail=False)
    def summary(self, request):
        """Osnovna statistika perioda (početna strana, Statistika, PDF)."""
        return self._respond(SummarySerializer, statistics.summary(request.user, self._period()))

    @extend_schema(responses=TimeSeriesPointSerializer(many=True))
    @action(detail=False, url_path="time-series", url_name="time-series")
    def time_series(self, request):
        """Broj računa i potrošnja po satima (01-23, 00), danima u nedelji ili mesecima."""
        rows = statistics.receipts_by_time(request.user, self._period(), self.params["unit"])
        return self._respond(TimeSeriesPointSerializer, rows, many=True)

    @extend_schema(responses=CompanyStatSerializer(many=True))
    @action(detail=False)
    def companies(self, request):
        """Preduzeća sa najviše potrošnje (order=spent) ili računa (order=visits)."""
        rows = statistics.top_companies(request.user, self._period(), self.params["limit"], self.params["order"])
        return self._respond(CompanyStatSerializer, rows, many=True)

    @extend_schema(responses=CompanyTypeStatSerializer(many=True))
    @action(detail=False, url_path="company-types", url_name="company-types")
    def company_types(self, request):
        """Lični tipovi preduzeća sa najviše potrošnje ili računa; za ADMIN-a prazna lista."""
        rows = statistics.top_types(request.user, self._period(), self.params["limit"], self.params["order"])
        return self._respond(CompanyTypeStatSerializer, rows, many=True)

    @extend_schema(responses=ValuableItemSerializer(many=True))
    @action(detail=False)
    def items(self, request):
        """Najskuplje stavke (po jedna za svaki naziv)."""
        rows = statistics.most_valuable_items(request.user, self._period(), self.params["limit"])
        return self._respond(ValuableItemSerializer, rows, many=True)

    @extend_schema(responses=StatPlotsSerializer)
    @action(detail=False)
    def plots(self, request):
        """Grafikoni za PDF izveštaj (PNG u base64)."""
        return self._respond(StatPlotsSerializer, build_statistics_plots(request.user, self._period()))
