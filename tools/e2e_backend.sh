#!/bin/sh
# Démarre le backend Django pour les tests e2e.
# 1. (re)crée la base e2e isolée (hors dépôt) ;
# 2. lance le serveur sur 127.0.0.1:8000 avec les settings e2e.
set -e

REPO_ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$REPO_ROOT"

if [ -z "${PYTHON:-}" ]; then
    if [ -x /home/hermes/.venvs/calcas-dashboard/bin/python ]; then
        PYTHON=/home/hermes/.venvs/calcas-dashboard/bin/python
    else
        PYTHON=python3
    fi
fi
export DJANGO_SETTINGS_MODULE=project.e2e_settings
export PYTHONUNBUFFERED=1
# E2E_DB_PATH reste optionnel : project.e2e_settings calcule un chemin
# temporaire par défaut. Ne pas exporter de valeur vide.
if [ -n "${E2E_DB_PATH:-}" ]; then
    export E2E_DB_PATH
fi

"$PYTHON" tools/e2e_prepare.py

PORT="${E2E_BACKEND_PORT:-8000}"
exec "$PYTHON" manage.py runserver "127.0.0.1:${PORT}" --noreload --settings=project.e2e_settings
