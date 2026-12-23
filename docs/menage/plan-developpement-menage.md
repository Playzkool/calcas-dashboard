# Plan de développement — Module Ménage Calandreta

> **Date** : 2026-12-17 · **Statut** : validé par Seba (découpage en étapes)
> **Référence** : `specifications-fonctionnelles-menage.md` (v3.0), `note-synthese-technique.md` (v3.0), `notes-code-menage-2026-08-14.md`
> **Objectif** : découper le développement en lots autonomes pour que l'équipe Ménage adopte l'application petit à petit.

---

## Décisions d'architecture (2026-12-17)

- **1 projet Django `calcas-dashboard`, 2 apps métier** : `registration` (inscriptions, inchangée) + `cleaning` (ménage, nouvelle). `cleaning` importe les modèles de `registration` ; jamais l'inverse. Le lien parent ↔ famille vit dans `cleaning` (`FamilyMember`, OneToOne vers `registration.LegalRepresentative`).
- **Pas d'écran React spécial `is_superuser`** : les paramètres (quotas globaux, quotas par famille, algo, notifications) se gèrent dans **l'admin Django**.
- **Tout doit être accessible / éditable dans l'admin Django** (tous les modèles enregistrés avec des Admin classes utiles).
- **Les membres de l'équipe Ménage n'ont pas `is_staff`** (pas d'accès à l'admin Django) : ils utilisent uniquement l'app React (groupes Django `menage_team` / `is_superuser` pour l'admin).
- L'écran React « Paramètres » (maquette 06) **n'est plus un écran de l'app** : il sert de référence pour les champs à exposer dans l'admin Django.

---

## Fonctions autonomes

| # | Fonction | Ce qu'elle fait | Dépend de |
|---|---|---|---|
| F1 | Import `.ods` + génération des créneaux | Upload `jours-26-27.ods` → 1 ménage/jour d'ouverture + 1 lessive chaque mardi/vendredi | Socle `cleaning` + `Family` |
| F2 | Calendrier + affectation manuelle | Vue mensuelle des créneaux, affecter / réaffecter une famille, corriger un créneau passé | F1 |
| F3 | Quotas | 2 quotas globaux (ménage, lessive) + override par famille ; mono = ÷2 auto ; éditables par l'équipe Ménage (app) et dans l'admin Django | Familles |
| F4 | Familles + avancement + détail | Liste des familles, double barre ménage/lessive, statut, écran Détail (quota de la famille modifiable par l'équipe Ménage ; pas les notifications) | Familles + F2 |
| F5 | Tableau de bord | KPI campagne, progression, alertes | F1–F4 |
| F6 | Répartition automatique | Tour à tour par famille, période, règle de janvier, ne touche pas les créneaux passés | F1 + F3 + F2 |
| F7 | Vue Parent | Score ménage/lessive, créneaux à venir, réalisés, préférence de notification, tuto | Familles liées aux parents + affectations |
| F8 | Notifications | Rappels mail aux familles (désactivables) + alerte du samedi à l'équipe | F7 + SMTP |
| F9 | Tuto ménage | Page d'aide statique | — |
| F10 | Inscription des parents aux créneaux | Les parents s'inscrivent eux-mêmes : ils choisissent un créneau et le mode **solo** ou **binôme**. Un créneau pris en solo est verrouillé pour les autres familles (mutex / concurrence à gérer côté serveur). Pas de modification possible par le parent : en cas d'erreur, mail à l'équipe Ménage qui corrige. | F2 + F7 |

**Socle (invisible)** : app `cleaning/`, modèles, lien famille ↔ `LegalRepresentative`, groupe `menage_team`, enregistrement admin, droits par rôle.

---

## Étapes de livraison (adoption progressive)

### Étape 1 — Le calendrier remplace le fichier (F1 + F2 + socle)

L'équipe Ménage importe les jours d'ouverture et voit ses 211 créneaux ; elle affecte à la main. Aucun impact sur les parents.

**Règles d'affectation (validées 2026-12-17)**
- **Ménage** : 1 famille seule = **1** créneau, ou **binôme** = 2 familles × **0,5** chacune. **Lessive** : 1 famille = 1, jamais de binôme.
- L'équipe choisit sur le créneau : solo ou binôme + la/les famille(s). Elle peut **désaffecter** une famille.
- **Pas d'historique** : désaffecter supprime l'affectation ; réaffecter remplace.
- **Retrait d'une famille d'un binôme** : la famille restante **récupère tout le créneau (part 1)** — le créneau redevient un solo (décision Seba, remplace le « reste à 0,5 »). Un binôme incomplet n'est donc plus possible.
- Quand le nombre maximal de familles est atteint (2 en binôme, 1 en lessive), **le sélecteur de famille disparaît** (« Créneau complet ») au lieu de laisser tenter une affectation refusée.
- Les quotas/avancements comptent en demi-créneaux (`3,5 / 8`).

**Contenu**
- App `cleaning/` : modèles `Family`, `FamilyMember`, `CleaningSlotType`, `CleaningCampaign`, `CleaningSlot`, `FamilyCleaningAssignment` (avec part 1 / 0,5) + migration + admin Django.
- **Script de migration des familles** : créé à partir des données existantes (élèves + représentants légaux ; fixtures `db.sqlite3` / `import_parents_sample.json` pour tester).
- **Création automatique des familles (décidé 2026-12-17)** : règle = les parents d'un même élève appartiennent à la même famille ; monoparentale = un seul représentant légal (déduit, pas saisi). Le rattachement se fait automatiquement à la création/modification d'un élève ou d'un représentant légal (formulaire parent, co-représentant, import annuel) ; une famille est créée si elle n'existe pas. **Nom de la famille** = nom de famille du premier enfant (celui qui crée la famille), renommable dans l'admin.
- Import `.ods` (commande Django + écran React) : ajoute les dates manquantes sans toucher l'existant ; création de la campagne, des créneaux ménage et lessive. **L'équipe Ménage peut créer et supprimer des créneaux à la main** (date + type).
- Calendrier mensuel (écran 03) : filtres type/état, recherche famille, affectation solo/binôme, désaffectation, réaffectation, correction d'un créneau passé.
- Accès : groupe `menage_team` (React uniquement), `is_superuser` pour l'admin Django.

### Étape 2 — Les familles et les quotas (F3 + F4 + F5)

L'équipe voit l'avancement de chaque famille (ménage et lessive séparés) et règle les quotas. Toujours en manuel.
- Quotas globaux : 2 champs (ménage / an, lessive / an) — biparentale par défaut (8 / 4 proposés), monoparentale = ÷2 automatique ; un binôme compte 0,5 pour chacune des 2 familles. Éditables dans l'app par l'équipe Ménage et dans l'admin Django.
- Quota propre à une famille (override), modifiable par l'équipe Ménage depuis l'écran Détail ; le défaut reste affiché.
- Écran Familles (04) + écran Détail famille (07). L'équipe Ménage ne modifie pas les notifications des familles.
- Tableau de bord (01) : KPI campagne (familles actives = au moins un élève actif dans la campagne en cours) + alertes (créneaux non planifiés dans les 2 prochaines semaines, affichées sans mail).

### Étape 3 — L'inscription des parents aux créneaux (F10)

Les parents choisissent eux-mêmes leurs créneaux depuis l'app (en plus de l'affectation manuelle par l'équipe Ménage de l'étape 1).
- Le parent choisit un créneau libre et le mode : **solo** (part 1) ou **binôme** (part 0,5, ouvert à une 2ᵉ famille).
- **Verrou solo** : un créneau choisi en solo n'est plus proposé aux autres parents.
- **Concurrence / mutex** : deux parents qui valident le même créneau en même temps doivent être arbitrés côté serveur (transaction + contrainte de base) — un seul gagne, l'autre reçoit un message clair.
- Le binôme se comporte comme à l'étape 1 : 2 familles max, 0,5 chacune ; si une famille se retire, l'autre récupère la part pleine (1).
- **Pas de modification côté parent** : une fois inscrit, le parent ne peut ni annuler ni changer son créneau ; il envoie un mail à l'équipe Ménage, qui corrige dans l'app.
- Cohérence avec l'équipe Ménage : elle garde la main (désaffecter / réaffecter un créneau pris par un parent).

