# Module Ménage — documentation de référence

Documents rédigés et validés avec l'équipe Ménage / Seba (source : dossier Nextcloud Calandreta, copiés ici pour être versionnés avec le code).

| Document | Contenu |
|---|---|
| [`specifications-fonctionnelles-menage.md`](specifications-fonctionnelles-menage.md) | Spécifications fonctionnelles v3 (retours équipe Ménage intégrés) — référence métier |
| [`specifications-fonctionnelles-menage-relues.md`](specifications-fonctionnelles-menage-relues.md) | Retour annoté du métier (v1 avec réponses inline) |
| [`note-synthese-technique.md`](note-synthese-technique.md) | Architecture, stack, API, plan technique |
| [`modele/modele-donnees-proposition.md`](modele/modele-donnees-proposition.md) | Modèle de données proposé |
| [`plan-developpement-menage.md`](plan-developpement-menage.md) | Découpage en 5 étapes (adoption progressive) et décisions actées |
| [`notes-code-menage-2026-08-14.md`](notes-code-menage-2026-08-14.md) | Note de session de développement (décisions, todo) |
| [`maquettes/index.md`](maquettes/index.md) | Index des 8 maquettes HTML + captures `maquettes/screenshots/` |

## Repères

- 1 projet Django `calcas-dashboard`, 2 apps métier : `registration` (inscriptions, inchangée) + `cleaning` (ménage).
- Rôles : `LegalRepresentative` (parent), `RegistrationSupervisor` (équipe pédagogique), groupe `menage_team` (équipe Ménage, sans `is_staff` — app React uniquement). Les paramètres (quotas, etc.) se gèrent dans l'admin Django (`is_superuser`).
- Source des jours d'ouverture : `jours-26-27.ods` (1 feuille, 140 dates `JJ/MM/AA`, 01/09/2026 → 02/07/2027) → 140 créneaux ménage + 71 lessives (mardi/vendredi) = 211.
