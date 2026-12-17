# Notes code — Module Ménage Calandreta Castanet

> **Statut** : 🟢 Retours équipe Ménage intégrés (spec v3 + maquettes v2) — prêt à coder
> **Date du doc** : 2026-08-14 · mis à jour 2026-12-16
> **Auteur** : Hermes (assistant de Seba)
> **Type de projet** : code (Django + React sur le repo `calcas-dashboard` existant)

---

## 1. Contexte

| Champ | Valeur |
|---|---|
| **Sujet** | Module « Ménage » dans l'app `calcas-dashboard` de la Calandreta de Castanet |
| **Projet porteur** | Association Calandreta Castanet Tolosan (école associative en occitan) |
| **Hors scope projet pro** | Oui — projet **personnel / associatif**, **aucun lien avec Rock Robot** |
| **Statut projet** | Pas en production — aucune donnée réelle |
| **Application existante** | `calcas-dashboard` gère les inscriptions scolaires (Django + DRF + React/Vite/MUI, PostgreSQL, Redis, Docker) |
| **Module à ajouter** | Gestion des **familles** (regroupement foyer) et du **ménage** (créneaux, répartition, suivi heures) |
| **Livrables livrés** | 6 maquettes HTML + proposition de modèle de données |
| **Suite** | En attente du retour de l'équipe Ménage, puis premier model Django + endpoints REST + écrans React |

---

## 2. Docs de référence

| Fichier | Source | Lu ce projet ? |
|---|---|---|
| `specifications-fonctionnelles-menage.md` | Nextcloud Calandreta — **v3.0 (2026-12-16)** | ✅ |
| `specifications-fonctionnelles-menage-relues.md` | Nextcloud Calandreta — retour annoté équipe Ménage (2026-12-16) | ✅ |
| `note-synthese-technique.md` | Nextcloud Calandreta (8 Ko, juillet 2026) | ✅ (référencée mais obsolète sur certaines hypothèses) |
| `jours-26-27.ods` | Nextcloud Calandreta (22 Ko, ajouté 2026-08-14) | ✅ analysé |
| `calcas-dashboard/README.md` | repo Git | ✅ |
| `calcas-dashboard/registration/models.py` | repo Git | ✅ |
| `calcas-dashboard/apps_js/calcas-dashboard/src/App.tsx` | repo Git | ✅ |
| `calcas-dashboard/apps_js/calcas-dashboard/src/components/layout.tsx` | repo Git | ✅ |

---

## 3. Fichiers liés au projet

### 📁 Dossier projet — `/home/hermes/Nextcloud/informatique/Calandreta/`

