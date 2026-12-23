from datetime import date

from django.db import models

from registration.models import LegalRepresentative


class CleaningSettings(models.Model):
    """Paramètres globaux du module Ménage (singleton, pk=1)."""

    quota_menage = models.PositiveIntegerField(
        default=8, verbose_name="Quota ménage annuel"
    )
    quota_lessive = models.PositiveIntegerField(
        default=4, verbose_name="Quota lessive annuel"
    )

    class Meta:
        app_label = "cleaning"
        verbose_name = "Paramètres du ménage"
        verbose_name_plural = "Paramètres du ménage"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Paramètres du ménage"


class CleaningSlotType(models.Model):
    """Type de créneau : ménage (avec binôme possible) ou lessive."""

    CODE_MENAGE = "menage"
    CODE_LESSIVE = "lessive"

    CODE_CHOICES = [
        (CODE_MENAGE, "Ménage"),
        (CODE_LESSIVE, "Lessive"),
    ]

    code = models.CharField(
        max_length=20,
        unique=True,
        choices=CODE_CHOICES,
        verbose_name="Code",
    )
    label = models.CharField(max_length=100, verbose_name="Libellé")
    allows_binome = models.BooleanField(
        default=False,
        verbose_name="Autorise le binôme",
    )

    class Meta:
        app_label = "cleaning"
        verbose_name = "Type de créneau"
        verbose_name_plural = "Types de créneaux"
        ordering = ("id",)

    def __str__(self):
        return self.label


class Family(models.Model):
    """Famille regroupant des représentants légaux (parents)."""

    name = models.CharField(max_length=200, verbose_name="Nom")
    quota_menage_override = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Quota ménage personnalisé",
    )
    quota_lessive_override = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Quota lessive personnalisé",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    class Meta:
        app_label = "cleaning"
        verbose_name = "Famille"
        verbose_name_plural = "Familles"
        ordering = ("name", "id")

    def __str__(self):
        return self.name

    @property
    def is_single_parent(self):
        """Déduit : une famille avec un seul représentant légal est monoparentale."""
        return self.members.count() == 1

    @property
    def member_count(self):
        return self.members.count()


class FamilyMember(models.Model):
    """Rattachement d'un représentant légal à une famille."""

    family = models.ForeignKey(
        Family,
        on_delete=models.CASCADE,
        related_name="members",
        verbose_name="Famille",
    )
    legal_representative = models.OneToOneField(
        "registration.LegalRepresentative",
        on_delete=models.CASCADE,
        related_name="family_member",
        verbose_name="Représentant légal",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    class Meta:
        app_label = "cleaning"
        verbose_name = "Membre de famille"
        verbose_name_plural = "Membres de famille"
        ordering = ("family__name", "id")

    def __str__(self):
        return f"{self.legal_representative} → {self.family}"


class CleaningCampaign(models.Model):
    """Campagne de ménage (ex. '2026-2027')."""

    name = models.CharField(max_length=100, unique=True, verbose_name="Nom")
    start_date = models.DateField(verbose_name="Date de début")
    end_date = models.DateField(verbose_name="Date de fin")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    class Meta:
        app_label = "cleaning"
        verbose_name = "Campagne de ménage"
        verbose_name_plural = "Campagnes de ménage"
        ordering = ("-start_date", "id")

    def __str__(self):
        return self.name

    @property
    def is_active(self):
        today = date.today()
        return self.start_date <= today <= self.end_date


class CleaningSlot(models.Model):
    """Créneau de ménage ou de lessive pour une date donnée."""

    campaign = models.ForeignKey(
        CleaningCampaign,
        on_delete=models.CASCADE,
        related_name="slots",
        verbose_name="Campagne",
    )
    date = models.DateField(verbose_name="Date")
    slot_type = models.ForeignKey(
        CleaningSlotType,
        on_delete=models.PROTECT,
        related_name="slots",
        verbose_name="Type",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    class Meta:
        app_label = "cleaning"
        verbose_name = "Créneau"
        verbose_name_plural = "Créneaux"
        ordering = ("date", "slot_type__code", "id")
        constraints = [
            models.UniqueConstraint(
                fields=["campaign", "date", "slot_type"],
                name="unique_cleaning_slot_campaign_date_type",
            ),
        ]

    def __str__(self):
        return f"{self.slot_type.label} — {self.date.strftime('%d/%m/%Y')}"

    @property
    def is_past(self):
        return self.date < date.today()

    @property
    def status(self):
        """Statut calculé : 'a_affecter', 'affecte' ou 'realise'."""
        if not self.assignments.exists():
            return "a_affecter"
        if self.date < date.today():
            return "realise"
        return "affecte"


class FamilyCleaningAssignment(models.Model):
    """Affectation d'une famille à un créneau, avec sa part (1.0 ou 0.5)."""

    slot = models.ForeignKey(
        CleaningSlot,
        on_delete=models.CASCADE,
        related_name="assignments",
        verbose_name="Créneau",
    )
    family = models.ForeignKey(
        Family,
        on_delete=models.CASCADE,
        related_name="assignments",
        verbose_name="Famille",
    )
    share = models.DecimalField(
        max_digits=3,
        decimal_places=1,
        default=1.0,
        verbose_name="Part",
        help_text="1.0 = créneau complet, 0.5 = demi-créneau (binôme).",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    class Meta:
        app_label = "cleaning"
        verbose_name = "Affectation"
        verbose_name_plural = "Affectations"
        ordering = ("slot__date", "id")
        constraints = [
            models.UniqueConstraint(
                fields=["slot", "family"],
                name="unique_family_cleaning_assignment_slot_family",
            ),
        ]

    def __str__(self):
        return f"{self.family} → {self.slot} ({self.share})"