### Étape 4 — Les parents (F7 + F9)

On ouvre la vue Parent quand les plannings sont corrects. Lecture seule, sans email au début.
- Écran 02 « Mes créneaux » (score, à venir, réalisés, préférences de notification) + responsive.
- Écran 08 « Tuto ménage ».

### Étape 5 — Les automatisations (F8)

- Alerte du samedi à l'équipe Ménage (créneaux non planifiés dans les 2 prochaines semaines).
- Rappels mail aux familles (désactivables par famille).

### Étape 6 — L'automatisation de la répartition (F6)

Seulement quand les quotas sont fiables.
- Moteur de répartition « tour à tour par famille » (service + endpoint), période configurable, règle de janvier, ignore les créneaux passés et déjà affectés.
- Option à trancher : mode « proposition » (aperçu avant application) ou application directe.

---

## Points à trancher

1. **Création des prochaines familles** — ✅ tranché 2026-12-17 : automatique (rattachement à la création/modification d'un élève ou représentant légal), regroupement par élève commun, monoparentale déduite (1 seul représentant légal). La recomposition familiale complexe reste hors périmètre V1 (cf. spec §7).
2. Nom de la branche Git (suggestion : `feature/cleaning-module`).
3. Outil actuel de l'équipe Ménage (Excel partagé ?) — pour caler l'arrêt du fichier avec l'étape 1.
4. Mode « proposition » de l'algorithme (étape 6) : oui / non.
5. Phrase incomplète du doc relu : « il ne faut affecter que les créneaux qui ont… » (lecture proposée : « qui n'ont pas encore été affectés »).
6. Valeurs de quotas par défaut (8 ménage / 4 lessive, biparentale) et contenu du tuto à valider avec l'équipe Ménage.
7. Rappels mail J−7 / J−1 en V1 ou après ?

---

*Document maintenu par Hermes. Validé par Seba le 2026-12-17.*