| Fichier / dossier | Rôle | MAJ |
|---|---|---|
| `notes-code-menage-2026-08-14.md` | ce doc | 2026-08-14 |
| `specifications-fonctionnelles-menage.md` | spec métier Ménage v0 | juillet 2026 |
| `note-synthese-technique.md` | note technique v0 (à recadrer sur l'existant) | juillet 2026 |
| `jours-26-27.ods` | jours d'ouverture campagne 2026-2027 | 2026-08-14 |
| `maquettes/` | 6 maquettes HTML livrées | 2026-08-15 |
| `maquettes/01-tableau-bord-equipe-menage.html` | vue principale Équipe Ménage | 2026-08-15 |
| `maquettes/02-vue-parent.html` | vue Parent (lecture seule) | 2026-08-15 |
| `maquettes/03-calendrier-creneaux.html` | vue Calendrier mensuel | 2026-08-15 |
| `maquettes/04-familles.html` | liste 47 familles, double barre avancement | 2026-08-15 |
| `maquettes/05-import-creneaux.html` | import .ods + auto-génération ménage/lessive | 2026-08-15 |
| `maquettes/06-parametres.html` | quotas globaux + quotas par famille + algo + notifications | 2026-12-16 |
| `maquettes/07-detail-famille.html` | Détail famille (remplace Historique) | 2026-12-16 |
| `maquettes/08-tuto-menage.html` | Tuto ménage (parents) | 2026-12-16 |
| `maquettes/index.md` | index liant les maquettes avec leurs usages | 2026-12-16 |
| `modele/modele-donnees-proposition.md` | 6 modèles Django proposés | 2026-08-14 |
| `Maquette-dashboard/` | export initial du tableau de bord Inscriptions (référence look) | pré-existant |

### 📁 Repo Git — `/home/hermes/.hermes/repos/calcas-dashboard/`

| Fichier / dossier | Rôle |
|---|---|
| `docker-compose.yml` | Orchestration Postgres + Redis + Django + Nginx/React |
| `project/settings.py` | Config Django (apps : `rest_api`, `registration`) |
| `registration/models.py` | `LegalRepresentative`, `Pupil`, `PupilLegalRepresentative`, etc. — **PAS de `Family` ni de ménage** |
| `rest_api/urls.py` | Endpoints existants (login, registrations, legal-representatives...) |
| `apps_js/calcas-dashboard/src/components/layout.tsx` | Layout MUI : AppBar + Drawer sidebar 220px |

### 🌿 Branches Git pertinentes
- `main` (HEAD) — version actuelle des inscriptions
- `feature/improve_model_display`, `fix/26-impossible-de-completer-le-dossier-à-100`, etc. — branches historiques sans rapport ménage
- 🔜 À créer : branche ménage (nom à confirmer) — **n'a pas encore été créée**

---

## 4. Décisions actées (synthèse multi-tours)

### Décisions structurantes

1. **Stratégie d'intégration** : **Enrichir calcas-dashboard** (pas d'app séparée, pas de partage BDD). On ajoute le ménage dans l'app existante.
2. **Stack frontend** : **React + MUI**. Le look du dashboard est reproduit fidèlement (AppBar bleue `#1976d2` + sidebar latérale 220px + chips/Alert MUI). Tout marron/calandreta customisé a été écarté — on suit la convention MUI par défaut de l'app existante.
3. **Types de créneaux** : **ménage + lessive uniquement**. Le « goûter » est **reporté en V2** (pas géré en V1, pas dans les maquettes, pas dans les types de créneaux activables).
4. **Pas de gestion d'échange dans l'app** (Seba, tours 2-3) — l'équipe Ménage communique déjà via WhatsApp/mail. **L'app n'envoie pas de relance** ; en cas d'empêchement, c'est **au parent** de trouver lui-même un remplaçant parmi les autres familles, puis de prévenir l'équipe Ménage (qui met à jour le planning). Pas d'échanges en ligne.
5. **Workflow « affecté = validé »** — pas de scoring auto « en retard / critique ». Une famille dont un créneau est dans le passé n'est pas relancée par l'app.
6. **Import `.ods`** : une seule feuille, liste des jours d'ouverture. **Auto-génération** : un créneau ménage par jour, plus un créneau lessive automatique pour chaque mardi + vendredi (= 140 ménage + 71 lessive = 211 créneaux pour la campagne 2026-2027).
7. **Pas de bloc « rappels automatiques » sur le tableau de bord** (Seba, tour 3 — confusion). Les règles de rappel restent en dur dans le code si on les implémente (pas encore acté).
8. **Quotas en 4 champs directs** (Seba, tour final) : ménage biparentale, ménage monoparentale, lessive biparentale, lessive monoparentale. Plus de formule complexe type `Σ quota × nb enfants`.
9. **Algo de répartition** : dates début/fin saisissables, par défaut aujourd'hui → dernier créneau. Stratégie = **« Tour à tour par famille »** (round-robin). Sauter les familles déjà servies qui ont atteint leur quota.
10. **Pas de zone dangereuse** (Seba, tour 6) — pas de bouton « réinitialiser ». Pas de système de validation des créneaux passés. **Les créneaux déjà passés ne sont jamais touchés par l'algorithme** — seule l'équipe Ménage peut les corriger à la main depuis le calendrier.
11. **Logo Calandreta** — embarqué en base64 depuis `https://dashboard.calandreta-castanet.fr/logo.png` dans toutes les maquettes standalone.

### Décisions v3.0 — retours équipe Ménage (2026-12-16)

