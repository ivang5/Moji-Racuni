from rest_framework.response import Response
from rest_framework import viewsets
from rest_framework import status
from rest_framework.decorators import action
from django.http import Http404
from django.shortcuts import get_object_or_404
from .serializers import (
    ItemSerializer,
    ReceiptFilterQuerySerializer,
    ReceiptSerializer,
    ReportCreateSerializer,
    ReportFilterQuerySerializer,
    ReportResponseSerializer,
    ReportSerializer,
)
from company.api.serializers import CompanySerializer, CompanyUnitSerializer
from receipt import selectors, statistics
from receipt.models import Receipt, Report
from receipt.services.local_time import local_wall_time_now
from receipt.services.plots import build_statistics_plots
from receipt.services.purs.exceptions import ReceiptImportError
from receipt.services.purs import importer
from moji_racuni_be.listing import paginate
from moji_racuni_be.permissions import IsAdminRole, IsRegularRole
from moji_racuni_be.query_params import parse_query, period, query_period, query_period_and_limit


def _visible_receipts(user):
    """ADMIN vidi sve račune, REGULAR samo svoje (tuđi račun -> 404)."""
    return Receipt.objects.all() if selectors.is_admin(user) else Receipt.objects.filter(user=user)


def _visible_reports(user):
    """ADMIN vidi sve prijave, REGULAR samo svoje (tuđa prijava -> 404)."""
    return Report.objects.all() if selectors.is_admin(user) else Report.objects.filter(user=user)


def _get_or_404(queryset, pk):
    #* Neispravan ID (npr. tekst) daje 404 umesto 500 (ValueError iz baze)
    try:
        return get_object_or_404(queryset, pk=int(pk))
    except (TypeError, ValueError):
        raise Http404 from None


