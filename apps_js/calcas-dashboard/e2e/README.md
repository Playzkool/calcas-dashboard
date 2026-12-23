# Tests end-to-end (Playwright) — module Ménage, étape 1 + étape 2

Validation bout-en-bout du module Ménage :
- étape 1 : import `.ods`, calendrier, affectations solo/binôme, lessive, filtres, familles, sécurité ;
- étape 2 : tableau de bord (KPI + alertes), familles/avancement, détail famille (override de quota), quotas globaux, droits API.

## Lancer la suite

```bash
cd apps_js/calcas-dashboard
npm run test:e2e            # suite complète
npm run test:e2e:ui         # mode interactif (Playwright UI)
```

La commande est **rejouable** : elle recrée à chaque fois une base SQLite
jetable hors du dépôt, démarre le backend Django (port 8000) et le serveur
Vite (port 5173), puis arrête tout à la fin.

Si les ports par défaut sont déjà occupés (p. ex. serveur de démo sur
8000/5173), la suite peut tourner sur des ports isolés sans arrêter le démo :

```bash
E2E_BACKEND_PORT=8100 E2E_FRONTEND_PORT=5273 \
E2E_DB_PATH=/tmp/calcas-e2e/e2e-alt.sqlite3 npm run test:e2e
```

(`E2E_BACKEND_PORT` / `E2E_FRONTEND_PORT` ajustent Django, le proxy Vite, le
baseURL Playwright et `CSRF_TRUSTED_ORIGINS` de `project/e2e_settings.py`.)

## Environnement isolé

| Élément | Valeur |
|---|---|
| Settings Django | `project/e2e_settings.py` (importe `project.settings`) |
| Base de données | SQLite temporaire, hors dépôt (`$TMPDIR/calcas-e2e/e2e.sqlite3`, surchargeable via `E2E_DB_PATH`) |
| `db.sqlite3` du dépôt | **jamais** touched |
| `.env` | **jamais** lu ni modifié (`load_dotenv()` neutralisé dans `project/e2e_settings.py`) |
| Backend | `http://127.0.0.1:8000` (`manage.py runserver --noreload`) |
| Frontend | `http://127.0.0.1:5173` (Vite dev, proxy `/api` → 8000) |
| Fichier `.ods` testé | `tests/fixtures/jours-26-27.ods` (surchargeable via `E2E_ODS_PATH`) |

## Données de test (créées par `tools/e2e_prepare.py`)

- `menage_e2e` / `e2e-menage-2026` — membre du groupe `menage_team`, **non** `is_staff`.
- `parent_e2e` / `e2e-parent-2026` — représentant légal (rôle `legal_representative`).
- Élèves : `Léo Dupont` (2 représentants → famille `Dupont`), `Nina Martin`
  (1 représentant → famille `Martin`, monoparentale déduite),
  `Tom Bernard` (1 représentant → famille `Bernard`).
- Campagne `2026-2027` (01/09/2026 → 02/07/2027), **sans créneau** : ce sont
  les specs qui les créent (import `.ods` ou saisie manuelle).

## Fichiers

| Fichier | Rôle |
|---|---|
| `playwright.config.ts` | config Playwright (baseURL, webServer, traces, rapport HTML) |
| `e2e/helpers.ts` | helpers : login, sélecteurs robustes, appels API |
| `e2e/01-acces.spec.ts` | (a) connexion `menage_e2e` → écran Calendrier |
| `e2e/02-import-ods.spec.ts` | (b) import du vrai `.ods` (140 + 71 = 211) et idempotence |
| `e2e/03-creneaux-affectations.spec.ts` | (c) création/suppression manuelle, (d) règles ménage, (e) règles lessive |
| `e2e/04-filtres.spec.ts` | (f) filtres type / état / famille |
| `e2e/05-familles.spec.ts` | (g) création automatique des familles (2 parents / monoparentale) |
| `e2e/06-securite.spec.ts` | (h) 403 pour les non-`menage_team`, pas d'accès à `/admin/` |
| `e2e/07-etape2-quotas-familles.spec.ts` | (i) étape 2 : sidebar (Tableau de bord / Familles / Quotas), KPI + alertes, avancement ménage/lessive + tri, détail famille (override quota puis reset, persistance après rechargement), quotas globaux (sauvegarde, persistance, remise à 8/4), 403 parent sur `/dashboard/`, `/settings/`, `/families/<id>/` |

Backend : `project/e2e_settings.py`, `tools/e2e_prepare.py`, `tools/e2e_backend.sh`
(racine du dépôt).

## Dates dédiées aux tests

Les tests de saisie manuelle utilisent des dates de décembre 2026 **hors
fichier importé** : 21/12 (création/suppression), 22/12 (binôme), 25/12
(lessive). Le fichier `jours-26-27.ods` couvre 01/12 → 18/12/2026.

## Artifacts

- `test-results/` — captures d'écran et traces des tests en échec (ignoré par git).
- `playwright-report/` — rapport HTML (ignoré par git).
