from uuid import uuid4

from rest_framework.response import Response
from rest_framework import viewsets
from rest_framework import status
from rest_framework.decorators import action
from django.db import transaction
from django.shortcuts import get_object_or_404
from .serializers import (
    CompanyFilterQuerySerializer,
    CompanyImageSerializer,
    CompanySerializer,
    CompanyTypeSerializer,
    CompanyUnitSerializer,
)
from company import selectors
from company.models import Company, CompanyUnit
from moji_racuni_be.listing import paginate
from moji_racuni_be.permissions import IsAdminRole
from moji_racuni_be.query_params import parse_query, query_period, query_period_and_limit
from receipt import statistics


class CompanyViewSet(viewsets.ViewSet):
    def get_permissions(self):
        #* Preduzeća nastaju samo pri uvozu računa (POST /api/receipts/import/); logo menja ADMIN
        if self.action == 'change_img':
            return [IsAdminRole()]
        return super().get_permissions()

    @action(detail=False, url_path='visited', url_name='visited')
    def visited(self, request):
        return Response(statistics.visited_companies(request.user, query_period(request)))

    @action(detail=False, url_path='most-spent', url_name='most-spent')
    def most_spent(self, request):
        date_range, limit = query_period_and_limit(request)
        return Response(statistics.most_spent_companies(request.user, date_range, limit))

    @action(detail=False, url_path='most-visited', url_name='most-visited')
    def most_visited(self, request):
        date_range, limit = query_period_and_limit(request)
        return Response(statistics.most_visited_companies(request.user, date_range, limit))

    @action(detail=False, url_path='filter', url_name='filter')
    def filter_companies(self, request):
        params = parse_query(CompanyFilterQuerySerializer, request)
        companies = selectors.filter_companies(request.user, params)
        return Response(paginate(companies, request.query_params.get('page'), 'companies'))

    def retrieve(self, request, pk=None):
        queryset = Company.objects.all()
        company = get_object_or_404(queryset, pk=pk)
        serializer = CompanySerializer(company)
        return Response(serializer.data)
    
    @action(detail=True, url_path='visits', url_name='visits')
    def visits(self, request, pk=None):
        try:
            tin = int(pk)
        except ValueError:
            return Response(status=status.HTTP_400_BAD_REQUEST)
        return Response(statistics.company_visits(request.user, tin))
    
    @action(detail=True, methods=['put'], url_path='change-type', url_name='change_type')
    def change_type(self, request, pk=None):
        user = request.user
        type = request.data.get('type')
        type_queryset = user.companytype_set.all()
        #* Zaključan red preduzeća: paralelne izmene istog preduzeća se izvršavaju jedna za drugom
        with transaction.atomic():
            company = get_object_or_404(Company.objects.select_for_update(), pk=pk)
            if (type != 'none'):
                company_type = get_object_or_404(type_queryset, pk=type)
            company.type.remove(*company.type.filter(user=user))
            if (type != 'none'):
                company.type.add(company_type)
        serializer = CompanySerializer(company)
        return Response(serializer.data, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['put'], url_path='change-img', url_name='change_img')
    def change_img(self, request, pk=None):
        company = get_object_or_404(Company, pk=pk)
        serializer = CompanyImageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        old_image = company.image.name if company.image else None
        #* Nasumično ime: originalno ime fajla se ne koristi (putanja, kolizije, specijalni znakovi)
        company.image.save(f"{uuid4().hex}.{serializer.extension}", serializer.validated_data['img'], save=False)
        company.save(update_fields=['image'])
        if old_image and old_image != company.image.name:
            company.image.storage.delete(old_image)
        return Response(CompanySerializer(company).data, status=status.HTTP_200_OK)


class CompanyUnitViewSet(viewsets.ViewSet):
    def list(self, request):
        allUnits = CompanyUnit.objects.all()
        companyUnits = []
        tin = self.request.query_params.get('tin')
        if (not tin):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        for unit in allUnits:
            if unit.company.tin == int(tin):
                companyUnits.append(unit)
        serializer = CompanyUnitSerializer(companyUnits, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        queryset = CompanyUnit.objects.all()
        companyUnit = get_object_or_404(queryset, pk=pk)
        serializer = CompanyUnitSerializer(companyUnit)
        return Response(serializer.data)


class CompanyTypeViewSet(viewsets.ViewSet):
    def list(self, request):
        user = request.user
        companyTypes = user.companytype_set.all()
        serializer = CompanyTypeSerializer(companyTypes, many=True)
        return Response(serializer.data)
    
    @action(detail=False, url_path='most-spent', url_name='most-spent')
    def most_spent(self, request):
        date_range, limit = query_period_and_limit(request)
        return Response(statistics.most_spent_types(request.user, date_range, limit))

    @action(detail=False, url_path='most-visited', url_name='most-visited')
    def most_visited(self, request):
        date_range, limit = query_period_and_limit(request)
        return Response(statistics.most_visited_types(request.user, date_range, limit))

    def create(self, request):
        user = request.user
        companyTypes = user.companytype_set.all()
        for type in companyTypes:
            if type.name == request.data.get("name"):
                return Response(status=status.HTTP_409_CONFLICT)
        serializer = CompanyTypeSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(user=user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, url_path='company', url_name='company')
    def get_by_company(self, request):
        user = request.user
        companyTypes = user.companytype_set.all()
        tin = self.request.query_params.get('tin')
        if (not tin):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        queryset = Company.objects.all()
        company = get_object_or_404(queryset, pk=int(tin))
        companyType = None
        for type in companyTypes:
            for compType in company.type.all():
                if (type.id == compType.id):
                    companyType = type
                    break
        if (companyType):
            serializer = CompanyTypeSerializer(companyType)
            return Response(serializer.data)
        return Response(companyType)

    def update(self, request, pk=None):
        companyType = get_object_or_404(request.user.companytype_set, pk=pk)
        serializer = CompanyTypeSerializer(companyType, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def destroy(self, request, pk=None):
        companyType = get_object_or_404(request.user.companytype_set, pk=pk)
        companyType.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)