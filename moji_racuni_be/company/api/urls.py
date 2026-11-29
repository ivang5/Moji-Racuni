from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import CompanyTypeViewSet, CompanyViewSet

router = SimpleRouter()
router.register('companies', CompanyViewSet, basename='companies')
router.register('company-types', CompanyTypeViewSet, basename='company-types')

urlpatterns = [
    path('', include(router.urls)),
]
