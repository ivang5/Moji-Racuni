from django.contrib.auth import get_user_model
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from account import selectors
from account.deletion import delete_account
from account.email_verification import (
    EmailNotVerified,
    EmailUnavailable,
    resend_verification_email,
    send_verification_email,
    verify_email,
)
from account.models import User
from account.password_reset import request_password_reset, reset_password
from account.sessions import blacklist_refresh_tokens
from moji_racuni_be.permissions import IsAdminRole, IsRegularRole
from moji_racuni_be.query_params import QueryParamsMixin, is_schema_request
from .serializers import (
    AccountDeleteSerializer,
    AdminUserUpdateSerializer,
    AuthTokensSerializer,
    EmailVerificationResendSerializer,
    EmailVerificationResultSerializer,
    EmailVerificationSerializer,
    PasswordChangeSerializer,
    PasswordResetCheckSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetResultSerializer,
    PasswordResetSerializer,
    RegistrationResultSerializer,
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

    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except AuthenticationFailed:
            #* self.user postoji samo uz tačno ime i lozinku (authenticate vraća None i za blokiran nalog),
            #* pa nepotvrđenu adresu vidi samo vlasnik lozinke; ostali dobijaju istu poruku kao za pogrešnu
            user = getattr(self, 'user', None)
            if user is not None and user.is_active and not user.emailVerified:
                raise EmailNotVerified() from None
            raise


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


class EmailVerificationView(generics.GenericAPIView):
    """Potvrda email adrese linkom iz email-a (bez prijave; ne prijavljuje korisnika)."""

    serializer_class = EmailVerificationSerializer
    permission_classes = [AllowAny]
    #* Link se otvara i kada je u browser-u istekla sesija, pa se token sesije ne čita
    authentication_classes = []
    throttle_scope = 'email_verify'

    @extend_schema(responses=EmailVerificationResultSerializer)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, result = verify_email(serializer.validated_data['token'])
        data = {'username': user.username, 'email': user.email, 'result': result.value}
        return Response(EmailVerificationResultSerializer(data).data)


class EmailVerificationResendView(generics.GenericAPIView):
    """
    Nov link za potvrdu nepotvrđene adrese. Odgovor je uvek 204, bez obzira da li nalog postoji,
    pa ne otkriva registrovane adrese ni korisnička imena.
    """

    serializer_class = EmailVerificationResendSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'email_resend'

    @extend_schema(responses={204: None})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        resend_verification_email(**serializer.validated_data)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetView(generics.GenericAPIView):
    """
    Link za novu lozinku na email adresu naloga (zaboravljena lozinka). Odgovor je uvek 204, bez obzira
    da li nalog postoji, pa ne otkriva registrovane adrese. Blokiran nalog ne dobija link.
    """

    serializer_class = PasswordResetSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset'

    @extend_schema(responses={204: None})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request_password_reset(serializer.validated_data['email'])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetCheckView(generics.GenericAPIView):
    """
    Provera linka za novu lozinku pre unosa lozinke (link ostaje važeći). Greške: TOKEN_INVALID
    (neispravan ili iskorišćen link) i TOKEN_EXPIRED (400).
    """

    serializer_class = PasswordResetCheckSerializer
    permission_classes = [AllowAny]
    #* Link se otvara i kada je u browser-u istekla sesija, pa se token sesije ne čita
    authentication_classes = []
    throttle_scope = 'password_reset_confirm'

    @extend_schema(responses=PasswordResetResultSerializer)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(PasswordResetResultSerializer(serializer.validated_data['user']).data)


class PasswordResetConfirmView(generics.GenericAPIView):
    """
    Nova lozinka uz link iz email-a. Odjavljuje sve sesije naloga i potvrđuje email adresu; ne
    prijavljuje korisnika. Greške: TOKEN_INVALID, TOKEN_EXPIRED i greške polja password (400).
    """

    serializer_class = PasswordResetConfirmSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset_confirm'

    @extend_schema(responses=PasswordResetResultSerializer)
    def post(self, request):
        with transaction.atomic():
            serializer = self.get_serializer(
                data=request.data, context={**self.get_serializer_context(), 'lock': True}
            )
            serializer.is_valid(raise_exception=True)
            user = serializer.validated_data['user']
            reset_password(user, serializer.validated_data['password'])
        return Response(PasswordResetResultSerializer(user).data)


class EmailChangeThrottle(UserRateThrottle):
    """Izmena email-a na Profilu šalje link na adresu po izboru korisnika, pa je broj izmena ograničen."""

    scope = 'email_change'


class UserViewSet(
    QueryParamsMixin,
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Korisnici: registracija (bez prijave), lista REGULAR korisnika (ADMIN), sopstveni nalog (REGULAR)
    ili bilo koji nalog (ADMIN), izmena, promena sopstvene lozinke i brisanje sopstvenog naloga (REGULAR).
    """

    query_serializer_classes = {'list': UserListQuerySerializer}
    #* ScopedRateThrottle čita throttle_scope sa view-a; ograničavaju se registracija, promena lozinke
    #* i brisanje naloga (provera lozinke)
    THROTTLE_SCOPES = {'create': 'register', 'password': 'password', 'delete_account': 'account_delete'}

    @property
    def throttle_scope(self):
        return self.THROTTLE_SCOPES.get(self.action)

    def get_permissions(self):
        if self.action == 'create':
            return [AllowAny()]
        if self.action == 'list':
            return [IsAdminRole()]
        if self.action == 'delete_account':
            #* ADMIN ne briše sopstveni nalog kroz API (da ne ostane bez administratora)
            return [IsRegularRole()]
        return super().get_permissions()

    def get_queryset(self):
        if is_schema_request(self):
            return User.objects.none()
        user = self.request.user
        if self.action == 'list':
            return selectors.filter_users(self.params)
        if self.action in ('password', 'delete_account'):
            #* Samo sopstveni nalog (lozinka i za ADMIN-a); tuđi nalog -> 404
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
        if self.action == 'delete_account':
            return AccountDeleteSerializer
        return UserSerializer

    @extend_schema(
        responses={201: RegistrationResultSerializer},
        description="Pravi nalog sa nepotvrđenom email adresom i šalje link za potvrdu; prijava je moguća tek posle potvrde.",
    )
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        #* Neuspelo slanje ne obara registraciju: korisnik traži nov link (EmailVerificationResendView)
        user.verificationEmailSent = send_verification_email(user)
        return Response(RegistrationResultSerializer(user).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=AdminUserUpdateSerializer,
        responses=UserSerializer,
        description=(
            "Izmena korisničkog imena i email-a; is_active menja samo ADMIN, i to za tuđi nalog. Nova "
            "adresa sopstvenog naloga čeka potvrdu (pendingEmail) i zamenjuje trenutnu tek posle potvrde."
        ),
    )
    def update(self, request, *args, **kwargs):
        user = self.get_object()
        serializer = self.get_serializer(user, data=request.data)
        serializer.is_valid(raise_exception=True)
        new_email = serializer.requested_email()
        if new_email is not None:
            throttle = EmailChangeThrottle()
            if not throttle.allow_request(request, self):
                self.throttled(request, throttle.wait())
        with transaction.atomic():
            serializer.save()
            #* Ako link ne može da se pošalje, izmena se ne čuva (korisnik bi čekao email koji ne stiže)
            if new_email is not None and not send_verification_email(user, new_email):
                raise EmailUnavailable()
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

    @extend_schema(responses={204: None})
    @action(detail=True, methods=['post'], url_path='delete', url_name='delete')
    def delete_account(self, request, pk=None):
        """
        Brisanje sopstvenog naloga uz lozinku (samo REGULAR): nalog, računi sa stavkama, prijave i
        lični tipovi preduzeća. Preduzeća i prodajna mesta ostaju; tokeni naloga prestaju da važe.
        """
        user = self.get_object()
        serializer = self.get_serializer(data=request.data, context={**self.get_serializer_context(), 'user': user})
        serializer.is_valid(raise_exception=True)
        delete_account(user)
        return Response(status=status.HTTP_204_NO_CONTENT)
