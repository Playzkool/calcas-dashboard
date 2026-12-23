"""Settings isolés pour les tests end-to-end Playwright.

Objectifs :
- ne jamais toucher à la base `db.sqlite3` du dépôt ni au fichier `.env` ;
- utiliser une base SQLite jetable (E2E_DB_PATH, hors dépôt) ;
- autoriser le serveur de dev Vite (127.0.0.1:5173) à taper l'API Django.

Les variables d'environnement sont posées AVANT l'import de `project.settings`
car ce dernier lit `os.environ["SECRET_KEY"]` et appelle `load_dotenv()`
(sans écraser les variables déjà définies).
"""

import os
import tempfile

# ── Neutralisation du chargement de `.env` ───────────────────────────────────
# `project.settings` appelle `load_dotenv()` à l'import : on neutralise cet
# appel pour que la suite e2e ne lise JAMAIS le fichier `.env` du dépôt.
# Les variables e2e ci-dessous suffisent et ne sont jamais écrasées.
import dotenv as _dotenv


def _no_dotenv(*_args, **_kwargs):  # noqa: ANN001, ANN202
    """Remplace `load_dotenv()` : le fichier `.env` n'est jamais lu en e2e."""
    return False


_dotenv.load_dotenv = _no_dotenv  # type: ignore[assignment]

# ── Variables d'environnement (avant l'import de project.settings) ───────────
os.environ.setdefault("SECRET_KEY", "e2e-only-secret-key-not-for-production")
os.environ.setdefault("DEBUG", "True")
os.environ.setdefault("ALLOWED_HOSTS", "127.0.0.1,localhost")
os.environ.setdefault("USE_SQLITE", "True")
os.environ.setdefault(
    "CSRF_TRUSTED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"
)

from project.settings import *  # noqa: F401,F403,E402

# ── Base de données jetable (hors dépôt) ─────────────────────────────────────
# `tools/e2e_prepare.py` lit cette même constante : une seule source de vérité.
E2E_DB_PATH = os.environ.get("E2E_DB_PATH") or os.path.join(
    tempfile.gettempdir(), "calcas-e2e", "e2e.sqlite3"
)

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": E2E_DB_PATH,
    }
}

DEBUG = True

ALLOWED_HOSTS = ["127.0.0.1", "localhost", "testserver"]

_frontend_port = os.environ.get("E2E_FRONTEND_PORT", "5173")
_backend_port = os.environ.get("E2E_BACKEND_PORT", "8000")
CSRF_TRUSTED_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
    f"http://127.0.0.1:{_frontend_port}",
    f"http://localhost:{_frontend_port}",
    f"http://127.0.0.1:{_backend_port}",
    f"http://localhost:{_backend_port}",
]

# Le serveur Django doit répondre au proxy Vite (Host: 127.0.0.1:5173).
INTERNAL_IPS = ["127.0.0.1"]

# Whitenoise avec le manifest compressé échoue si le manifest n'a pas été
# construit ; on garde le stockage statique standard pour l'e2e.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}

# Le throttling anonyme (10/min) rend la suite instable (chaque connexion
# screen + chaque GET anonyme compte). On l'élargit pour l'e2e uniquement.
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {"anon": "1000/min"},
}
