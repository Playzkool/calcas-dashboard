"""Signaux : rattachement automatique des familles.

Whenever un élève ou un lien élève/représentant légal change, on synchronise
la famille correspondante. Les exceptions sont loguées et jamais propagées
(migrations, chargement de fixtures, imports partiels...).
"""

import logging

from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from cleaning.services import sync_all_families, sync_family_for_pupil
from registration.models import Pupil, PupilLegalRepresentative

logger = logging.getLogger("cleaning")


def _safe_sync(pupil):
    if pupil is None:
        return
    try:
        sync_family_for_pupil(pupil)
    except Exception:
        logger.exception(
            "Sync famille impossible pour l'élève #%s", getattr(pupil, "pk", "?")
        )


@receiver(post_save, sender=Pupil, dispatch_uid="cleaning_sync_pupil_save")
def sync_on_pupil_save(sender, instance, **kwargs):
    _safe_sync(instance)


@receiver(post_save, sender=PupilLegalRepresentative, dispatch_uid="cleaning_sync_plr_save")
def sync_on_plr_save(sender, instance, **kwargs):
    _safe_sync(instance.pupil)


@receiver(post_delete, sender=PupilLegalRepresentative, dispatch_uid="cleaning_sync_plr_delete")
def sync_on_plr_delete(sender, instance, **kwargs):
    _safe_sync(instance.pupil)


def rebuild_all_families():
    """Point d'entrée de la commande de management (pas de signal)."""
    return sync_all_families()
