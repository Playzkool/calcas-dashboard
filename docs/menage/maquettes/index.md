# Maquettes — Module Ménage Calandreta

> **Date** : 2026-08-15 (livraison finale) · **mise à jour 2026-12-16** (retours équipe Ménage intégrés)
> **Statut** : 🟢 v2 livrée — retours métier intégrés
> **Stack cible** : Django + DRF + React/TypeScript + MUI (cohérent avec le module Inscriptions existant)
> **Voir aussi** : `../notes-code-menage-2026-08-14.md` (note de session) · `../modele/modele-donnees-proposition.md` (proposition de schéma DB)

## Comment ouvrir ces maquettes

Les 6 fichiers `.html` sont **autonomes** (CSS inline + Material Icons depuis Google Fonts + logo Calandreta en base64). Il suffit de double-cliquer pour les ouvrir dans un navigateur.

Ou via un mini serveur HTTP pour tester les liens entre les pages :

```bash
cd /home/hermes/Nextcloud/informatique/Calandreta/maquettes
python3 -m http.server 8088
# puis ouvrir http://localhost:8088/01-tableau-bord-equipe-menage.html
```

## Vue d'ensemble des écrans

| # | Écran | Acteur | Rôle |
|---|---|---|---|
| **01** | [Tableau de bord Équipe Ménage](01-tableau-bord-equipe-menage.html) | Équipe Ménage | KPI campagne, progression ménage/lessive, alertes à traiter, bouton d'action |
| **02** | [Mes créneaux — vue Parent](02-vue-parent.html) | Représentant légal | Score perso (ménage / lessive), créneaux à venir, réalisés. Notifications désactivables. Tuto ménage. Responsive. **Lecture seule** : pas de bouton d'action. |
| **03** | [Calendrier des créneaux](03-calendrier-creneaux.html) | Équipe Ménage | Vue mensuelle, navigation mois, panneau détail du jour, réassignation manuelle |
| **04** | [Familles](04-familles.html) | Équipe Ménage | Liste 47 familles, **avancement et statut distincts ménage / lessive**, action **Détail** |
| **05** | [Importer des créneaux](05-import-creneaux.html) | Équipe Ménage | Upload `.ods` (1 feuille = jours d'ouverture). Auto-génération ménage + lessive. |
| **06** | [Paramètres](06-parametres.html) | Admin Django | 4 quotas globaux (ménage/lessive × bi/mono), **quotas personnalisés par famille**, algorithme + règle de janvier, **notifications** |
| **07** | [Détail famille](07-detail-famille.html) | Équipe Ménage | Avancement ménage + lessive, quotas de la famille, notification désactivable, créneaux de la famille |
| **08** | [Tuto ménage](08-tuto-menage.html) | Représentant légal | Aide : voir mes créneaux, le jour venu, empêchement, notifications, contact |

## Acteurs et leurs droits

| Action | Équipe Ménage | Équipe Pédagogique | Parent | Admin Django |
|---|:---:|:---:|:---:|:---:|
| Voir la liste des familles | ✅ | ✅ | ❌ | ✅ |
| Créer une famille | ❌ | ✅ | ❌ | ✅ |
| Modifier les paramètres campagne | ❌ | ❌ | ❌ | ✅ |
| Importer les jours d'ouverture (`.ods`) | ✅ | ❌ | ❌ | ❌ |
| Affecter / réassigner un créneau | ✅ | ❌ | ❌ | ✅ |
| Voir ses propres créneaux | ❌ | ❌ | ✅ | ✅ |
| Demander un échange dans l'app | ❌ | ❌ | ❌ | ❌ |
| Lancer la répartition automatique | ✅ | ❌ | ❌ | ✅ |
| Réassigner un créneau passé (correction manuelle) | ✅ | ❌ | ❌ | ✅ |

> **Pas de gestion d'échange dans l'app** : si une famille ne peut pas venir, c'est à elle de trouver un remplaçant *parmi les autres parents*, puis de prévenir l'équipe Ménage (WhatsApp ou mail). L'app n'a pas de système de validation.

## Workflows modélisés

### Workflow 1 — Démarrage de campagne

1. **Admin** configure les quotas dans Paramètres (`06-parametres.html`) — 4 champs directs.
2. **Équipe Ménage** importe le fichier `.ods` des jours d'ouverture (`05-import-creneaux.html`) → auto-génération ménage + lessive (71).
3. **Équipe Ménage** lance l'**affectation automatique** depuis le tableau de bord (`01-tableau-bord-equipe-menage.html`) — **en janvier**. Au 1ᵉʳ janvier, tous les créneaux sont censés être affectés : les familles ayant déjà fait tous leurs jours sont ignorées, les dates restantes vont aux familles qui ont encore des jours à faire. L'algorithme ne touche **jamais** aux créneaux déjà passés.
4. **Équipe Ménage** ajuste manuellement au calendrier (`03-calendrier-creneaux.html`) si besoin.

### Workflow 2 — Vue Parent

1. Le parent se connecte sur l'URL Mon ménage (`02-vue-parent.html`).
2. Voit son score (réalisés / planifiés / attendus, détail ménage / lessive) + liste de ses créneaux à venir et les réalisés de l'année (plus d'onglet Historique).
3. **Aucune action sur les créneaux depuis l'app** — pas de confirmation, pas d'échange. Communication hors app **par mail uniquement** avec l'équipe Ménage (plus de WhatsApp).

