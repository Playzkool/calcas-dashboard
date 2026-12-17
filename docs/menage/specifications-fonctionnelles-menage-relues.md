# Spécifications fonctionnelles — Gestion des familles et du ménage

> **Document à faire relire par l'équipe Ménage**
> Version : 1.0 — Date : juillet 2026
> Projet non encore en production — aucune donnée réelle dans le système

---

## 1. À quoi sert ce projet ?

L'application va permettre à l'école associative de :

- **Gérer les élèves** (qui sont les enfants inscrits ?) et leurs **familles** (qui sont les parents responsables ?).
- **Suivre le ménage** : savoir combien d'heures de ménage chaque famille a effectuées, et répartition equitable des créneaux à venir entre toutes les familles.

Ce document explique ce que vous devez savoir sur la partie **familles** et **ménage**, pour validation avant le développement.

---

## 2. Qu'est-ce qu'une « famille » dans l'application ?

Dans l'application, une **famille** représente un **foyer** — c'est-à-dire un groupe de personnes qui partagent la même responsabilité parentale sur un ou plusieurs enfants inscrits à l'école.

**Exemple concret :**

| Famille | Représentants légaux | Élèves |
|---|---|---|
| Famille Dupont | M. Dupont, Mme Dupont | Antoine, Léa |
| Famille Martin | Mme Martin | Julien |
| Famille Leroux | M. Leroux, Mme Leroux | Chloé, Mohamed, Sara |

> **Une famille, ce n'est pas juste un nom.** C'est un regroupement logique qui sert à :
> - Faciliter la gestion administrative des enfants ;
> - Répartir les créneaux de ménage de façon **equitable entre foyers**.

---

## 3. Qui crée les familles dans l'application ?

**Ce n'est pas l'équipe Ménage qui crée les familles.**

Les familles sont créées par l'**équipe pédagogique** (ou éducative), au moment où elle enregistre un nouveau parent responsable. Voici le workflow :

1. L'équipe pédagogique crée une **fiche famille** (ex. : « Famille Dupont »).
2. Elle ajoute le **premier parent** (représentant légal) rattaché à cette famille.
3. Eventuellement, elle ajoute le **deuxième parent** de la même famille.
4. Elle rattache les **enfants** aux parents concernés.

C'est le même principe qu'on ne peut pas enregistrer une adresse e-mail sans savoir à qui elle appartient : on enregistre d'abord le foyer, puis les personnes qui y vivent.

L'équipe Ménage **n'a pas à créer de famille**. Elle **utilise** les familles existantes pour consulter et suivre le ménage.

---

## 4. Pourquoi le ménage est-il suivi par famille et non par parent individuel ?

Le ménage à l'école associative fonctionne sur la base de **quotas partagés par foyer**, pas par personne.

**Raisons :**

- Deux parents dans un foyer partagent la même responsabilité et les mêmes obligations : il n'est pas pertinent de suivre « 2h de ménage pour M. Dupont » et « 1h pour Mme Dupont » séparément.
- La gestion est plus simple : **1 famille = 1 crédit/débit d'heures** à suivre.
- En cas de changement de situation (un parent absent un trimestre), c'est la famille qui est relancée, pas un parent spécifique.

**Exemple :**

> La Famille Dupont a un quota de **4 créneaux par an**. Que ce soit M. ou Mme Dupont qui s'inscrive, le créneau est comptabilisé dans le solde de la Famille Dupont.

---

## 5. Comment l'équipe Ménage va-t-elle utiliser les familles ?

L'équipe Ménage pourra, depuis l'application :

- **Voir la liste de toutes les familles** de l'école.
- **Consulter le solde de ménage** de chaque famille (heures effectuées / heures attendues).
- **Répartir les créneaux de ménage** entre les familles (par exemple : distribuer les créneaux à venir en fonction de la charge de travail par famille).

> ⚠️ Le détail exact de la répartition des créneaux (fréquence, quota par famille, barème horaire) n'est pas encore défini. C'est une des questions ouvertes ci-dessous, à confirmer avec vous.

---

## 6. Questions ouvertes / à confirmer avec vous

Avant de lancer le développement, nous avons besoin de vos réponses sur les points suivants :

### 6.1. Génération et répartition des créneaux de ménage
> Comment sont générés les créneaux de ménage ? Quelle est la périodicité ? Chaque famille doit-elle effectuer un nombre fixe de créneaux par période ? Le barème horaire est-il le même pour tous ?
La liste de tous les créneaux sera renseignée dans un fichier excel.
La fonction de répartition automatique des créneaux est activée manuellement par l'équipe ménage. Le barème horaire est le même pour toutes les familles. L'équipe ménage pourra après corriger les créneaux affectées automatiquement si besoin.
Dans la répartition automatique, il ne faut affecter que les créneaux qui ont

Au premier janvier, tous les créneaux sont censés être affectés. Pour les dates restantes : les familles qui ont déjà fait tous leurs jours, le les ignore. Pour les familles qui ont encore des jours à faire : je leur attribue des dates dans les dates restantes.

fonction d'import des créneaux : 
Chaque famille a un nombre de créneaux à faire par année et ce nombre est défini dans les paramètres de l'application ménage.
L'application doit créer les jours de lessive qui sont le mardi et le vendredi. L'équipe ménage pourra corriger ces créneaux par la suite.




### 6.3. Familles mono-parent : comment les gérer ?

Pour les familles monoparentales, on divise par deux le nombre de jours demandés.

**État : à confirmer.**

---

## 7. Ce qui est déjà acté

✅ Une **famille** regroupes les représentants légaux d'un même foyer.  
✅ Les familles sont **créées par l'équipe pédagogique**, pas par le ménage.  
✅ Le suivi du ménage est **au niveau de la famille**, pas du parent individuel.  
✅ Le projet n'est **pas encore en production** — aucune donnée réelle dans le système.  
❌ La recomposition familiale complexe (familles recomposées avec gardes alternées, etc.) n'est **pas gérée** dans cette première version.

---

*Merci de votre relecture et de vos retours. N'hésitez pas à annoter ce document ou à nous poser vos questions.*
