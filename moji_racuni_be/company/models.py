from django.core.validators import MaxValueValidator
from django.db import models

from account.models import User


class CompanyType(models.Model):
    """Lični tip preduzeća (npr. "Market"); svaki korisnik ima svoje tipove."""

    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    user = models.ForeignKey(User, db_column='user', on_delete=models.CASCADE, null=False)

    class Meta:
        ordering = ['id']
        constraints = [
            #* Poređenje po collation-u baze: "Market" i "market" su isti naziv
            models.UniqueConstraint(fields=['user', 'name'], name='companytype_unique_user_name'),
        ]

    def __str__(self):
        return self.name


class Company(models.Model):
    tin = models.PositiveIntegerField(primary_key=True, validators=[MaxValueValidator(999999999)])
    name = models.CharField(max_length=150)
    type = models.ManyToManyField(CompanyType, blank=True)
    image = models.ImageField(upload_to='images', null=True)

    def __str__(self):
        return f"{self.name} ({self.tin})"


class CompanyUnit(models.Model):
    name = models.CharField(max_length=150)
    address = models.CharField(max_length=70)
    place = models.CharField(max_length=60)
    municipality = models.CharField(max_length=60)
    category = models.CharField(max_length=50)
    company = models.ForeignKey(Company, db_column='company', on_delete=models.SET_NULL, null=True)

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.name}, {self.address}"
