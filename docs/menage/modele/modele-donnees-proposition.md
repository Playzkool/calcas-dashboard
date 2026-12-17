# Proposition de modèle de données — Module Ménage

> **Date** : 2026-08-14
> **Statut** : 🟡 proposition d'Hermes — **à valider avec Seba AVANT toute implémentation**
> **Voir aussi** : `../notes-code-menage-2026-08-14.md` (note de session), `../maquettes/index.md` (maquettes)

## 1. Vue d'ensemble

```
                    ┌──────────────┐
                    │  Family      │ ← regroupement foyer
                    │              │
                    └──────┬───────┘
                           │ 1
                           │
              ┌────────────┼─────────────┐
              │ N                        │
              ▼                          ▼
┌──────────────────────┐    ┌──────────────────────┐
│LegalRepresentative   │    │CleaningAssignment    │
│  (existant, +family) │    │  family + slot       │
└──────────┬───────────┘    └──────────┬───────────┘
           │ N                        │ N
           │                          │
           │       ┌──────────────┐   │
           │ M     │  Pupil       │   │
           └──────►│              │◄──┘
                   └──────────────┘
        via PupilLegalRepresentative (existant)


  ┌──────────────────────┐         ┌──────────────────────┐
  │ CleaningSlotType     │         │ CleaningCampaign     │
  │  "ménage", "lessive" │         │  2026-2027           │
  └──────────┬───────────┘         └──────────┬───────────┘
             │ 1                            │ 1
             ▼ N                            ▼ N
         ┌────────────────────────────┐
         │      CleaningSlot          │
         │  date + type + durée       │
         └────────────────────────────┘
```

## 2. Modèles proposés

### 2.1. `Family` (nouveau — pivot ménage)

```python
class Family(models.Model):
    """
    Regroupement de représentants légaux d'un même foyer.
    C'est l'unité de comptage pour le ménage.

    État du projet: pas en prod, mais on ne peut pas supposer 100% vide :
    on garde l'insertion via le workflow "famille d'abord" décrit dans la spec.
    """
    name = models.CharField(max_length=255, blank=True)  # "Famille Dupont" — auto-généré si vide
    is_single_parent = models.BooleanField(
        default=False,
        verbose_name="Famille monoparentale",
        help_text="Si vrai, les quotas ménage sont divisés par 2.",
    )
    notes = models.TextField(blank=True, verbose_name="Notes internes (équipe Ménage)")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Famille"
        verbose_name_plural = "Familles"

    def __str__(selfself):
        return self.name or f"Famille #{self.pk}"
```

### 2.2. Modification de `LegalRepresentative` (existant)

```python
# Modif APPORTÉE, pas réécriture — voir note de session §4
# AVANT : pas de family
# APRÈS : family devient optionnel pour ne PAS casser l'existant
#         (les legal_representatives actuelles n'ont pas de family)

class LegalRepresentative(models.Model):
    user = models.OneToOneField(User, ...)
    # ... tous les champs existants inchangés ...

    # ⚠️ NOUVEAU : nullable=True pour ne pas casser les comptes existants
    #              mais rendu obligatoire côté UI (admin + formulaire parent)
    family = models.ForeignKey(
        Family,
        on_delete=models.SET_NULL,   # NE PAS CASCADE : on perdrait le parent
        null=True,                    # tolère l'existant orphelin
        blank=True,
        related_name="legal_representatives",
        verbose_name="Famille",
    )
```

**⚠️ Décision à valider avec Seba** : la spec de juillet dit `null=False`. Mais l'app est déjà en prod avec des données de démo qui n'ont pas de Family. Choix proposés :
- **Option A** (recommandée) : `null=True` côté DB, mais `obligatoire` côté UI. Permet le bootstrap sans tout casser.
- **Option B** : script de migration `loaddata` qui crée une Family par défaut puis rattache tout. Plus propre mais bloque tant qu'il n'est pas passé.

### 2.3. `CleaningSlotType` (nouveau)

```python
class CleaningSlotType(models.Model):
    """
    Type de créneau ménage, paramétrable par l'Admin Django.

    Pas un `choices=[...]` : la table permet d'ajouter "goûter" plus tard
    sans toucher au code (cf. spec §6.1 question ouverte).
    """
    code = models.SlugField(unique=True)  # "menage", "lessive", "gouter"
    label = models.CharField(max_length=100)  # "Ménage (grand nettoyage)"
    icon = models.CharField(max_length=20, blank=True)  # emoji ou nom d'icône MUI
    color_hex = models.CharField(max_length=7, default="#5d4037")
    duration_hours = models.DecimalField(max_digits=4, decimal_places=1)
    quota_per_child_year = models.PositiveIntegerField(
        default=4,
        verbose_name="Quota par enfant et par an",
        help_text="Ex : ménage = 4 → 1 famille avec 2 enfants doit 8 ménages.",
    )
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Type de créneau ménage"
        verbose_name_plural = "Types de créneaux ménage"
        ordering = ["order", "label"]

    def __str__(self):
        return self.label

    # État initial à insérer dans une migration data :
    # ("menage", "Ménage (grand nettoyage)", "🧹", "#5d4037", 3, 4)
    # ("lessive", "Lessive",                  "🧺", "#2563eb", 1, 2)
```

