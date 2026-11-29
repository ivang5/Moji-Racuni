from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import MyTokenBlacklistView, MyTokenObtainPairView, MyTokenRefreshView, UserViewSet

router = SimpleRouter()
router.register('users', UserViewSet, basename='users')

urlpatterns = [
    path('', include(router.urls)),
    path('token/', MyTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', MyTokenRefreshView.as_view(), name='token_refresh'),
    path('token/blacklist/', MyTokenBlacklistView.as_view(), name='token_blacklist'),
]
