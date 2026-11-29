from rest_framework import serializers

from moji_racuni_be.query_params import PeriodSerializer, PriceField, TextParamField
from receipt.models import Item, Receipt, Report


class ReceiptSerializer(serializers.ModelSerializer):
    class Meta:
        model = Receipt
        fields = ['id', 'date', 'link', 'invoiceNumber', 'user', 'totalPrice', 'totalVat', 'companyUnit']
        #* Račun nastaje samo uvozom sa PURS-a (receipt/services/purs/importer.py)
        read_only_fields = fields


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = Item
        fields = ['id', 'measurementUnit', 'vatType', 'name', 'price', 'quantity', 'receipt']


class ReportSerializer(serializers.ModelSerializer):
    """Prikaz prijave."""

    class Meta:
        model = Report
        fields = ['id', 'date', 'request', 'response', 'closed', 'seen', 'receipt', 'user']
        read_only_fields = fields


class ReportCreateSerializer(serializers.ModelSerializer):
    """
    Nova prijava (REGULAR): klijent zadaje samo račun i tekst prijave; račun mora biti njegov.
    Korisnika i datum postavlja view.
    """

    receipt = serializers.PrimaryKeyRelatedField(queryset=Receipt.objects.none())

    class Meta:
        model = Report
        fields = ['receipt', 'request']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        #* Tuđi račun se ponaša kao nepostojeći (400 "object does not exist")
        self.fields['receipt'].queryset = Receipt.objects.filter(user=self.context['request'].user)


class ReportResponseSerializer(serializers.ModelSerializer):
    """Odgovor administratora na prijavu."""

    response = serializers.CharField()

    class Meta:
        model = Report
        fields = ['response', 'closed']


class ReceiptFilterQuerySerializer(PeriodSerializer):
    """Query parametri liste računa (GET /api/receipts/filter/)."""

    id = TextParamField()
    unitName = TextParamField()
    tin = TextParamField()
    priceFrom = PriceField()
    priceTo = PriceField()
    orderBy = TextParamField()
    ascendingOrder = TextParamField()


class ReportFilterQuerySerializer(PeriodSerializer):
    """Query parametri liste prijava (GET /api/reports/filter/)."""

    id = TextParamField()
    receipt = TextParamField()
    user = TextParamField()
    request = TextParamField()
    orderBy = TextParamField()
    ascendingOrder = TextParamField()