### 2.4. `CleaningCampaign` (nouveau)

```python
class CleaningCampaign(models.Model):
    """
    Campagne annuelle (année scolaire) qui regroupe tous les créneaux
    et tous les assignments d'une même période.

    Permet l'archivage : 'ménage 2024-2025' reste consultable.
    """
    name = models.CharField(max_length=100, verbose_name="Nom (ex: 2026-2027)")
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Campagne ménage"
        verbose_name_plural = "Campagnes ménage"
        ordering = ["-start_date"]

    def __str__(self):
        return self.name
```

### 2.5. `CleaningSlot` (nouveau)

```python
class CleaningSlot(models.Model):
    """
    Un créneau DATÉ dans une campagne. C'est la donnée importée depuis
    le .ods. Ne porte aucune affectation — l'affectation est dans
    FamilyCleaningAssignment pour pouvoir en avoir plusieurs (cas rare:
    co-affectation si gros créneau).
    """
    campaign = models.ForeignKey(
        CleaningCampaign,
        on_delete=models.CASCADE,
        related_name="slots",
    )
    slot_type = models.ForeignKey(
        CleaningSlotType,
        on_delete=models.PROTECT,  # pas de suppression si des créneaux existent
        related_name="slots",
    )
    date = models.DateField()
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        verbose_name = "Créneau ménage"
        verbose_name_plural = "Créneaux ménage"
        # Un seul créneau de chaque type par jour (sauf si plusieurs types
        # peuvent coexister dans la même journée — ce qui est notre cas)
        constraints = [
            models.UniqueConstraint(
                fields=["campaign", "slot_type", "date"],
                name="unique_slot_per_day_per_type",
            ),
        ]
        ordering = ["date", "start_time"]
```

### 2.6. `FamilyCleaningAssignment` (nouveau — cœur métier)

```python
class FamilyCleaningAssignment(models.Model):
    """
    Affectation d'un créneau à une famille.
    C'est la SEULE source de vérité pour le solde.
    On NE STOCKE PAS de "solde" pré-calculé — il est calculé à la volée.
    """

    class Status(models.TextChoices):
        ASSIGNED = "assigned", "Affecté"
        CONFIRMED = "confirmed", "Confirmé"
        COMPLETED = "completed", "Réalisé"
        SWAPPED = "swapped", "Échangé"
        CANCELLED = "cancelled", "Annulé"

    family = models.ForeignKey(Family, on_delete=models.CASCADE, related_name="assignments")
    slot = models.ForeignKey(CleaningSlot, on_delete=models.CASCADE, related_name="assignments")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ASSIGNED)
    assigned_at = models.DateTimeField(auto_now_add=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    swap_request = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL,
        related_name="swap_pair",
        help_text="Lien vers l'assignment avec lequel on échange.",
    )
    notes = models.TextField(blank=True)

    class Meta:
        verbose_name = "Affectation ménage"
        verbose_name_plural = "Affectations ménage"
        constraints = [
            models.UniqueConstraint(
                fields=["slot"],  # 1 famille par créneau (par défaut)
                name="unique_family_per_slot",
            ),
        ]
        ordering = ["slot__date"]

    def clean(self):
        # Pas d'auto-affectation : une famille ne peut pas avoir 2 créneaux
        # au statut CONFIRMED+COMPLETED dans la même semaine (optionnel).
        # Hook à confirmer avec l'équipe Ménage.
        pass
```

## 3. Endpoints REST proposés (à ajouter dans `rest_api/urls.py`)

```
GET    /api/cleaning/campaigns/                       # liste (équipe Ménage)
GET    /api/cleaning/campaigns/active/                 # campagne courante
GET    /api/cleaning/slots/?campaign=<id>&type=<id>    # créneaux d'une campagne
POST   /api/cleaning/slots/import/                     # upload .ods
GET    /api/cleaning/families/                         # 47 familles + soldes
GET    /api/cleaning/families/<id>/assignments/        # historique famille
POST   /api/cleaning/assignments/                      # affecter (équipe Ménage)
PATCH  /api/cleaning/assignments/<id>/                 # modifier / confirmer / échanger
POST   /api/cleaning/assignments/run-allocation/       # lancer répartition auto
GET    /api/cleaning/me/                               # créneaux de la famille du user connecté
POST   /api/cleaning/me/<id>/request-swap/             # parent demande échange
PATCH  /api/cleaning/me/<id>/confirm/                  # parent confirme venue

GET    /api/cleaning/types/                            # types de créneaux (pour UI)
```

## 4. Calculs dérivés (pas de stockage des soldes)

