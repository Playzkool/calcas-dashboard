"""Crée / répare les familles du module Ménage à partir des données existantes."""

from django.core.management.base import BaseCommand

from cleaning.services import sync_all_families


class Command(BaseCommand):
    help = (
        "Crée ou répare les familles à partir des élèves et de leurs représentants "
        "légaux. Idempotent : peut être relancé sans effet de bord."
    )

    def handle(self, *args, **options):
        report = sync_all_families()
        self.stdout.write(
            "Rapport de synchronisation des familles : "
            f"familles créées={report['families_created']}, "
            f"membres créés={report['members_created']}, "
            f"familles fusionnées={report['families_merged']}"
        )