12. **Affectation automatique en janvier** : au 1ᵉʳ janvier, tous les créneaux sont censés être affectés. Pour les dates restantes : ignorer les familles ayant fait tous leurs jours ; attribuer les dates restantes aux familles qui ont encore des jours à faire. (Le document relu contient une phrase incomplète : « …il ne faut affecter que les créneaux qui ont… » — lecture proposée : « qui n'ont pas encore été affectés », à confirmer.)
13. **Quotas réglables par famille** (override du quota global), en plus des 4 quotas globaux.
14. **Familles** : ménage et lessive affichés distinctement (avancement + statut). L'action « Historique » devient **« Détail »** (nouvel écran 07).
15. **Notification du samedi** à l'équipe Ménage si des créneaux non planifiés existent dans les 2 prochaines semaines (ménage et lessive).
16. **Vue Parent** : pas de contact WhatsApp pour l'équipe Ménage (mail uniquement), plus d'onglet Historique, notifications automatiques désactivables, tuto ménage ajouté (écran 08), travail responsive.
17. La liste des créneaux est fournie dans `jours-26-27.ods` (une feuille, jours d'ouverture) ; l'app génère ménage + lessive (mardi/vendredi). Répartition activée manuellement ; l'équipe peut corriger ensuite. Barème horaire identique pour toutes les familles.

### Décisions 2026-12-17 — architecture et découpage

18. **1 projet Django, 2 apps métier** : `registration` (inchangée) + `cleaning/` (nouvelle, importe `registration`). Lien parent↔famille dans `cleaning` (`FamilyMember`, OneToOne vers `LegalRepresentative`).
19. **Pas d'écran React pour `is_superuser`** : paramètres/quotas dans **l'admin Django** ; tout doit être accessible/éditable dans l'admin Django (Admin classes). Écran 06 = référence de champs, pas un écran de l'app.
20. **Équipe Ménage sans `is_staff`** : pas d'accès admin Django, uniquement l'app React.
21. **Plan de livraison en 5 étapes** : voir `plan-developpement-menage.md`.

### Pixel/cohérence visuelle

- **AppBar** : bleu `#1976d2` + logo Calandreta (base64) + user à droite + bouton Déconnexion
- **Sidebar** : 220px fixe à gauche, navigation par icônes Material
- **Cards MUI** : coins arrondis 8px, ombre légère `0 1px 3px rgba(0,0,0,.12)`
- **Codes couleur planning** : ménage = `#1976d2` (bleu primary) · lessive = `#00838f` (cyan) · à affecter = `#d97706` (ambre) · réalisé = `#2e7d32` (vert) · en retard = `#ed6c02` (orange)
- **Statuts famille** : « Terminés » (vert) · « Planifiés » (vert clair) · « Créneaux non planifiés » (orange)

### En dur dans le code (pas dans la maquette Paramètres)

- Formule de calcul du quota famille (`familles_data × quota[type]`) — pas exposée à l'utilisateur
- Date de début par défaut (aujourd'hui) — implicite à l'ouverture du formulaire
- Stratégie « tour à tour » — seul le mode d'affichage est exposé (tour à tour par famille)

---

## 5. À faire / Todo

### ✅ Livré sur cette session

- [x] Lecture des 2 specs Calandreta + analyse `jours-26-27.ods`
- [x] Cadrage des choix structurants (intégration, frontend, types, .ods)
- [x] Note de session créée
- [x] 6 maquettes HTML au look dashboard cohérent
- [x] Index des maquettes avec workflows
- [x] Proposition de modèle de données Django (6 modèles)
- [x] Itérations successives sur les retours Seba (look, vocabulaire non-technique, double barre avancement, etc.)

### ✅ Livré v2 (2026-12-16)

- [x] Retours équipe Ménage intégrés : spec v3.0, modèle de données (addendum v3), maquettes 01/02/04/06 mises à jour
- [x] Nouveaux écrans : `07-detail-famille.html`, `08-tuto-menage.html`
- [x] Screenshots régénérées

### ⏸️ En attente

- [ ] Confirmer la phrase incomplète du doc relu (« il ne faut affecter que les créneaux qui ont… »)
- [ ] Valider le contenu du tuto ménage avec l'équipe Ménage
- [ ] Valider les valeurs de quotas (globales + par famille)

### ➡️ Prochain tour (dev)

- [ ] **Hermes** : intégrer les retours dans les maquettes
- [ ] **Seba** : trancher le nom de la future branche Git (suggestion : `feature/cleaning-module`)
- [ ] **Hermes** : créer une **app Django `cleaning/` séparée** (1 projet, 2 apps métier : `registration` + `cleaning`) qui importe les modèles d'inscription (Seba 2026-12-17) + migration
- [ ] **Hermes** : ajouter les endpoints REST dans `rest_api/urls.py`
- [ ] **Hermes** : intégrer les 5 écrans dans le router React (`App.tsx` + sidebar adapté par rôle)
- [ ] **Hermes** : commande Django `import_cleaning_slots <fichier.ods>` pour l'import (depuis `jours-26-27.ods`)

### ❓ Points en suspens (à clarifier au prochain tour)

- ❓ Faut-il implémenter les **rappels automatiques par mail** (J−7, J−1) en V1 ? Si oui, sont-ils en dur dans le code ?
- ❓ Le **générateur de planning** (qui produit le `.ods` des jours d'ouverture) — existe-t-il en amont ou faut-il le faire ?
- ❓ Quelle **campagne** par défaut quand l'utilisateur se connecte en septembre 2026 (la 2026-2027 existe déjà) ? Sélection de campagne dans la sidebar ?
- ❓ Comment on **synchronise les parents divorcés/séparés** — un seul compte LegalRepresentative par famille ou plusieurs ?

---

## 6. Flags (passages "écrits à la place de Sébastien")

- **Nom « Famille Dupont / Martin / Leroux ... »** dans les maquettes : ce sont des noms **illustratifs** générés par Hermes (parce qu'il fallait des données pour montrer la maquette). À remplacer par les vraies familles au moment de l'intégration — ou à anonymiser pour la démo publique.
- **Valeurs de quota** (`4 ménage/enfant/an`, `2 lessive/enfant/an`) : **proposition d'Hermes**, pas actée par l'équipe Ménage. À confirmer avec le métier.
- **Couleurs** (`#1976d2` ménage, `#00838f` lessive) : choisies pour cohérence MUI, pas de validation explicite de l'équipe Ménage.
- **Texte « Tour à tour par famille »** : terme proposé par Hermes après discussion, validé par Seba pour la maquette. À confirmer que ça parle bien à l'équipe Ménage.
- **Workflow « affecté = validé »** : décision actée par Seba mais à confirmer que ça correspond bien à ce que veut l'équipe Ménage (qui n'a pas encore vu les maquettes).

---

## 7. Historique de la session (compact)

- **~22:30 (2026-08-14)** — Seba demande une app pour organiser les sessions de ménage de la Calandreta, avec maquettes + note de session.
- **22:30–22:50** — Hermes explore les dossiers, lit les specs, analyse le `.ods` (140 jours d'ouverture).
- **22:55** — Seba clarifie oralement : `.ods` = liste des jours d'ouverture, types ménage + lessive, goûter repoussé en V2.
- **23:00–23:15** — Analyse du `.ods` : 140 jours, 4 jours/sem (Lu/Ma/Je/Ve), sept 2026 → juil 2027.
- **23:15+** — Hermes rédige 6 maquettes (look dashboard, plusieurs itérations après retours Seba : retrait goûter, drop section rappels, formulations non-techniques, double barre avancement, 4 quotas directs, etc.).
- **2026-08-15** — Finalisation maquette 06 (subtitre simplifié + reformulation round-robin → « Tour à tour par famille »).
- **2026-08-15 (fin)** — Seba : « ok, merci pour les maquettes, je l'envoie et j'attend le retour du métier ». Doc finalisé.

---

## 8. Liens utiles

- **Repo** : `/home/hermes/.hermes/repos/calcas-dashboard/` · push origin `https://github.com/Playzkool/calcas-dashboard`
- **Branche de travail à créer** : `feature/cleaning-module` (nom à confirmer)
- **Dossier projet** : `/home/hermes/Nextcloud/informatique/Calandreta/`
- **Maquettes livrées** : `/home/hermes/Nextcloud/informatique/Calandreta/maquettes/`
  - Ouvrir l'index : `maquettes/index.md`
- **Modèle de données** : `/home/hermes/Nextcloud/informatique/Calandreta/modele/modele-donnees-proposition.md`
- **Logo Calandreta** : `https://dashboard.calandreta-castanet.fr/logo.png`

---

*Doc maintenu par Hermes sur la session du 2026-08-14 → 2026-08-15, projet Calandreta Ménage. Statut : maquettes livrées, en attente de retour équipe Ménage. Toute modification Seba bienvenue — `patch` direct ou commentaire sur la maquette concernée.*
