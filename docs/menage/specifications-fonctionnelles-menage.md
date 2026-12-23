

> **Document de travail — retours de l'équipe Ménage intégrés.**
> **Version** : 3.0 — Date : 2026-12-16
> **Projet** : Calandreta de Castanet (Tolosan) — application `calcas-dashboard`
> **Statut** : maquettes v2 livrées. Pas en production, aucune donnée réelle.
>
> **Changements v3.0** (retours équipe Ménage, doc `specifications-fonctionnelles-menage-relues.md` + commentaires complémentaires) :
> - Affectation automatique : lancée en **janvier** ; au 1ᵉʳ janvier tous les créneaux sont censés être affectés ; familles ayant fini leur quota ignorées ; dates restantes attribuées aux familles qui ont encore des jours à faire.
> - **Quotas réglables par famille** (en plus des quotas globaux).
> - Écran Familles : **ménage et lessive affichés séparément** (avancement + statut) ; l'action « Historique » devient **« Détail »** (nouvel écran 07).
> - **Notification samedi** à l'équipe Ménage si créneaux non planifiés dans les 2 prochaines semaines (ménage et lessive).
> - Vue Parent : **plus d'onglet Historique**, **pas de contact WhatsApp** avec l'équipe Ménage (mail uniquement), **notifications désactivables**, **tuto ménage** ajouté (écran 08), **responsive**.

---

## Sommaire

