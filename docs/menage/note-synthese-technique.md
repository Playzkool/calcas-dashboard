# Note de synthèse technique — Module Ménage

> **Destinataire :** développeur / agent de développement (Hermes ou futur dev)
> **Version** : 3.0 — Date : 2026-12-16
> **Projet parent :** `calcas-dashboard` — Calandreta de Castanet (Tolosan)
> **Statut :** retours équipe Ménage intégrés (spec v3), **pas en production**, aucune donnée réelle.

---

## Sommaire

1. [Stack technique](#1-stack-technique-)
2. [Parties prenantes techniques](#2-parties-prenantes-techniques-)
3. [Modèles Django proposés](#3-modèles-django-proposés-)
4. [API REST à créer](#4-api-rest-à-créer-)
5. [Routes React à ajouter](#5-routes-react-à-ajouter-)
6. [Commandes Django utiles](#6-commandes-django-utiles-)
7. [Décisions actées vs décisions restantes](#7-décisions-actées-vs-décisions-restantes-)
8. [Liens utiles](#8-liens-utiles-)

---

## 1. Stack technique

| Couche | Technologie | État |
|---|---|---|
| Backend | Django + DRF (réutilise l'existant de `calcas-dashboard`) | ✅ Acté |
| Frontend | React + TypeScript + Vite + MUI 7.x (réutilise l'existant) | ✅ Acté — hérité du module Inscriptions |
| BDD | PostgreSQL 16-alpine (Docker) | ✅ déjà en place |
| Cache | Redis 7-alpine | ✅ déjà en place (rate-limit) |
| Reverse-proxy | nginx (servant le frontend buildé) | ✅ déjà en place |
| Authentification | Django `User` + authentification par session | ✅ déjà en place, partagée avec Inscriptions |

> **Note :** ce module ne nécessite pas de nouvelle dépendance majeure. Tout est réutilisé depuis `calcas-dashboard`.

---

## 2. Parties prenantes techniques

| Acteur | Rôle technique | Permissions Django attendues |
|---|---|---|
| **Représentant légal** (Parent) | Utilisateur Django `User` lié à un `LegalRepresentative`. Voit uniquement les créneaux de SA famille. | `is_authenticated` (login obligatoire). Aucune permission spéciale. |
| **Équipe Ménage** | Groupe Django `menage_team` (à créer). Accès à toutes les vues Ménage : tableau de bord, calendrier, familles, import. | `menage_team` membership. |
| **Équipe Pédagogique** | Groupe Django `pedagogical_team` (existe dans Inscriptions). Accès à la création de familles. | `pedagogical_team` membership. |
| **Admin Django** | Super-utilisateur Django. Accès à toute l'admin et aux Paramètres Ménage. | `is_superuser = True`. |

> **Décision à prendre :** faut-il un modèle `MénageRole` ou se contenter des groupes Django ? Les deux marchent, mais un modèle dédié permettrait de stocker des champs spécifiques au rôle (date d'arrivée dans l'équipe, tutorat, etc.). Pour la V1, **un groupe Django suffit**.

---

## 3. Modèles Django proposés

> Document complet dans `modele/modele-donnees-proposition.md`. Voici un résumé opérationnel.

### 3.1. Modifications de `LegalRepresentative` (existant)

```python
class LegalRepresentative(models.Model):
    user = models.OneToOneField(User, ...)
    # ... tous les champs existants inchangés ...

    # ⚠️ NOUVEAU champ : nullable pour ne PAS casser les comptes parents existants
    family = models.ForeignKey(
        Family,
        on_delete=models.SET_NULL,        # NE PAS CASCADE : sinon on perd le parent
        null=True,                         # tolère l'existant orphelin
        blank=True,
        related_name="legal_representatives",
        verbose_name="Famille",
    )
```

**⚠️ Décision à valider** : la spec initiale disait `null=False`, mais l'app existe déjà avec des comptes parents sans famille. Pour ne pas casser la démo, on part sur `null=True` côté DB et `obligatoire` côté UI.

### 3.2. Nouveau modèle `Family`

```python
class Family(models.Model):
    """Regroupe les représentants légaux d'un même foyer."""
    name = models.CharField(max_length=255, blank=True)  # "Famille Dupont"
    is_single_parent = models.BooleanField(
        default=False,
        verbose_name="Famille monoparentale",
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Famille"
        verbose_name_plural = "Familles"
```

### 3.3. Nouveau modèle `CleaningSlotType`

```python
class CleaningSlotType(models.Model):
    code = models.SlugField(unique=True)              # "menage", "lessive"
    label = models.CharField(max_length=100)          # "Ménage (grand nettoyage)"
    icon = models.CharField(max_length=20, blank=True)
    color_hex = models.CharField(max_length=7, default="#1976d2")
    duration_hours = models.DecimalField(max_digits=4, decimal_places=1)
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)
```

**État initial** à charger dans une migration data :

| code | label | color | duration_hours | order |
|---|---|---|---|---|
| `menage` | Ménage (grand nettoyage) | `#1976d2` | 3 | 1 |
| `lessive` | Lessive | `#00838f` | 1 | 2 |

### 3.4. Nouveau modèle `CleaningCampaign`

```python
class CleaningCampaign(models.Model):
    name = models.CharField(max_length=100)            # "2026-2027"
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=False)
```

### 3.5. Nouveau modèle `CleaningSlot`

```python
class CleaningSlot(models.Model):
    campaign = models.ForeignKey(CleaningCampaign, on_delete=models.CASCADE, related_name="slots")
    slot_type = models.ForeignKey(CleaningSlotType, on_delete=models.PROTECT, related_name="slots")
    date = models.DateField()
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["campaign", "slot_type", "date"],
                name="unique_slot_per_day_per_type",
            ),
        ]
```

### 3.6. Nouveau modèle `FamilyCleaningAssignment` (cœur métier)

```python
class FamilyCleaningAssignment(models.Model):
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
    swap_request = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="swap_pair")
    notes = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["slot"], name="unique_family_per_slot"),
        ]
```

> **Calculs dérivés (pas de stockage des soldes)** : le solde famille (réalisés / attendus) est calculé à la volée en comptant les assignments. Pas de table `FamilyCleaningBalance` séparée. Single source of truth = `FamilyCleaningAssignment`.

---

## 4. API REST à créer

À ajouter dans `rest_api/urls.py` :

```
GET    /api/cleaning/campaigns/                       # liste des campagnes
GET    /api/cleaning/campaigns/active/                 # campagne courante
GET    /api/cleaning/slots/?campaign=<id>&type=<id>    # créneaux d'une campagne
POST   /api/cleaning/slots/import/                     # upload .ods (multipart)
GET    /api/cleaning/families/                         # 47 familles + soldes calculés
GET    /api/cleaning/families/<id>/                    # détail famille (écran 07)
PATCH  /api/cleaning/families/<id>/                    # quotas override + notifications_enabled
GET    /api/cleaning/families/<id>/assignments/        # créneaux de la famille
POST   /api/cleaning/assignments/                      # affecter (équipe Ménage)
PATCH  /api/cleaning/assignments/<id>/                 # modifier / confirmer / marquer réalisé
DELETE /api/cleaning/assignments/<id>/                 # supprimer une affectation (correction)
POST   /api/cleaning/assignments/run-allocation/       # lancer l'affectation automatique (janvier)

GET    /api/cleaning/types/                            # liste des types de créneaux
GET    /api/cleaning/me/                               # créneaux de la famille du user connecté (lecture)
PATCH  /api/cleaning/me/preferences/                   # activer/désactiver les notifications (parent)
```

---

## 5. Routes React à ajouter

Dans `apps_js/calcas-dashboard/src/components/layout.tsx`, ajouter les items de navigation adaptés selon le rôle (cf. spec fonctionnelle §2).

**Nouvelles pages :**
- `01-tableau-bord-equipe-menage.tsx` (rôle `menage_team`)
- `03-calendrier-creneaux.tsx`
- `04-familles.tsx`
- `05-import-creneaux.tsx`
- `06-parametres.tsx` (rôle `is_superuser`)
- `02-vue-parent.tsx` (rôle `legal_representative`)
- `07-detail-famille.tsx` (rôle `menage_team`)
- `08-tuto-menage.tsx` (rôle `legal_representative`)

**Modifications du `App.tsx` :** ajouter les 5 nouvelles pages dans `PAGE_COMPONENTS` et adapter la navigation latérale en fonction de `user.role`.

---

## 6. Commandes Django utiles

| Commande | Description |
|---|---|
| `python manage.py import_cleaning_slots <fichier.ods>` | Importe un `.ods` de jours d'ouverture. Crée les `CleaningSlot` ménage + lessive. |
| `python manage.py allocate_cleaning_slots <campaign_id> [--start-date] [--end-date]` | Lance la répartition automatique. |
| `python manage.py run_allocation` (alias de la précédente) | Raccourci sans paramètres (= campagne active, période par défaut). |
| `python manage.py seed_demo_cleaning_data` | Crée des familles de démo avec assignations si besoin. (à développer) |
| `python manage.py notify_unplanned_slots` | **Notification du samedi** : alerte l'équipe Ménage si des créneaux ménage/lessive ne sont pas planifiés dans les 2 prochaines semaines. |
| `python manage.py notify_families_reminders` | Rappel email aux familles (si `notifications_enabled`). |

Ces commandes seront dans une nouvelle app Django `cleaning/`.

---

## 7. Décisions actées vs décisions restantes

### ✅ Actées (voir `notes-code-menage-2026-08-14.md` §4 pour le détail)

- Stack = React + MUI, Django + DRF (réutilisation de l'existant)
- Types de créneaux V1 = **ménage + lessive** uniquement (goûter reporté en V2)
- Pas de gestion d'échange dans l'app (comm **par mail uniquement** — plus de WhatsApp pour l'équipe Ménage)
- Workflow « affecté = validé » : pas de bouton « je confirme »
- **Import .ods** : 1 feuille (jours d'ouverture), auto-génération ménage + lessive
- **Algorithme de répartition** : « Tour à tour par famille » avec période configurable
- **Quotas** : 4 champs directs (ménage/lessive × bi/mono) **+ quota personnalisé par famille**
- Créneaux **déjà passés** : jamais touchés par l'algorithme
- **Affectation automatique lancée en janvier** (au 1ᵉʳ janvier tous les créneaux sont censés être affectés)
- **Notification du samedi** à l'équipe Ménage (créneaux non planifiés dans les 2 prochaines semaines)
- Vue Parent : notifications désactivables, tuto ménage, responsive, plus d'onglet Historique

### ❓ Restantes

À clarifier avec l'équipe Ménage au prochain tour :

1. Quotas par défaut (8/4/4/2) — valeurs à valider avec le métier
2. Phrase incomplète du doc relu : « il ne faut affecter que les créneaux qui ont… » → lecture proposée : « qui n'ont pas encore été affectés »
3. Contenu du tuto ménage à valider

### 🔒 Plus tard

- Module goûter en V2
- Échanges en ligne entre familles (jamais ?)
- Module cantine, garderie...

---

## 8. Liens utiles

- **Repo** : `/home/hermes/.hermes/repos/calcas-dashboard/` · push origin `https://github.com/Playzkool/calcas-dashboard`
- **Branche à créer** (à confirmer) : `feature/cleaning-module`
- **Dossier projet** : `/home/hermes/Nextcloud/informatique/Calandreta/`
- **Specs fonctionnelles** (à envoyer à l'équipe Ménage) : `specifications-fonctionnelles-menage.md`
- **Maquettes HTML** : `maquettes/` (8 fichiers + screenshots + index.md)
- **Index des maquettes** : `maquettes/index.md`
- **Note de session** : `notes-code-menage-2026-08-14.md`
- **Logo Calandreta** : `https://dashboard.calandreta-castanet.fr/logo.png`

---

*Note maintenue par Hermes (session 2026-08-14 → 2026-08-15, mise à jour 2026-12-16 avec les retours équipe Ménage). Cohérente avec les décisions actées dans `notes-code-menage-2026-08-14.md`. Toute correction Seba bienvenue.*
