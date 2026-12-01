from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models.functions import Lower
from django.utils import translation
from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from account.models import User
from account.selectors import USER_SORT_COLUMNS, USER_STATUSES
from moji_racuni_be.listing import sort_choices
from moji_racuni_be.query_params import QueryChoiceField, SearchField, SortField
from moji_racuni_be.serializers import SerbianMessagesMixin

USER_FIELDS = ['id', 'username', 'email', 'role', 'date_joined', 'is_active']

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
    #* Email je jedinstven bez obzira na velika i mala slova; LOWER() to obezbeđuje nezavisno od collation-a kolone
    users = User.objects.annotate(email_lower=Lower('email')).filter(email_lower=email.lower())
    if instance is not None:
        users = users.exclude(pk=instance.pk)
    if users.exists():
        raise serializers.ValidationError("Korisnik sa ovom email adresom već postoji.")
    return email


class UserSerializer(serializers.ModelSerializer):
    """Prikaz korisnika (lista, detalji, odgovori na registraciju i izmenu)."""

    class Meta:
        model = User
        fields = USER_FIELDS
        read_only_fields = USER_FIELDS


class RegistrationSerializer(SerbianMessagesMixin, serializers.ModelSerializer):
    """Registracija: klijent zadaje samo korisničko ime, email i lozinku."""

    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = [*USER_FIELDS, 'password']
        read_only_fields = ['id', 'role', 'date_joined', 'is_active']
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
    """Izmena sopstvenih podataka (korisničko ime i email)."""

    email = serializers.EmailField(max_length=254)

    class Meta:
        model = User
        fields = ['username', 'email']
        extra_kwargs = {'username': {'validators': USERNAME_VALIDATORS}}

    def validate_email(self, value):
        return _validate_unique_email(value, self.instance)


class AdminUserUpdateSerializer(UserUpdateSerializer):
    """Izmena drugog korisnika od strane administratora: dodatno (de)aktivacija naloga."""

    class Meta(UserUpdateSerializer.Meta):
        fields = [*UserUpdateSerializer.Meta.fields, 'is_active']
        extra_kwargs = {**UserUpdateSerializer.Meta.extra_kwargs, 'is_active': {'required': False}}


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