1. [À quoi sert ce projet](#1-à-quoi-sert-ce-projet-)
2. [Parties prenantes et leur rôle](#2-parties-prenantes-et-leur-rôle-)
3. [Concepts clés](#3-concepts-clés-)
4. [Écrans de l'application](#4-écrans-de-lapplication-)
   - [4.1 Équipe Ménage — Tableau de bord](#41-équipe-ménage--tableau-de-bord)
   - [4.2 Équipe Ménage — Calendrier mensuel](#42-équipe-ménage--calendrier-mensuel)
   - [4.3 Équipe Ménage — Liste des familles](#43-équipe-ménage--liste-des-familles)
   - [4.4 Équipe Ménage — Import des créneaux](#44-équipe-ménage--import-des-créneaux)
   - [4.5 Admin — Paramètres](#45-admin--paramètres)
   - [4.6 Parent — Mes créneaux](#46-parent--mes-créneaux)
   - [4.7 Équipe Ménage — Détail d'une famille](#47-équipe-ménage--détail-dune-famille)
   - [4.8 Parent — Tuto ménage](#48-parent--tuto-ménage)
5. [Cas particulier : absences et remplacements](#5-cas-particulier--absences-et-remplacements-)
6. [Algorithme de répartition](#6-algorithme-de-répartition-)
7. [Périmètre et hors scope](#7-périmètre-et-hors-scope-)
8. [Questions encore ouvertes](#8-questions-encore-ouvertes-)

---

## 1. À quoi sert ce projet ?

L'application permet à l'école associative de :

- **Gérer les familles** (qui sont les parents responsables ?) et leurs enfants (qui sont les élèves ?).
- **Suivre le ménage** : combien de créneaux chaque famille a déjà effectués, combien lui en reste à faire sur la campagne.

L'application s'intègre au tableau de bord existant `calcas-dashboard`, qui gère aujourd'hui uniquement les inscriptions scolaires. On **enrichit** l'app existante d'un nouveau module « Ménage ».

> ⚠️ **Ce document concerne uniquement le module Ménage.** Les inscriptions restent gérées comme aujourd'hui.

---

## 2. Parties prenantes et leur rôle

| Acteur | Qui ? | Ce qu'il peut faire | Ce qu'il ne peut PAS faire |
|---|---|---|---|
| **Représentants légaux** (parents) | M. / Mme Dupont, M. / Mme Martin, etc. — toute personne qui a signé la fiche d'inscription d'un enfant | Se connecter · Voir leur score ménage · Voir leurs créneaux à venir · Contacter l'équipe Ménage **par mail uniquement** (pas dans l'app) · Désactiver leurs notifications automatiques · Consulter le tuto ménage | Modifier leurs créneaux depuis l'app · Demander un échange dans l'app · Annuler un créneau depuis l'app |
| **Équipe Ménage** | Membres de l'association désignés pour coordonner le ménage (quelques personnes) | Se connecter · Voir le tableau de bord · Voir le calendrier · Lancer la répartition automatique · Réaffecter manuellement un créneau · Voir la liste des 47 familles et leur avancement · Importer le fichier `.ods` des jours d'ouverture · Corriger manuellement les créneaux passés | Créer des familles (c'est l'équipe Pédagogique) · Modifier les paramètres (c'est l'Admin Django) |
| **Équipe Pédagogique** | Enseignants / direction de la Calandreta | Se connecter · Créer / modifier les fiches famille dans le module Inscriptions | Accéder au planning ménage |
| **Admin Django** | Seba (développeur initial de `calcas-dashboard`) | Accéder à toute l'admin Django · Configurer les quotas ménage · Configurer les paramètres généraux | — |

### Process typique du ménage

| Étape | Acteur | Quoi |
|---|---|---|
| 1. Début d'année scolaire | Admin Django | Renseigne les **4 quotas** dans Paramètres (ménage biparental / ménage monoparental / lessive biparental / lessive monoparental). |
| 2. Avant la rentrée | Équipe Ménage | Reçoit le fichier `jours-26-27.ods` listant les jours d'ouverture de l'école. |
| 3. Rentrée | Équipe Ménage | Importe le `.ods` dans l'app. L'app **génère automatiquement** les créneaux : 1 ménage par jour + 1 lessive par mardi / vendredi. |
| 4. Janvier | Équipe Ménage | Lance l'**affectation automatique** « tour à tour par famille ». Au 1ᵉʳ janvier, tous les créneaux sont censés être affectés. |
| 5. Au quotidien | Équipe Ménage | Réaffecte manuellement les créneaux qu'une famille ne peut pas garder (suite à un échange entre parents, prévenu par mail). |
| 6. Chaque samedi | Application | Notifie l'équipe Ménage s'il reste des créneaux non planifiés dans les 2 prochaines semaines (ménage et lessive). |
| 7. Après le créneau | — | Le créneau passe automatiquement à l'état « réalisé ». Pas de validation parent. |
| 8. Toute l'année | Parent | Se connecte pour voir ses créneaux à venir. En cas d'empêchement, **trouve un remplaçant par lui-même** puis prévient l'équipe Ménage. |

---

## 3. Concepts clés

### La famille

Une **famille** représente un **foyer** — un groupe de personnes qui partagent la responsabilité parentale sur un ou plusieurs enfants inscrits à l'école.

**Exemple :**

| Famille | Représentants légaux | Élèves |
|---|---|---|
| Famille Dupont | M. Dupont, Mme Dupont | Antoine, Léa |
| Famille Martin | Mme Martin | Julien |
| Famille Leroux | M. Leroux, Mme Leroux | Chloé, Mohamed, Sara |

**Point important** : une famille peut être **mono-parentale** (un seul parent responsable). Dans ce cas, **tous ses quotas (ménage et lessive) sont divisés par 2** automatiquement.

### Qui crée les familles ?

**L'équipe Pédagogique** crée les familles dans le module Inscriptions de `calcas-dashboard`. L'équipe Ménage ne crée pas de famille, elle **utilise** celles qui existent.

### Le suivi par famille, pas par parent

Le ménage est suivi au niveau du **foyer**, pas de l'individu. Si M. ou Mme Dupont s'inscrit à un créneau, c'est le quota de la **Famille Dupont** qui est décrémenté.

**Raison métier :** deux parents d'un même foyer partagent les mêmes obligations. C'est plus simple à gérer. Si un des parents est absent une saison, c'est la famille qui est relancée, pas un parent spécifique.

### Les types de créneaux

| Type | Couleur dans le calendrier | Comment il est créé |
|---|---|---|
| **Ménage** | bleu `#1976d2` | 1 créneau par jour d'ouverture importé (= 140 créneaux sur la campagne 2026-2027). |
| **Lessive** | cyan `#00838f` | 1 créneau par mardi + 1 par vendredi des jours d'ouverture (= 71 créneaux). |

> **Le « goûter »** n'est pas inclus dans cette V1. Il est repoussé en V2.

### Workflow « affecté = validé »

Un créneau **affecté** à une famille est considéré comme acquis : pas de bouton « je confirme ma venue ». Une fois le créneau passé, il passe automatiquement à l'état « réalisé ». **Pas de scoring « en retard / critique »** dans l'app.

### Le créneau passé

L'algorithme de répartition **ne touche jamais** les créneaux déjà passés. Seul l'Équipe Ménage peut corriger manuellement un créneau passé depuis le calendrier (par exemple si le `.ods` mentionnait un jour qui n'était en fait pas un jour d'ouverture).

---

## 4. Écrans de l'application

Les maquettes sont des fichiers `.html` autonomes dans `maquettes/screenshots/`. Voici les 6 écrans principaux.

### 4.1 Équipe Ménage — Tableau de bord

Vue d'ensemble de la campagne en cours. 4 KPI en haut, progression par type de créneau, alertes à traiter.

![Tableau de bord](./maquettes/screenshots/01-tableau-bord-equipe-menage.png)

**Indicateurs affichés :**
- **211 créneaux** au total dans la campagne (140 ménage + 71 lessive)
- **140 déjà répartis** (le ménage entièrement, la lessive en attente)
- **71 créneaux non répartis** (tous en lessive, à planifier)
- **47 familles actives** (famille ayant au moins un élève actif dans la campagne en cours)

**Ce que l'équipe Ménage peut faire depuis cet écran :**
- Cliquer sur « Importer des créneaux » pour aller à l'écran d'import
- Cliquer sur « Familles » pour aller à la liste des familles
- Voir les alertes à traiter (créneaux en attente d'affectation, créneaux non planifiés dans les 2 prochaines semaines) — affichage dès l'étape 2 ; l'envoi du mail du samedi est l'étape F8
- **Rappel du samedi** : chaque samedi, l'équipe Ménage reçoit une notification s'il reste des créneaux non planifiés dans les deux prochaines semaines (ménage et lessive)

### 4.2 Équipe Ménage — Calendrier mensuel

Vue calendrier mois par mois. Chaque jour ouvert affiche ses créneaux ménage et lessive. Les créneaux non encore affectés sont sur fond orange « ⚠ À affecter ».

![Calendrier](./maquettes/screenshots/03-calendrier-creneaux.png)

**Ce que l'équipe Ménage peut faire depuis cet écran :**
- Naviguer mois par mois (‹ ›)
- Filtrer par type (ménage / lessive) et par état (affecté / non affecté)
- Rechercher par famille
- Cliquer sur un jour pour voir le détail (créneau ménage + créneau lessive s'il y a lieu)
- « Affecter une famille » ou « Réaffecter » un créneau
- **Corriger manuellement** un créneau déjà passé (uniquement à la main)

### 4.3 Équipe Ménage — Liste des familles

Liste des 47 familles avec, pour chacune, **deux blocs d'avancement distincts : Ménage (bleu) et Lessive (cyan)**. Chaque bloc affiche sa propre **double barre de progression** : `réalisés` (verte) + `planifiés` (couleur selon avancement : rouge si peu planifié, orange à mi-chemin, verte quand tout est planifié), son total attendu et son statut.

![Familles](./maquettes/screenshots/04-familles.png)

**Statuts possibles (par type — ménage ou lessive) :**

| Statut | Signification | Couleur |
|---|---|---|
| **Terminés** | Tous les créneaux attendus de ce type ont été réalisés | vert |
| **Planifiés** | Tous les créneaux attendus de ce type ont une famille affectée | vert clair |
| **Créneaux non planifiés** | Il reste des créneaux de ce type à affecter sur la campagne | orange |

**Tri possible sur :** Parents (A→Z) · Ménage · Lessive.

**Action unique** par famille : bouton **« Détail »** qui ouvre l'écran Détail de la famille (voir 4.7).

> **Changement v3.0 :** l'ancien bouton « Historique » est remplacé par **« Détail »**. Les avancements ménage et lessive sont désormais affichés séparément.

### 4.4 Équipe Ménage — Import des créneaux

Upload du fichier `.ods` listant les jours d'ouverture de l'école. **L'application génère automatiquement** les créneaux ménage + lessive à partir de cette liste.

![Import](./maquettes/screenshots/05-import-creneaux.png)

**Le `.ods` attendu :**
- **Une seule feuille** contenant la liste des jours d'ouverture au format `JJ/MM/AAAA`
- Une date par ligne

**Ce que fait l'application à l'import :**
- 1 créneau **ménage** créé par date d'ouverture importée
- + 1 créneau **lessive** créé pour chaque mardi et chaque vendredi des jours d'ouverture
- Total sur la campagne 2026-2027 : **140 ménage + 71 lessive = 211 créneaux**

### 4.5 Admin — Paramètres

> **Mise à jour 2026-12-17** : ces paramètres sont gérés dans **l'admin Django** (`is_superuser`), pas dans un écran React. La maquette 06 sert de référence pour les champs à exposer. L'équipe Ménage n'a pas `is_staff`.

Configuration de l'application. **2 sections**, pas de zone dangereuse.

![Paramètres](./maquettes/screenshots/06-parametres.png)

**Section 1 — Quotas de créneaux par famille et par an :**

**2 quotas globaux** : un quota de **ménage** et un quota de **lessive** (par famille, par an). Pas de quota « bi » vs « mono » : une famille **monoparentale** voit ses quotas ÷ 2 automatiquement.

| Type | Quota par défaut (biparentale) | Monoparentale |
|---|---|---|
| Ménage | 8 créneaux/an | 4 (÷ 2 auto) |
| Lessive | 4 créneaux/an | 2 (÷ 2 auto) |

- Un créneau ménage en **binôme** compte **0,5** de quota pour chacune des deux familles.
- **Modifiables par l'équipe Ménage** (dans l'app) et dans l'admin Django.

> **Valeurs par défaut à valider avec l'équipe Ménage** (propositions).

**Section 2 — Quotas personnalisés par famille :**

- Par défaut, chaque famille suit les quotas globaux ci-dessus.
- Un **quota propre à une famille** (ménage / lessive) peut être saisi : il remplace le quota global pour cette famille uniquement. Réglable par l'équipe Ménage depuis l'écran Détail de la famille (4.7) et dans l'admin Django.

**Section 3 — Algorithme de répartition :**

- **Date de début** : `<input type="date">`, par défaut aujourd'hui
- **Date de fin** : `<input type="date">`, par défaut le dernier créneau de la campagne
- **Stratégie d'attribution** : « **Tour à tour par famille** » — l'algorithme distribue 1 créneau à chaque famille éligible, puis recommence, en sautant les familles qui ont déjà atteint leur quota
- **Règle de janvier** : l'affectation automatique est lancée en janvier. Au 1ᵉʳ janvier, tous les créneaux sont censés être affectés. Pour les dates restantes : les familles qui ont déjà fait tous leurs jours sont ignorées ; on attribue les dates restantes aux familles qui ont encore des jours à faire.
- **Note importante** : les créneaux **déjà passés** ne sont jamais touchés par l'algorithme. Seule l'équipe Ménage peut les corriger à la main depuis le calendrier.

**Section 4 — Notifications :**

- **Notification automatique aux familles** (rappel par email avant chaque créneau) — **désactivable famille par famille** depuis l'écran Détail.
- **Notification à l'équipe Ménage le samedi** : envoyée s'il reste des créneaux ménage ou lessive non planifiés dans les deux prochaines semaines.

### 4.6 Parent — Mes créneaux

Vue lecture seule pour les représentants légaux. Le parent voit son score, ses créneaux à venir et son historique (réalisés de l'année). **Aucune action sur les créneaux n'est possible** depuis cette page.

![Mes créneaux](./maquettes/screenshots/02-vue-parent.png)

**Éléments affichés :**
- Bandeau d'info permanent en haut : « En cas d'empêchement, trouvez vous-même un remplaçant parmi les autres parents, puis contactez l'équipe Ménage **par mail** pour qu'elle mette le planning à jour. »
- Score carte : nombre de créneaux réalisés / attendus + barre de progression, avec le détail **Ménage / Lessive**
- Prochain créneau (date + type)
- Liste des créneaux **À venir (X)** avec une carte par créneau (l'onglet « Historique » a été supprimé — les réalisés sont dans la section « Réalisés cette année »)
- **Interrupteur « Notifications automatiques »** : le parent peut désactiver les rappels par email
- Lien **« Tuto ménage »** dans la sidebar et en bas de page (voir 4.8)
- **Responsive** : la vue s'adapte aux petits écrans (sidebar masquée, cartes empilées, date au-dessus du créneau)

**Pourquoi aucune action dans l'app ?** Toute la communication se fait par mail (plus de contact WhatsApp pour l'équipe Ménage). L'app ne gère pas les échanges ni les annulations.

### 4.7 Équipe Ménage — Détail d'une famille

Écran ouvert par le bouton **« Détail »** de la liste des familles (remplace l'ancien « Historique »).

![Détail famille](./maquettes/screenshots/07-detail-famille.png)

**Éléments affichés :**
- Identité : parents, enfants, campagne en cours
- **Deux blocs d'avancement distincts** (Ménage / Lessive) avec barres réalisés/planifiés et statut
- **Quotas de la famille** : ménage / an et lessive / an, **modifiables par l'équipe Ménage depuis cet écran** (override du quota global ; le défaut reste affiché)
- **Notifications** : interrupteur « Notification automatique pour cette famille » — **non modifiable par l'équipe Ménage** (géré par le parent dans sa vue et par l'admin Django)
- **Créneaux de la famille** : tableau date / type / horaire / état

### 4.8 Parent — Tuto ménage

Page d'aide accessible depuis la sidebar du parent (« Tuto ménage ») et depuis le pied de page de « Mon ménage ».

![Tuto ménage](./maquettes/screenshots/08-tuto-menage.png)

**Étapes présentées :** voir mes créneaux · le jour venu · empêchement (trouver un remplaçant, prévenir l'équipe Ménage par mail) · notifications (désactivables) · une question ? (contact par mail).

> ⚠️ Contenu du tuto à valider avec l'équipe Ménage (texte rédigé à partir de la spec).

---

## 5. Cas particulier : absences et remplacements

**Scénario type :** la Famille Martin s'est vue affecter un créneau ménage le mardi 23 mars. Mais M. Martin ne peut pas venir ce jour-là (raison perso, professionnel, autre engagement).

**Processus attendu :**

1. M. Martin contacte **lui-même** les autres parents de l'école (en général via WhatsApp) pour trouver quelqu'un qui accepte de prendre le créneau.
2. Quand il a trouvé un remplaçant (ex : la Famille Moreau accepte de prendre), il **prévenir l'équipe Ménage** par WhatsApp ou par mail.
3. L'équipe Ménage se connecte sur le calendrier, clique sur le créneau du 23 mars et le **réaffecte** à la Famille Moreau.
4. Le planning est à jour.

**Pourquoi pas dans l'app ?** La Calandreta utilise déjà WhatsApp pour la communication entre parents. L'équipe Ménage veut éviter de doubler les canaux. Une messagerie dans l'app ajouterait de la complexité sans valeur.

---

## 6. Algorithme de répartition

Le bouton « Lancer la répartition » sur le tableau de bord applique l'algorithme suivant :

**Règle de janvier.** L'affectation automatique est lancée en janvier. Au 1ᵉʳ janvier, tous les créneaux sont censés être affectés. Pour les dates restantes : les familles qui ont déjà fait tous leurs jours sont ignorées ; on attribue les dates restantes aux familles qui ont encore des jours à faire.

**Étape 1 — Définir la période.**
- Date de début : `aujourd'hui` (par défaut) ou la date saisie dans Paramètres
- Date de fin : dernier créneau de la campagne (par défaut) ou la date saisie dans Paramètres
- L'algorithme **ignore** tous les créneaux hors de cette période et **tous les créneaux déjà affectés**

**Étape 2 — Lister les créneaux à répartir.**
Ce sont les créneaux `Ménage` ou `Lessive` de la période qui n'ont pas encore de famille affectée.

**Étape 3 — Attribuer en boucle.**
Pour chaque créneau de la liste :
- Choisir la famille suivante dans l'ordre (round-robin / « tour à tour »)
- Sauter les familles qui ont déjà atteint leur quota annuel
- Affecter la famille retenue au créneau
- Recommencer

**Étape 4 — Arrêter.**
Quand la liste est vide ou que toutes les familles ont atteint leur quota.

**Important :** les créneaux déjà passés dans le planning ne sont **jamais** considérés comme « à répartir ». Seule l'équipe Ménage peut les modifier (correction manuelle depuis le calendrier).

---

## 7. Périmètre et hors scope

### ✅ Dans le périmètre V1

- Import d'un `.ods` listant les jours d'ouverture (équipe Ménage)
- Génération automatique des créneaux ménage + lessive
- Répartition automatique « tour à tour par famille » avec période configurable
- Réaffectation manuelle d'un créneau (équipe Ménage)
- Correction manuelle d'un créneau passé (équipe Ménage uniquement)
- Vue lecture seule pour les parents (avec score et historique)
- Liste des familles avec double barre d'avancement (équipe Ménage)
- Calendrier mensuel avec créneaux ménage + lessive (équipe Ménage)
- Tableau de bord avec KPI campagne (équipe Ménage)
- Configuration des quotas (Admin) — quotas globaux **et quotas par famille**
- Notifications automatiques : rappel aux familles (désactivable par famille) et alerte du samedi à l'équipe Ménage (créneaux non planifiés dans les 2 prochaines semaines)
- Écran **Détail** d'une famille (remplace l'ancien « Historique »)
- **Tuto ménage** pour les parents
- Vue Parent responsive
- Authentification partagée avec le module Inscriptions

### ❌ Hors périmètre V1

- ❌ Système d'échanges en ligne entre familles
- ❌ Système de validation par les parents (« je confirme venir »)
- ❌ Application mobile native
- ❌ Synchronisation avec un calendrier externe (Google Calendar, etc.)
- ❌ Module « goûter »
- ❌ Module « cantine », « garderie » et tout autre type de créneau
- ❌ Gestion des familles recomposées avec gardes alternées
- ❌ Échange en ligne entre familles / annulation d'un créneau par le parent
- ❌ Contact WhatsApp avec l'équipe Ménage (mail uniquement)

---

## 8. Retours de l'équipe Ménage (v3.0)

Réponses issues du document relu `specifications-fonctionnelles-menage-relues.md` et des commentaires complémentaires :

1. **Créneaux** : la liste de tous les créneaux est renseignée dans un fichier Excel/ODS (`jours-26-27.ods`, déjà fourni).
2. **Répartition automatique** : activée manuellement par l'équipe Ménage. Le barème horaire est le même pour toutes les familles. L'équipe peut corriger après coup les créneaux affectés automatiquement.
3. **Algorithme** : au 1ᵉʳ janvier, tous les créneaux sont censés être affectés. Pour les dates restantes, les familles ayant déjà fait tous leurs jours sont ignorées ; les dates restantes sont attribuées aux familles qui ont encore des jours à faire.
4. **Quotas** : chaque famille a un nombre de créneaux par an défini dans les paramètres ; **réglable par famille**.
5. **Lessive** : générée automatiquement pour les mardis et vendredis ; l'équipe peut corriger ensuite.
6. **Monoparentales** : quota divisé par 2 (confirmé).
7. **Familles** : ménage et lessive affichés distinctement ; l'action « Détail » remplace « Historique ».
8. **Notification samedi** : l'équipe Ménage est notifiée le samedi s'il reste des créneaux non planifiés dans les 2 prochaines semaines (ménage et lessive).
9. **Vue Parent** : pas de contact WhatsApp pour l'équipe Ménage (mail uniquement) ; plus d'onglet Historique ; notifications automatiques désactivables ; tuto ménage ajouté ; travail responsive.

**⚠️ Point à faire préciser** : dans le document relu, la phrase « Dans la répartition automatique, il ne faut affecter que les créneaux qui ont… » est **incomplète**. Lecture proposée : « …qui n'ont pas encore été affectés ». À confirmer avec l'équipe Ménage.

---

*Document maintenu par Hermes (assistant de Seba). Maquettes associées : `maquettes/`. Modèle de données proposé : `modele/modele-donnees-proposition.md`. Note de session : `notes-code-menage-2026-08-14.md`.*