class ReceiptViewSet(viewsets.ViewSet):
    #* Postavlja ga @action (ScopedRateThrottle ograničava samo akcije sa throttle_scope)
    throttle_scope = None

    def get_permissions(self):
        #* Račune unose i poslednji račun gledaju samo REGULAR korisnici
        if self.action in ('import_receipt', 'retrieve_last'):
            return [IsRegularRole()]
        return super().get_permissions()

    @action(detail=False, methods=['post'], url_path='import', url_name='import', throttle_scope='receipt_import')
    def import_receipt(self, request):
        """
        Uvoz računa sa linka iz QR koda: {"url": "https://suf.purs.gov.rs/v/?vl=..."}.
        201 -> {receipt, items, unit, company}; greška -> {"code": "...", "detail": "..."}.
        """
        url = request.data.get('url') if hasattr(request.data, 'get') else None
        try:
            receipt = importer.import_receipt(request.user, url)
        except ReceiptImportError as e:
            return Response({'code': e.code, 'detail': e.detail}, status=e.status_code)
        unit = receipt.companyUnit
        return Response(
            {
                'receipt': ReceiptSerializer(receipt).data,
                'items': ItemSerializer(receipt.item_set.order_by('id'), many=True).data,
                'unit': CompanyUnitSerializer(unit).data,
                'company': CompanySerializer(unit.company).data,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, url_path='total-spent', url_name='total-spent')
    def total_spent(self, request):
        return Response(statistics.total_spent(request.user, query_period(request)))

    @action(detail=False, url_path='most-spent-day', url_name='most-spent-day')
    def most_spent_in_a_day(self, request):
        return Response(statistics.most_spent_in_a_day(request.user, query_period(request)))

    def _time_series(self, request, unit, value_key):
        return Response(statistics.time_series(request.user, query_period(request), unit, value_key))

    @action(detail=False, url_path='hours-count', url_name='hours-count')
    def receipts_by_hour(self, request):
        return self._time_series(request, 'hour', 'count')

    @action(detail=False, url_path='weekdays-count', url_name='weekdays-count')
    def receipts_by_weekday(self, request):
        return self._time_series(request, 'weekday', 'count')

    @action(detail=False, url_path='months-count', url_name='months-count')
    def receipts_by_month(self, request):
        return self._time_series(request, 'month', 'count')

    @action(detail=False, url_path='hours-spent', url_name='hours-spent')
    def spent_by_hour(self, request):
        return self._time_series(request, 'hour', 'spent')

    @action(detail=False, url_path='weekdays-spent', url_name='weekdays-spent')
    def spent_by_weekday(self, request):
        return self._time_series(request, 'weekday', 'spent')

    @action(detail=False, url_path='months-spent', url_name='months-spent')
    def spent_by_month(self, request):
        return self._time_series(request, 'month', 'spent')

    @action(detail=False, url_path='filter', url_name='filter')
    def filter_receipts(self, request):
        params = parse_query(ReceiptFilterQuerySerializer, request)
        receipts = selectors.filter_receipts(request.user, params, period(params))
        return Response(paginate(receipts, request.query_params.get('page'), 'receipts'))

    @action(detail=False, url_path='plot', url_name='plot')
    def plot_stat(self, request):
        #* limit je obavezan zbog FE ugovora; grafikoni imaju fiksan broj stavki
        date_range, _ = query_period_and_limit(request)
        return Response(build_statistics_plots(request.user, date_range))

    def retrieve(self, request, pk=None):
        receipt = _get_or_404(_visible_receipts(request.user), pk)
        serializer = ReceiptSerializer(receipt)
        return Response(serializer.data)
    
    @action(detail=False, url_path='last', url_name='last')
    def retrieve_last(self, request):
        receipt = selectors.last_receipt(request.user)
        if receipt is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(ReceiptSerializer(receipt).data)

    def destroy(self, request, pk=None):
        #* I ADMIN briše samo svoje račune (tuđi -> 404)
        receipt = _get_or_404(request.user.receipt_set, pk)
        receipt.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ItemViewSet(viewsets.ViewSet):
    @action(detail=True, url_path='receipt', url_name='receipt')
    def all(self, request, pk=None):
        receipt = _get_or_404(_visible_receipts(request.user), pk)
        items = receipt.item_set.all()
        serializer = ItemSerializer(items, many=True)    
        return Response(serializer.data)
    
    @action(detail=False, url_path='most-valuable', url_name='most-valuable')
    def most_valuable(self, request):
        date_range, limit = query_period_and_limit(request)
        return Response(statistics.most_valuable_items(request.user, date_range, limit))

    @action(detail=False, url_path='most-items', url_name='most-items')
    def most_items(self, request):
        return Response(statistics.most_items_on_receipt(request.user, query_period(request)))


class ReportViewSet(viewsets.ViewSet):
    def get_permissions(self):
        #* Prijave podnose i označavaju kao viđene REGULAR korisnici; odgovara ADMIN
        if self.action in ('create', 'set_seen'):
            return [IsRegularRole()]
        if self.action in ('update', 'retrieve_last'):
            return [IsAdminRole()]
        return super().get_permissions()

    @action(detail=False, url_path='filter', url_name='filter')
    def filter_reports(self, request):
        params = parse_query(ReportFilterQuerySerializer, request)
        reports = selectors.filter_reports(request.user, params, period(params))
        return Response(paginate(reports, request.query_params.get('page'), 'reports'))

    def create(self, request):
        serializer = ReportCreateSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        report = serializer.save(user=request.user, date=local_wall_time_now())
        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        report = _get_or_404(_visible_reports(request.user), pk)
        serializer = ReportSerializer(report)
        return Response(serializer.data)
    
    @action(detail=False, url_path='last', url_name='last')
    def retrieve_last(self, request):
        report = selectors.last_report()
        if report is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(ReportSerializer(report).data)
    
    def update(self, request, pk=None):
        report = _get_or_404(Report.objects.all(), pk)
        serializer = ReportResponseSerializer(report, data=request.data)
        serializer.is_valid(raise_exception=True)
        #* Nov odgovor korisnik još nije video
        serializer.save(seen=False)
        return Response(ReportSerializer(report).data, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['put'], url_path='set-seen', url_name='set_seen')
    def set_seen(self, request, pk=None):
        report = _get_or_404(request.user.report_set, pk)
        report.seen = True
        report.save(update_fields=['seen'])
        serializer = ReportSerializer(report)
        return Response(serializer.data, status=status.HTTP_200_OK)
    
    def destroy(self, request, pk=None):
        report = _get_or_404(_visible_reports(request.user), pk)
        report.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
