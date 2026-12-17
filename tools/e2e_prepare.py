#!/usr/bin/env python
"""Préparation de la base de test e2e (isolée du dépôt).

Recréation complète de la base `E2E_DB_PATH` :
- migrations ;
- utilisateur `menage_e2e` (groupe `menage_team`, non is_staff) ;
- utilisateur `parent_e2e` (représentant légal, pour les tests de sécurité) ;
- familles : `Dupont` (élève à 2 représentants), `Martin` (élève à 1
  représentant → monoparentale déduite), `Bernard` (1 représentant) ;
- campagne `2026-2027` (sans créneau : l'import .ods les crée).

Lancement :
    python tools/e2e_prepare.py
(ou via `npm run test:e2e` dans apps_js/calcas-dashboard)
"""

import os
import pathlib
import sys

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "project.e2e_settings")

import django  # noqa: E402

django.setup()

from project.e2e_settings import E2E_DB_PATH  # noqa: E402

os.environ["E2E_DB_PATH"] = E2E_DB_PATH

from django.contrib.auth.models import Group, User  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.db import connection  # noqa: E402

from cleaning.models import CleaningCampaign  # noqa: E402
from registration.models import (  # noqa: E402
    LegalRepresentative,
    Pupil,
    PupilLegalRepresentative,
)

MENAGE_PASSWORD = "e2e-menage-2026"
PARENT_PASSWORD = "e2e-parent-2026"


def reset_database():
    """Supprime puis recrée la base e2e."""
    path = os.environ["E2E_DB_PATH"]
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
    connection.close()
    if os.path.exists(path):
        os.remove(path)
    call_command("migrate", interactive=False, verbosity=1)


def make_user(username, password):
    user, created = User.objects.get_or_create(
        username=username, defaults={"email": f"{username}@e2e.local"}
    )
    if created:
        user.set_password(password)
        user.save()
    user.is_staff = False
    user.is_superuser = False
    user.save()
    return user


def make_representative(username, password, firstname, lastname):
    user = make_user(username, password)
    rep, _ = LegalRepresentative.objects.get_or_create(
        user=user, defaults={"firstname": firstname, "lastname": lastname}
    )
    rep.firstname = firstname
    rep.lastname = lastname
    rep.save()
    return rep


def seed():
    # ── Groupe équipe Ménage ────────────────────────────────────────────────
    group, _ = Group.objects.get_or_create(name="menage_team")
    menage = make_user("menage_e2e", MENAGE_PASSWORD)
    menage.groups.add(group)
    menage.save()

    # ── Un représentant légal (rôle legal_representative) ──────────────────
    make_representative("parent_e2e", PARENT_PASSWORD, "Claire", "Parent")

    # ── Élèves + représentants légaux → familles automatiques ───────────────
    # (les signaux de `cleaning` créent les familles et les rattachements)
    dupont_a = make_representative("dupont_a", "e2e-parent-2026", "Sophie", "Dupont")
    dupont_b = make_representative("dupont_b", "e2e-parent-2026", "Paul", "Dupont")
    martin = make_representative("martin_rep", "e2e-parent-2026", "Claire", "Martin")
    bernard = make_representative("bernard_rep", "e2e-parent-2026", "Marc", "Bernard")

    leo = Pupil.objects.create(firstname="Léo", lastname="Dupont")
    nina = Pupil.objects.create(firstname="Nina", lastname="Martin")
    tom = Pupil.objects.create(firstname="Tom", lastname="Bernard")

    PupilLegalRepresentative.objects.create(pupil=leo, legal_representative=dupont_a)
    PupilLegalRepresentative.objects.create(pupil=leo, legal_representative=dupont_b)
    PupilLegalRepresentative.objects.create(pupil=nina, legal_representative=martin)
    PupilLegalRepresentative.objects.create(pupil=tom, legal_representative=bernard)

    # ── Campagne de la saison (sans créneau : l'import .ods les crée) ───────
    CleaningCampaign.objects.get_or_create(
        name="2026-2027",
        defaults={"start_date": "2026-09-01", "end_date": "2027-07-02"},
    )

    from cleaning.models import Family

    print("── Base e2e prête ──")
    print(f"  base      : {os.environ['E2E_DB_PATH']}")
    print(f"  ménage    : menage_e2e / {MENAGE_PASSWORD} (groupe menage_team)")
    print(f"  parent    : parent_e2e / {PARENT_PASSWORD}")
    for family in Family.objects.all():
        print(
            f"  famille   : {family.name} "
            f"(membres={family.member_count}, monoparentale={family.is_single_parent})"
        )


if __name__ == "__main__":
    reset_database()
    seed()
