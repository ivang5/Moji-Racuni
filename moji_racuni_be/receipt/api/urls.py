from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import ReceiptViewSet, ReportViewSet, StatsViewSet

router = SimpleRouter()
router.register('receipts', ReceiptViewSet, basename='receipts')
router.register('reports', ReportViewSet, basename='reports')
router.register('stats', StatsViewSet, basename='stats')

urlpatterns = [
    path('', include(router.urls)),
]
