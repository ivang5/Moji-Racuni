from django.contrib.auth import get_user_model
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from account import selectors
from account.models import User
from moji_racuni_be.permissions import IsAdminRole
from moji_racuni_be.query_params import QueryParamsMixin, is_schema_request
from .serializers import (
    AdminUserUpdateSerializer,
    AuthTokensSerializer,
    PasswordChangeSerializer,
    RegistrationSerializer,
    UserListQuerySerializer,
    UserSerializer,
    UserUpdateSerializer,
)


def set_user_claims(token, user):
    """Claim-ovi koje FE čita iz tokena: korisničko ime (prikaz) i uloga (meni i rute)."""
    token['username'] = user.username
    token['role'] = user.role


class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        set_user_claims(token, user)
        return token


class UserClaimsRefreshToken(RefreshToken):
    """
    Refresh token čiji se claim-ovi korisnika pri učitavanju obnavljaju iz baze. Refresh kopira
    claim-ove u nove tokene, pa bi se bez toga promena korisničkog imena videla tek posle nove prijave.
    """

    def __init__(self, token=None, verify=True):
        super().__init__(token, verify)
        if token is None:
            return
        user_id = self.payload.get(api_settings.USER_ID_CLAIM)
        user = User.objects.filter(**{api_settings.USER_ID_FIELD: user_id}).only('username', 'role').first()
        #* Obrisan korisnik: refresh odbija TokenRefreshSerializer
        if user is not None:
            set_user_claims(self, user)


class MyTokenObtainPairView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer
    throttle_scope = 'login'
    #* Ista poruka za nepostojeće ime, pogrešnu lozinku i neaktivan nalog
    authentication_failed_detail = "Pogrešno korisničko ime ili lozinka."


class MyTokenRefreshSerializer(TokenRefreshSerializer):
    """
    Novi tokeni nose trenutno korisničko ime i ulogu. Refresh token obrisanog korisnika daje 401
    (kao i token neaktivnog korisnika), a ne 500.
    """

    token_class = UserClaimsRefreshToken

    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except get_user_model().DoesNotExist as e:
            raise AuthenticationFailed(self.error_messages['no_active_account'], 'no_active_account') from e


class MyTokenRefreshView(TokenRefreshView):
    serializer_class = MyTokenRefreshSerializer
    throttle_scope = 'token_refresh'


class MyTokenBlacklistView(TokenBlacklistView):
    """Odjava: refresh token se stavlja na crnu listu."""

    throttle_scope = 'token_refresh'


def blacklist_refresh_tokens(user):
    """Poništava sve refresh tokene korisnika (već izdati access tokeni važe do isteka)."""
    tokens = OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True)
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=token) for token in tokens], ignore_conflicts=True
    )


class UserViewSet(
    QueryParamsMixin,
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Korisnici: registracija (bez prijave), lista REGULAR korisnika (ADMIN), sopstveni nalog (REGULAR)
    ili bilo koji nalog (ADMIN), izmena i promena sopstvene lozinke.
    """

    query_serializer_classes = {'list': UserListQuerySerializer}
    #* ScopedRateThrottle čita throttle_scope sa view-a; ograničavaju se registracija i promena lozinke
    THROTTLE_SCOPES = {'create': 'register', 'password': 'password'}

    @property
    def throttle_scope(self):
        return self.THROTTLE_SCOPES.get(self.action)

    def get_permissions(self):
        if self.action == 'create':
            return [AllowAny()]
        if self.action == 'list':
            return [IsAdminRole()]
        return super().get_permissions()

    def get_queryset(self):
        if is_schema_request(self):
            return User.objects.none()
        user = self.request.user
        if self.action == 'list':
            return selectors.filter_users(self.params)
        if self.action == 'password':
            #* Samo sopstvena lozinka (i za ADMIN-a); tuđi nalog -> 404
            return User.objects.filter(pk=user.pk)
        #* ADMIN vidi sve korisnike, REGULAR samo sebe (tuđi nalog -> 404)
        if user.role == User.Role.ADMIN:
            return User.objects.all()
        return User.objects.filter(pk=user.pk)

    def get_serializer_class(self):
        if self.action == 'create':
            return RegistrationSerializer
        if self.action == 'update':
            #* Administrator (de)aktivira druge naloge, ali ne i sopstveni (ne može sam sebe da zaključa)
            user = self.request.user
            if is_schema_request(self):
                return UserUpdateSerializer
            if user.role == User.Role.ADMIN and str(self.kwargs.get('pk')) != str(user.pk):
                return AdminUserUpdateSerializer
            return UserUpdateSerializer
        if self.action == 'password':
            return PasswordChangeSerializer
        return UserSerializer

    @extend_schema(responses={201: UserSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=AdminUserUpdateSerializer,
        responses=UserSerializer,
        description="Izmena korisničkog imena i email-a; is_active menja samo ADMIN, i to za tuđi nalog.",
    )
    def update(self, request, *args, **kwargs):
        user = self.get_object()
        serializer = self.get_serializer(user, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(user).data)

    @extend_schema(responses=AuthTokensSerializer)
    @action(detail=True, methods=['put'], url_path='password', url_name='password')
    def password(self, request, pk=None):
        """Promena sopstvene lozinke uz trenutnu; poništava sve refresh tokene i vraća nov par."""
        user = self.get_object()
        serializer = self.get_serializer(data=request.data, context={**self.get_serializer_context(), 'user': user})
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user.set_password(serializer.validated_data['password'])
            user.save(update_fields=['password'])
            #* Promena lozinke odjavljuje sve druge sesije; tekuća dobija nov par tokena
            blacklist_refresh_tokens(user)
            refresh = MyTokenObtainPairSerializer.get_token(user)
        return Response({'refresh': str(refresh), 'access': str(refresh.access_token)})
