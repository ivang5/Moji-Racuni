from uuid import uuid4

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.generics import get_object_or_404
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from company import selectors
from company.models import Company, CompanyType
from moji_racuni_be.permissions import IsAdminRole
from moji_racuni_be.query_params import QueryParamsMixin, is_schema_request

from .serializers import (
    CompanyDetailSerializer,
    CompanyImageSerializer,
    CompanyListQuerySerializer,
    CompanyListSerializer,
    CompanyTypeAssignSerializer,
    CompanyTypeSerializer,
)


class CompanyViewSet(QueryParamsMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    Preduzeća nastaju samo pri uvozu računa (POST /api/receipts/import/). Lista i detalj sadrže tip
    koji je korisnik dodelio preduzeću i broj poseta; logo menja ADMIN.
    """

    query_serializer_classes = {"list": CompanyListQuerySerializer}
    lookup_field = "tin"

    def get_permissions(self):
        if self.action == "set_image":
            return [IsAdminRole()]
        return super().get_permissions()

    def get_queryset(self):
        if is_schema_request(self):
            return Company.objects.none()
        if self.action == "list":
            return selectors.filter_companies(self.request.user, self.params)
        return selectors.company_details(self.request.user)

    def get_serializer_class(self):
        if self.action == "list":
            return CompanyListSerializer
        if self.action == "set_type":
            return CompanyTypeAssignSerializer
        if self.action == "set_image":
            return CompanyImageSerializer
        return CompanyDetailSerializer

    def _detail_response(self, tin):
        company = self.get_queryset().get(pk=tin)
        return Response(CompanyDetailSerializer(company, context=self.get_serializer_context()).data)

    @extend_schema(responses=CompanyDetailSerializer)
    @action(detail=True, methods=["put"], url_path="type", url_name="type")
    def set_type(self, request, tin=None):
        """Dodela sopstvenog tipa preduzeću ({"type": id}) ili uklanjanje ({"type": null})."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        company_type = serializer.validated_data["type"]
        user = request.user
        #* Zaključan red preduzeća: paralelne izmene istog preduzeća se izvršavaju jedna za drugom
        with transaction.atomic():
            company = get_object_or_404(Company.objects.select_for_update(), tin=tin)
            company.type.remove(*company.type.filter(user=user))
            if company_type is not None:
                company.type.add(company_type)
        return self._detail_response(company.pk)

    @extend_schema(responses=CompanyDetailSerializer)
    @action(
        detail=True, methods=["put"], url_path="image", url_name="image", parser_classes=[MultiPartParser, FormParser]
    )
    def set_image(self, request, tin=None):
        """Logo preduzeća (multipart, polje img)."""
        company = get_object_or_404(Company, tin=tin)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        old_image = company.image.name if company.image else None
        #* Nasumično ime: originalno ime fajla se ne koristi (putanja, kolizije, specijalni znakovi)
        company.image.save(f"{uuid4().hex}.{serializer.extension}", serializer.validated_data["img"], save=False)
        company.save(update_fields=["image"])
        if old_image and old_image != company.image.name:
            company.image.storage.delete(old_image)
        return self._detail_response(company.pk)


class CompanyTypeViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """Lični tipovi preduzeća prijavljenog korisnika; naziv je jedinstven po korisniku."""

    serializer_class = CompanyTypeSerializer
    pagination_class = None
    http_method_names = ["get", "post", "put", "delete", "head", "options"]

    def get_queryset(self):
        if is_schema_request(self):
            return CompanyType.objects.none()
        return self.request.user.companytype_set.all()
