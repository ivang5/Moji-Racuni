from rest_framework import serializers

from company.api.serializers import MONEY, CompanySerializer, CompanyUnitSerializer
from moji_racuni_be.listing import sort_choices
from moji_racuni_be.query_params import (
    OptionalPeriodQuerySerializer,
    PeriodLimitQuerySerializer,
    PeriodQuerySerializer,
    PriceRangeQuerySerializer,
    QueryChoiceField,
    SearchField,
    SortField,
)
from moji_racuni_be.serializers import SerbianMessagesMixin
from receipt.models import Item, Receipt, Report
from receipt.selectors import RECEIPT_SORT_COLUMNS, REPORT_SORT_COLUMNS, REPORT_STATUSES
from receipt.statistics import TIME_UNITS, TOP_ORDERS

# ----------------------------------------------------------
#  Računi i stavke
# ----------------------------------------------------------


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = Item
        fields = ['id', 'measurementUnit', 'vatType', 'name', 'price', 'quantity']
        read_only_fields = fields


class ReceiptListSerializer(serializers.ModelSerializer):
    """Red liste računa: sve što kartica prikazuje (naziv prodajnog mesta i preduzeća, PIB, broj stavki)."""

    unitName = serializers.CharField(read_only=True)
    companyName = serializers.CharField(read_only=True)
    companyTin = serializers.IntegerField(read_only=True)
    itemsCount = serializers.IntegerField(read_only=True)

    class Meta:
        model = Receipt
        fields = [
            'id', 'date', 'invoiceNumber', 'totalPrice', 'totalVat', 'unitName', 'companyName', 'companyTin', 'itemsCount',
        ]
        read_only_fields = fields


class ReceiptDetailSerializer(serializers.ModelSerializer):
    """Račun sa stavkama, prodajnim mestom i preduzećem (detalj, poslednji račun i odgovor uvoza)."""

    items = ItemSerializer(source='item_set', many=True, read_only=True)
    companyUnit = CompanyUnitSerializer(read_only=True, allow_null=True)
    company = CompanySerializer(source='companyUnit.company', read_only=True, allow_null=True)

    class Meta:
        model = Receipt
        #* Račun nastaje samo uvozom sa PURS-a (receipt/services/purs/importer.py)
        fields = ['id', 'date', 'link', 'invoiceNumber', 'totalPrice', 'totalVat', 'items', 'companyUnit', 'company']
        read_only_fields = fields


class ReceiptImportSerializer(serializers.Serializer):
    """Link sa QR koda fiskalnog računa; proverava ga uvoz (neispravan link -> INVALID_URL)."""

    url = serializers.CharField(required=False, allow_blank=True, allow_null=True, trim_whitespace=False)


class ReceiptListQuerySerializer(OptionalPeriodQuerySerializer, PriceRangeQuerySerializer):
    """Query parametri liste računa (GET /api/receipts/); svi su opcioni."""

    q = SearchField(help_text="Naziv prodajnog mesta ili preduzeća; ceo broj traži i id računa i početak PIB-a")
    sort = SortField(sort_choices(RECEIPT_SORT_COLUMNS), default="-date")


# ----------------------------------------------------------
#  Prijave
# ----------------------------------------------------------


class ReportSerializer(serializers.ModelSerializer):
    """Prijava (lista i detalj); `username` je podnosilac prijave."""

    username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = Report
        fields = ['id', 'date', 'request', 'response', 'closed', 'seen', 'receipt', 'user', 'username']
        read_only_fields = fields


#* Najveća dužina teksta prijave i odgovora (isto ograničenje ima i forma na FE-u)
REPORT_TEXT_MAX_LENGTH = 1000


class ReportCreateSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """
    Nova prijava (REGULAR): klijent zadaje samo račun i tekst prijave; račun mora biti njegov.
    Korisnika i datum postavlja view.
    """

    receipt = serializers.PrimaryKeyRelatedField(queryset=Receipt.objects.none())
    request = serializers.CharField(max_length=REPORT_TEXT_MAX_LENGTH)

    class Meta:
        model = Report
        fields = ['receipt', 'request']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        #* Tuđi račun se ponaša kao nepostojeći
        user = self.context['request'].user
        self.fields['receipt'].queryset = Receipt.objects.filter(user=user) if user.is_authenticated else Receipt.objects.none()


class ReportResponseSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """Odgovor administratora na prijavu."""

    response = serializers.CharField(max_length=REPORT_TEXT_MAX_LENGTH)

    class Meta:
        model = Report
        fields = ['response', 'closed']


class ReportListQuerySerializer(OptionalPeriodQuerySerializer):
    """Query parametri liste prijava (GET /api/reports/); svi su opcioni."""

    q = SearchField(
        help_text="Tekst prijave i korisničko ime podnosioca (ADMIN); ceo broj traži i id prijave i id računa"
    )
    status = QueryChoiceField(
        choices=list(REPORT_STATUSES),
        required=False,
        help_text="open: otvorene, closed: zatvorene, unseen: zatvorene sa odgovorom koji korisnik nije video",
    )
    sort = SortField(sort_choices(REPORT_SORT_COLUMNS), default="-date")


# ----------------------------------------------------------
#  Statistika (GET /api/stats/...)
# ----------------------------------------------------------


class TimeSeriesQuerySerializer(PeriodQuerySerializer):
    unit = QueryChoiceField(choices=list(TIME_UNITS))


class TopQuerySerializer(PeriodLimitQuerySerializer):
    order = QueryChoiceField(choices=list(TOP_ORDERS))


class TimeSeriesPointSerializer(serializers.Serializer):
    """Kanta vremenske serije: sat (0-23), ISO dan u nedelji (1 = ponedeljak) ili mesec (1-12)."""

    bucket = serializers.IntegerField()
    count = serializers.IntegerField()
    spent = serializers.DecimalField(**MONEY)


class CompanyStatSerializer(serializers.Serializer):
    companyTin = serializers.IntegerField()
    companyName = serializers.CharField()
    receiptCount = serializers.IntegerField()
    priceSum = serializers.DecimalField(**MONEY)
    unitCount = serializers.IntegerField()


class CompanyTypeStatSerializer(serializers.Serializer):
    companyType = serializers.CharField()
    receiptCount = serializers.IntegerField()
    priceSum = serializers.DecimalField(**MONEY)


class ValuableItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    measurementUnit = serializers.ChoiceField(choices=Item.MeasurementUnit.choices)
    vatType = serializers.ChoiceField(choices=Item.VatType.choices)
    name = serializers.CharField()
    price = serializers.DecimalField(**MONEY)
    quantity = serializers.DecimalField(**MONEY)
    receipt = serializers.IntegerField()


class SummarySerializer(serializers.Serializer):
    """Osnovna statistika perioda; agregati su null kada u periodu nema računa."""

    totalSpent = serializers.DecimalField(**MONEY, allow_null=True)
    totalSpentVat = serializers.DecimalField(**MONEY, allow_null=True)
    receiptsCount = serializers.IntegerField()
    mostSpentReceipt = serializers.DecimalField(**MONEY, allow_null=True)
    avgSpentReceipt = serializers.DecimalField(**MONEY, allow_null=True)
    mostSpentInADay = serializers.DecimalField(**MONEY, allow_null=True)
    companyCount = serializers.IntegerField()
    unitCount = serializers.IntegerField()
    mostItems = serializers.IntegerField(allow_null=True)
    avgItems = serializers.FloatField(allow_null=True)
    topCompany = CompanyStatSerializer(allow_null=True, help_text="Najposećenije preduzeće")
    topItem = ValuableItemSerializer(allow_null=True, help_text="Najskuplja stavka")


class StatPlotsSerializer(serializers.Serializer):
    """PNG grafikoni za PDF, kodirani u base64."""

    receipts = serializers.CharField()
    spending = serializers.CharField()
    companies = serializers.CharField()
    types = serializers.CharField()
    items = serializers.CharField()

