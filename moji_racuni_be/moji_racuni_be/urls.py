from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from moji_racuni_be.health import HealthView

urlpatterns = [
    path('api/health/', HealthView.as_view(), name='health'),
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/', include('account.api.urls')),
    path('api/', include('company.api.urls')),
    path('api/', include('receipt.api.urls')),
]

# Django admin samo na putanji iz podešavanja (van DEBUG-a podrazumevano isključen, vidi settings.ADMIN_URL)
if settings.ADMIN_URL:
    urlpatterns.append(path(settings.ADMIN_URL, admin.site.urls))

# Logoe (MEDIA_URL) u produkciji servira reverse proxy; static() vraća rute samo u DEBUG-u
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

if settings.DEBUG:
    urlpatterns.append(path('api/schema/swagger/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'))
