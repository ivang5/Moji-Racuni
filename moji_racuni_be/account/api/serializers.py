from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import translation
from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from account.email_verification import VerificationResult
from account.password_reset import get_user_for_reset
from account.models import User
from account.selectors import USER_SORT_COLUMNS, USER_STATUSES, email_taken
from moji_racuni_be.listing import sort_choices
from moji_racuni_be.query_params import QueryChoiceField, SearchField, SortField
from moji_racuni_be.serializers import SerbianMessagesMixin

USER_FIELDS = ['id', 'username', 'email', 'role', 'date_joined', 'is_active', 'emailVerified', 'pendingEmail']

#* Poruke Django validatora lozinke se vraćaju na srpskom (latinica), jer ih FE prikazuje korisniku
VALIDATION_LANGUAGE = 'sr-latn'

USERNAME_VALIDATORS = [
    UnicodeUsernameValidator(message="Korisničko ime može da sadrži samo slova, cifre i znakove @ . + - _"),
    #* Poređenje po collation-u baze: "Marko" i "marko" su isto korisničko ime (kao i pri prijavi)
    UniqueValidator(queryset=User.objects.all(), message="Korisničko ime je zauzeto."),
]


def _validate_new_password(password, user):
    with translation.override(VALIDATION_LANGUAGE):
        try:
            validate_password(password, user)
        except DjangoValidationError as e:
            raise serializers.ValidationError(list(e.messages)) from e
    return password


def _validate_unique_email(email, instance=None):
    if email_taken(email, exclude=instance):
        raise serializers.ValidationError("Korisnik sa ovom email adresom već postoji.")
    return email


class UserSerializer(serializers.ModelSerializer):
    """
    Prikaz korisnika (lista, detalji, odgovor na izmenu). pendingEmail: nova adresa koja čeka potvrdu
    (prazno kada izmena nije započeta).
    """

    class Meta:
        model = User
        fields = USER_FIELDS
        read_only_fields = USER_FIELDS


class RegistrationResultSerializer(UserSerializer):
    """Napravljen nalog; prijava je moguća tek posle potvrde email adrese."""

    verificationEmailSent = serializers.BooleanField(
        read_only=True, help_text="false: slanje linka nije uspelo, korisnik može da zatraži nov"
    )

    class Meta(UserSerializer.Meta):
        fields = [*USER_FIELDS, 'verificationEmailSent']
        read_only_fields = fields


class RegistrationSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """Registracija: klijent zadaje samo korisničko ime, email i lozinku."""

    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = [*USER_FIELDS, 'password']
        read_only_fields = ['id', 'role', 'date_joined', 'is_active', 'emailVerified', 'pendingEmail']
        extra_kwargs = {'username': {'validators': USERNAME_VALIDATORS}}

    def validate_email(self, value):
        return _validate_unique_email(value)

    def validate_password(self, value):
        #* Provera lozinke na nivou polja: greške lozinke se vraćaju zajedno sa greškama ostalih polja
        data = self.initial_data if hasattr(self.initial_data, 'get') else {}
        username, email = data.get('username'), data.get('email')
        user = User(username=username if isinstance(username, str) else '', email=email if isinstance(email, str) else '')
        return _validate_new_password(value, user)

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class UserUpdateSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """
    Izmena sopstvenih podataka. Korisničko ime se menja odmah, a nova email adresa se čuva kao
    pendingEmail i zamenjuje trenutnu tek kada se potvrdi linkom poslatim na nju. Trenutna adresa
    poništava započetu izmenu, a ista nova adresa ponovo šalje link.
    """

    email = serializers.EmailField(max_length=254)

    class Meta:
        model = User
        fields = ['username', 'email']
        extra_kwargs = {'username': {'validators': USERNAME_VALIDATORS}}

    def validate_email(self, value):
        return _validate_unique_email(value, self.instance)

    def requested_email(self):
        """Nova adresa koja traži potvrdu (posle is_valid), ili None kada se adresa ne menja."""
        email = self.validated_data['email']
        return None if email.lower() == self.instance.email.lower() else email

    def update(self, instance, validated_data):
        new_email = self.requested_email()
        if new_email is None:
            #* Ista adresa (moguće drugačija velika i mala slova) ne traži potvrdu
            instance.email = validated_data['email']
            instance.pendingEmail = ''
        else:
            instance.pendingEmail = new_email
        instance.username = validated_data['username']
        instance.save(update_fields=['username', 'email', 'pendingEmail'])
        return instance