```python
# Vue Python (pas de Model) — calcul à la volée dans le serializer
def family_balance(family, campaign):
    assignments = family.assignments.filter(slot__campaign=campaign)
    completed = assignments.filter(status=COMPLETED).count()
    expected = family.expected_quota(campaign)  # = somme quota_type × nb_enfants ÷ 2 si mono-parent
    return {
        "expected": expected,
        "completed": completed,
        "pending": assignments.filter(status__in=[ASSIGNED, CONFIRMED]).count(),
        "remaining": max(0, expected - completed),
    }
```

## 5. Ce que je ne fais PAS dans cette proposition

- ❌ Je ne propose pas de modèle `CleaningSlotException` (cas où un créneau est annulé pour cause de fermeture d'école). À discuter si ça émerge.
- ❌ Je ne propose pas de modèle `CleaningMessage` / notifications. Une intégration email native suffit (templates Django, cf. ce qui existe déjà).
- ❌ Je ne propose pas de modèle `FamilySwapRequest` séparé. Le champ `swap_request` sur `FamilyCleaningAssignment` suffit pour la v1.

## 6. Points à trancher avec Seba AVANT de coder

1. **`LegalRepresentative.family` null=True ou null=False** ? (cf. §2.2)
2. **La règle « pas plus de 2 créneaux / semaine / famille »** — on l'implémente au niveau BDD (`CHECK` ou trigger) ou juste dans la logique de répartition ? La maquette Paramètres la coche par défaut.
3. **Le swap entre familles** : workflow en 2 temps (validation admin obligatoire) ou auto-accept si les 2 parents valident ?
4. **Le « goûter »** arrive quand ? V1 ou V2 ? Impacte l'algo de répartition.

---

*Document rédigé par Hermes le 2026-08-14. Propositions de modèle, pas d'engagement technique. Tout patch de Seba bienvenue — la skill `notes-session` nous ramènera au bon endroit à la prochaine session.*


---

## 7. Mises à jour v3.0 (2026-12-16) — retours équipe Ménage

> Le reste du document décrit la proposition initiale (v1). Les décisions v2/v3 ci-dessous priment.

### 7.1. Champs ajoutés sur `Family`

```python
class Family(models.Model):
    # ... champs v1/v2 inchangés ...

    # Quotas personnalisés (override du quota global ; None = utiliser le quota global)
    quota_menage_override = models.PositiveIntegerField(
        null=True, blank=True, verbose_name="Quota ménage personnalisé / an",
    )
    quota_lessive_override = models.PositiveIntegerField(
        null=True, blank=True, verbose_name="Quota lessive personnalisé / an",
    )

    # Notification automatique désactivable famille par famille
    notifications_enabled = models.BooleanField(
        default=True, verbose_name="Notifications automatiques activées",
    )
```

### 7.2. Réglages globaux (singleton)

```python
class CleaningSettings(models.Model):
    """Réglages uniques du module Ménage (Admin Django)."""
    quota_menage_biparental = models.PositiveIntegerField(default=8)
    quota_menage_monoparental = models.PositiveIntegerField(default=4)
    quota_lessive_biparental = models.PositiveIntegerField(default=4)
    quota_lessive_monoparental = models.PositiveIntegerField(default=2)
    notify_families_enabled = models.BooleanField(default=True)
    notify_team_saturday_enabled = models.BooleanField(default=True)
```

**Quota effectif d'une famille** = override de la famille s'il existe, sinon quota global selon (type × biparentale/monoparentale).

### 7.3. Notifications

| Notification | Destinataire | Quand |
|---|---|---|
| Rappel avant créneau | Famille (si `notifications_enabled` et `notify_families_enabled`) | avant chaque créneau |
| Alerte samedi | Équipe Ménage | chaque samedi, si des créneaux ménage/lessive ne sont pas planifiés dans les **2 prochaines semaines** |

Implémentation : commande de gestion Django (ex. `notify_unplanned_slots`) planifiée le samedi + rappels familles. Les toggles sont dans Paramètres (écran 06) et sur le Détail famille (écran 07) / Mon ménage (écran 02).

### 7.4. Endpoints ajoutés

```
GET    /api/cleaning/families/<id>/                      # Détail famille (écran 07)
PATCH  /api/cleaning/families/<id>/                      # quotas override + notifications_enabled
PATCH  /api/cleaning/me/preferences/                     # activer/désactiver les notifications (parent)
```

### 7.5. Rappels v2 toujours valables

- Quotas = **4 champs directs** (pas de `quota_per_child_year` ni de calcul par enfants).
- **Pas de swap / échange en ligne**, pas de validation parent (« affecté = validé »).
- Goûter : hors V1.
- Algorithme : « tour à tour par famille », **jamais** sur les créneaux passés ; lancé en **janvier** (au 1ᵉʳ janvier tous les créneaux sont censés être affectés ; on ignore les familles ayant atteint leur quota, on attribue les dates restantes à celles qui ont encore des jours à faire).