### Workflow 3 — Réassignation manuelle (équipe Ménage)

1. Sur le calendrier (`03-calendrier-creneaux.html`), clique sur un créneau non affecté (⚠ ambre) ou déjà affecté.
2. Bouton « Affecter une famille » ou « Réaffecter ».
3. Sélecteur de famille (ordonné par stratégie tour à tour).
4. Validation → créneau déplacé, ancienne famille informée par mail (si configuré).

## Choix techniques marqués dans les maquettes

### Look cohérent avec l'existant
- **AppBar bleue `#1976d2`** avec vrai logo Calandreta (base64 embarqué).
- **Sidebar latérale 220px** identique au module Inscriptions.
- **Material-UI** palette (`#1976d2` ménage · `#00838f` lessive · `#d97706` à affecter · `#2e7d32` réalisé).
- Police **Roboto**, **Material Icons**.

### Conventions retenues
- **Tutoiement** dans la vue Parent (« Bonjour Pierre 👋 »). Cohérent avec une association familiale.
- **Vocabulaire non-technique** : pas de jargon dev, formulation orientée métier (« Tour à tour par famille », « Créneaux non planifiés », etc.).
- **Workflow « affecté = validé »** : pas de scoring « en retard ». Les créneaux passés restent consultables mais ne déclenchent rien.

### Calcul du quota
**Suppression** de la formule `Σ quota[type] × nb_enfants` exposée à l'utilisateur. Remplacée par 4 champs directs dans Paramètres (`06-parametres.html`) : ménage bi/mono × lessive bi/mono. La logique de calcul (avec gestion mono-parent ÷ 2) reste en dur dans le code.

### Statut famille — 3 valeurs possibles
- **Terminés** : tous les créneaux attendus ont été réalisés
- **Planifiés** : tous les créneaux attendus ont une famille affectée
- **Créneaux non planifiés** : il reste des créneaux à affecter sur la campagne

## Liens avec le repo `calcas-dashboard`

- **Réutilise** : `LegalRepresentative`, `Pupil`, `PupilLegalRepresentative`, le système d'auth Django, la config DRF, le layout React + Vite + MUI existant.
- **Ajoute** : modèles `Family`, `CleaningSlotType`, `CleaningCampaign`, `CleaningSlot`, `FamilyCleaningAssignment` (cf. `../modele/modele-donnees-proposition.md`).
- **Étend** : le routeur React (`App.tsx`) avec de nouvelles pages ménage. La sidebar est adaptée par rôle :
  - Parent → onglets : `Inscription` / `Mon ménage` / `Mon compte`
  - Équipe Ménage → onglets : `Tableau de bord` / `Calendrier` / `Familles` / `Importer des créneaux` / `Paramètres`

---

## Mise à jour 2026-12-16 — retours équipe Ménage

- Affectation automatique **en janvier** (règle ajoutée au tableau de bord et à Paramètres).
- **Quotas par famille** (Paramètres + Détail famille).
- Familles : **ménage et lessive distincts** (avancement + statut) ; « Historique » → **« Détail »** (nouvel écran 07).
- **Notification du samedi** à l'équipe Ménage (créneaux non planifiés dans les 2 prochaines semaines, ménage et lessive) — affichée sur le tableau de bord.
- Vue Parent : plus d'onglet Historique, **plus de WhatsApp** (mail uniquement), **notifications désactivables**, **tuto ménage** (nouvel écran 08), **responsive**.

*Maquettes livrées le 2026-08-15 par Hermes, mises à jour le 2026-12-16 avec les retours métier. Tout patch Seba bienvenue directement dans les fichiers `.html` concernés.*