class AdminUserUpdateSerializer(UserUpdateSerializer):
    """
    Izmena drugog korisnika od strane administratora: dodatno (de)aktivacija naloga. Administrator
    menja email odmah, bez potvrde (UI ga ne menja; šalje postojeću adresu uz is_active).
    """

    class Meta(UserUpdateSerializer.Meta):
        fields = [*UserUpdateSerializer.Meta.fields, 'is_active']
        extra_kwargs = {**UserUpdateSerializer.Meta.extra_kwargs, 'is_active': {'required': False}}

    def requested_email(self):
        return None

    def update(self, instance, validated_data):
        return serializers.ModelSerializer.update(self, instance, validated_data)


class PasswordChangeSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Promena sopstvene lozinke; user (trenutni korisnik) se prosleđuje kroz context."""

    currentPassword = serializers.CharField(write_only=True, trim_whitespace=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_currentPassword(self, value):
        if not self.context['user'].check_password(value):
            raise serializers.ValidationError("Trenutna lozinka nije ispravna.")
        return value

    def validate_password(self, value):
        return _validate_new_password(value, self.context['user'])


class AccountDeleteSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Brisanje sopstvenog naloga uz lozinku; user (trenutni korisnik) se prosleđuje kroz context."""

    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        if not self.context['user'].check_password(value):
            raise serializers.ValidationError("Lozinka nije ispravna.")
        return value


class EmailVerificationSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Potvrda email adrese: token iz linka poslatog email-om."""

    token = serializers.CharField(max_length=500, trim_whitespace=True)


class EmailVerificationResultSerializer(serializers.Serializer):
    """Potvrđena adresa; korisnik se zatim prijavljuje lozinkom."""

    username = serializers.CharField()
    email = serializers.EmailField()
    result = serializers.ChoiceField(choices=VerificationResult.choices)


class EmailVerificationResendSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Nov link za potvrdu: email adresa ili korisničko ime naloga (tačno jedno od dva)."""

    email = serializers.EmailField(max_length=254, required=False)
    username = serializers.CharField(max_length=150, required=False)

    def validate(self, attrs):
        if bool(attrs.get('email')) == bool(attrs.get('username')):
            raise serializers.ValidationError("Navedite email adresu ili korisničko ime.")
        return attrs


class PasswordResetSerializer(SerbianMessagesMixin, serializers.Serializer):
    """Zahtev za link za novu lozinku: email adresa naloga."""

    email = serializers.EmailField(max_length=254)


class PasswordResetCheckSerializer(SerbianMessagesMixin, serializers.Serializer):
    """
    Id naloga i token iz linka za novu lozinku. Posle validacije validated_data['user'] je nalog iz
    linka; neispravan ili istekao link daje TOKEN_INVALID ili TOKEN_EXPIRED. Context `lock`: red
    korisnika se zaključava do kraja transakcije.
    """

    uid = serializers.CharField(max_length=50, trim_whitespace=True)
    token = serializers.CharField(max_length=100, trim_whitespace=True)

    def validate(self, attrs):
        attrs['user'] = get_user_for_reset(attrs['uid'], attrs['token'], lock=self.context.get('lock', False))
        return attrs


class PasswordResetConfirmSerializer(PasswordResetCheckSerializer):
    """Nova lozinka uz id i token iz linka; ista pravila za lozinku kao pri registraciji."""

    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        #* Prvo link (lozinka se poredi sa podacima naloga iz linka), pa lozinka
        attrs = super().validate(attrs)
        try:
            _validate_new_password(attrs['password'], attrs['user'])
        except serializers.ValidationError as e:
            raise serializers.ValidationError({'password': e.detail}) from e
        return attrs


class PasswordResetResultSerializer(serializers.Serializer):
    """Nalog iz linka za novu lozinku; korisničko ime za prikaz i za prijavu novom lozinkom."""

    username = serializers.CharField()


class AuthTokensSerializer(serializers.Serializer):
    """Nov par JWT tokena."""

    access = serializers.CharField()
    refresh = serializers.CharField()


class UserListQuerySerializer(serializers.Serializer):
    """Query parametri liste korisnika (GET /api/users/); svi su opcioni."""

    q = SearchField(help_text="Korisničko ime ili email; ceo broj traži i id korisnika")
    status = QueryChoiceField(
        choices=list(USER_STATUSES), required=False, help_text="active: aktivni, blocked: blokirani nalozi"
    )
    sort = SortField(sort_choices(USER_SORT_COLUMNS), default="-date_joined")
