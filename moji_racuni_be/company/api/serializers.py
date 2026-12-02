from django.conf import settings
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.validators import UniqueTogetherValidator

from company.models import Company, CompanyType, CompanyUnit
from company.selectors import COMPANY_SORT_COLUMNS, NO_TYPE
from moji_racuni_be.listing import MAX_ID_DIGITS, sort_choices
from moji_racuni_be.query_params import SearchField, SortField
from moji_racuni_be.serializers import SerbianMessagesMixin

#* Pillow format -> ekstenzija fajla; drugi formati (gif, bmp, svg...) se ne prihvataju
COMPANY_IMAGE_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
COMPANY_IMAGE_MAX_DIMENSION = 4096

#* Opis tipa je opcion i kratak (FE ima isto ograničenje)
COMPANY_TYPE_DESCRIPTION_MAX_LENGTH = 300

#* Iznosi iz agregata (SUM) se vraćaju bez zaokruživanja
MONEY = {"max_digits": None, "decimal_places": None, "read_only": True}


class CompanySerializer(serializers.ModelSerializer):
    """Preduzeće; `image` je apsolutni URL slike ili null."""

    #* Bez polja type: veza preduzeća sa tipovima sadrži tipove svih korisnika
    class Meta:
        model = Company
        fields = ['tin', 'name', 'image']
        read_only_fields = fields


class CompanyUnitSerializer(serializers.ModelSerializer):
    """Prodajno mesto (u detalju računa i preduzeća)."""

    class Meta:
        model = CompanyUnit
        fields = ['id', 'name', 'address', 'place', 'municipality', 'category']
        read_only_fields = fields


class FieldUniqueTogetherValidator(UniqueTogetherValidator):
    """UniqueTogetherValidator čija se greška vezuje za jedno polje (FE je prikazuje uz to polje)."""

    def __init__(self, *args, field, **kwargs):
        super().__init__(*args, **kwargs)
        self.field = field

    def __call__(self, attrs, serializer):
        try:
            super().__call__(attrs, serializer)
        except serializers.ValidationError as e:
            raise serializers.ValidationError({self.field: [self.message]}, code="unique") from e


class CompanyTypeSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """Lični tip preduzeća; vlasnik je uvek prijavljeni korisnik. Opis je opcion (izostavljen = prazan)."""

    user = serializers.HiddenField(default=serializers.CurrentUserDefault())
    description = serializers.CharField(max_length=COMPANY_TYPE_DESCRIPTION_MAX_LENGTH, allow_blank=True, default="")

    class Meta:
        model = CompanyType
        fields = ['id', 'name', 'description', 'user']
        validators = [
            FieldUniqueTogetherValidator(
                queryset=CompanyType.objects.all(),
                fields=['user', 'name'],
                field='name',
                message="Već imate tip sa ovim nazivom.",
            )
        ]


class OwnTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyType
        fields = ['id', 'name', 'description']
        read_only_fields = fields


class CompanyListSerializer(CompanySerializer):
    """Red liste preduzeća: tip koji mu je dodelio korisnik i broj poseta (svi računi)."""

    type = serializers.SerializerMethodField()
    visits = serializers.IntegerField(read_only=True)

    class Meta(CompanySerializer.Meta):
        fields = [*CompanySerializer.Meta.fields, 'type', 'visits']
        read_only_fields = fields

    @extend_schema_field(OwnTypeSerializer(allow_null=True))
    def get_type(self, company):
        #* company.own_types: tipovi trenutnog korisnika (company.selectors.with_own_type)
        own_type = company.own_types[0] if company.own_types else None
        return OwnTypeSerializer(own_type).data if own_type else None


class CompanyDetailSerializer(CompanyListSerializer):
    """Detalj preduzeća: i potrošnja (svi računi) i sva prodajna mesta."""

    spent = serializers.DecimalField(**MONEY)
    units = CompanyUnitSerializer(source='companyunit_set', many=True, read_only=True)

    class Meta(CompanyListSerializer.Meta):
        fields = [*CompanyListSerializer.Meta.fields, 'spent', 'units']
        read_only_fields = fields


class CompanyTypeAssignSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Dodela tipa preduzeću: id sopstvenog tipa ili null (uklanja tip)."""

    type = serializers.PrimaryKeyRelatedField(queryset=CompanyType.objects.none(), allow_null=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        #* Tuđi tip se ponaša kao nepostojeći
        user = self.context['request'].user
        self.fields['type'].queryset = (
            CompanyType.objects.filter(user=user) if user.is_authenticated else CompanyType.objects.none()
        )


class CompanyImageSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Logo preduzeća: jpg/png/webp, najviše COMPANY_IMAGE_MAX_SIZE bajtova i 4096 px po strani."""

    img = serializers.ImageField()

    def validate_img(self, value):
        max_size = settings.COMPANY_IMAGE_MAX_SIZE
        if value.size > max_size:
            raise serializers.ValidationError(f"Slika može imati najviše {max_size // (1024 * 1024)} MB.")
        #* ImageField je sliku već proverio kroz Pillow i sačuvao je u value.image
        if value.image.format not in COMPANY_IMAGE_FORMATS:
            raise serializers.ValidationError("Dozvoljeni formati slike su JPG, PNG i WEBP.")
        width, height = value.image.size
        if max(width, height) > COMPANY_IMAGE_MAX_DIMENSION:
            raise serializers.ValidationError(
                f"Slika može imati najviše {COMPANY_IMAGE_MAX_DIMENSION} piksela po širini i visini."
            )
        return value

    @property
    def extension(self):
        return COMPANY_IMAGE_FORMATS[self.validated_data['img'].image.format]


class CompanyTypeFilterField(serializers.CharField):
    """Id tipa korisnika ili NO_TYPE (preduzeća kojima korisnik nije dodelio tip); prazno -> bez filtera."""

    default_error_messages = {"invalid": f'Očekivan je id tipa ili "{NO_TYPE}".'}

    def __init__(self, **kwargs):
        super().__init__(required=False, allow_blank=True, **kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if value in ("", NO_TYPE):
            return value or None
        if not (value.isascii() and value.isdigit() and len(value) <= MAX_ID_DIGITS):
            self.fail("invalid")
        return int(value)


class CompanyListQuerySerializer(serializers.Serializer):
    """Query parametri liste preduzeća (GET /api/companies/); svi su opcioni."""

    q = SearchField(help_text="Naziv preduzeća; ceo broj traži i početak PIB-a")
    type = CompanyTypeFilterField(
        help_text=f'Id sopstvenog tipa ili "{NO_TYPE}" (preduzeća bez tipa); tuđi tip ne daje nijedno preduzeće'
    )
    sort = SortField(sort_choices(COMPANY_SORT_COLUMNS), default="name")
