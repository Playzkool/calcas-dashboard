"""Importe les jours d'ouverture d'un fichier .ods et crée les créneaux."""

import os

from django.core.management.base import BaseCommand, CommandError

from cleaning.services import InvalidOdsFile, import_slots_from_ods


class Command(BaseCommand):
    help = (
        "Importe un fichier .ods de jours d'ouverture et crée les créneaux ménage "
        "(1 par date) et lessive (mardi et vendredi). N'ajoute que les dates manquantes."
    )

    def add_arguments(self, parser):
        parser.add_argument("path", help="Chemin du fichier .ods à importer")

    def handle(self, *args, **options):
        path = options["path"]

        if not os.path.exists(path):
            raise CommandError(f"Fichier introuvable : {path}")
        if not path.lower().endswith(".ods"):
            raise CommandError("Le fichier doit être au format .ods.")
        if os.path.getsize(path) == 0:
            raise CommandError("Le fichier est vide.")

        try:
            with open(path, "rb") as fh:
                file_bytes = fh.read()
        except OSError as exc:
            raise CommandError(f"Fichier illisible : {exc}") from exc

        try:
            report = import_slots_from_ods(file_bytes)
        except InvalidOdsFile as exc:
            raise CommandError(str(exc)) from exc

        self.stdout.write(
            "Import terminé — campagne « "
            f"{report['campaign']['name']} » (#{report['campaign']['id']})"
        )
        self.stdout.write(
            f"Ménage : {report['created_menage']} créé(s), "
            f"{report['skipped_menage']} ignoré(s)"
        )
        self.stdout.write(
            f"Lessive : {report['created_lessive']} créé(s), "
            f"{report['skipped_lessive']} ignoré(s)"
        )
