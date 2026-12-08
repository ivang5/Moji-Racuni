from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone

class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", 'Admin'
        REGULAR = "REGULAR", 'Regular'

    base_role = Role.REGULAR

    role = models.CharField(max_length=50, choices=Role.choices)
    #* Bez potvrđene adrese nalog ne dobija JWT (prijava i refresh)
    emailVerified = models.BooleanField(default=False)
    #* Prazno za naloge potvrđene pre nego što je potvrda uvedena
    emailVerifiedAt = models.DateTimeField(null=True, blank=True)
    #* Nova adresa sa Profila; zamenjuje email tek kada se potvrdi linkom poslatim na nju
    pendingEmail = models.EmailField(max_length=254, blank=True, default="")

    REQUIRED_FIELDS=["email"]

    def save(self, *args, **kwargs):
        if not self.pk:
            if self.is_superuser:
                self.role = User.Role.ADMIN
                #* Nalog iz createsuperuser pravi administrator servera, pa ne čeka potvrdu email-a
                if not self.emailVerified:
                    self.emailVerified = True
                    self.emailVerifiedAt = timezone.now()
            else:
                self.role = self.base_role
        return super().save(*args, **kwargs)

class Admin(User):

    base_role = User.Role.ADMIN

    class Meta:
        proxy = True
