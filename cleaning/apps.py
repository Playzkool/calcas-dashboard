from django.apps import AppConfig


class CleaningConfig(AppConfig):
    name = "cleaning"
    verbose_name = "Module Ménage"

    def ready(self):
        # Importe les signaux qui rattachent automatiquement les familles.
        from cleaning import signals  # noqa: F401
