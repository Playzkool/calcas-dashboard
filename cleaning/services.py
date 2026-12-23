"""Règles métier du module Ménage (affectations, familles, import .ods)."""

import logging
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction

from cleaning.models import (
    CleaningCampaign,
    CleaningSlot,
    CleaningSlotType,
    Family,
    FamilyCleaningAssignment,
    FamilyMember,
)
from registration.models import Pupil, PupilLegalRepresentative

logger = logging.getLogger("cleaning")

MENAGE_CODE = CleaningSlotType.CODE_MENAGE
LESSIVE_CODE = CleaningSlotType.CODE_LESSIVE

# ── Affectations ──────────────────────────────────────────────────────────────


def _slot_type_code(slot):
    return slot.slot_type.code


@transaction.atomic
def assign_family(slot, family):
    """Affecte une famille à un créneau en respectant les règles solo/binôme.

    Ménage : 0 affectation -> 1.0 ; 1 affectation -> conversion en binôme (0.5/0.5) ;
    2 affectations -> erreur. Lessive : 1 seule famille à 1.0.
    """
    code = _slot_type_code(slot)
    assignments = list(slot.assignments.select_related("family").all())

    if any(a.family_id == family.id for a in assignments):
        raise ValidationError("Famille déjà affectée à ce créneau.")

    if code == LESSIVE_CODE:
        if assignments:
            raise ValidationError("Lessive déjà affectée")
        return FamilyCleaningAssignment.objects.create(
            slot=slot, family=family, share=Decimal("1.0")
        )

    if code == MENAGE_CODE:
        if len(assignments) == 0:
            return FamilyCleaningAssignment.objects.create(
                slot=slot, family=family, share=Decimal("1.0")
            )
        if len(assignments) == 1:
            first = assignments[0]
            if first.share == Decimal("1.0"):
                # Conversion solo -> binôme.
                first.share = Decimal("0.5")
                first.save(update_fields=["share"])
                return FamilyCleaningAssignment.objects.create(
                    slot=slot, family=family, share=Decimal("0.5")
                )
            # Binôme incomplet : on complète à 0.5.
            return FamilyCleaningAssignment.objects.create(
                slot=slot, family=family, share=Decimal("0.5")
            )
        raise ValidationError("Créneau déjà complet (binôme)")

    raise ValidationError("Type de créneau inconnu.")


@transaction.atomic
def unassign(assignment):
    """Supprime une affectation.

    Si un binôme perd une famille, l'autre famille récupère la part complète
    (1.0) : le créneau redevient un solo.
    """
    slot = assignment.slot
    assignment.delete()
    remaining = list(slot.assignments.all())
    if len(remaining) == 1 and remaining[0].share != Decimal("1.0"):
        remaining[0].share = Decimal("1.0")
        remaining[0].save(update_fields=["share"])


# ── Familles ──────────────────────────────────────────────────────────────────


def _representatives_of_pupil(pupil):
    return list(
        PupilLegalRepresentative.objects.filter(pupil=pupil)
        .select_related("legal_representative")
        .order_by("id")
    )


def _family_of(legal_representative):
    member = FamilyMember.objects.filter(
        legal_representative=legal_representative
    ).select_related("family").first()
    return member.family if member else None


def _merge_families(target, sources, report):
    """Fusionne `sources` dans `target` sans casser les affectations existantes."""
    for source in sources:
        if source.pk == target.pk:
            continue
        # Déplace les affectations (évite la violation d'unicité slot/famille).
        for assignment in list(source.assignments.all()):
            if FamilyCleaningAssignment.objects.filter(
                slot=assignment.slot, family=target
            ).exists():
                assignment.delete()
            else:
                assignment.family = target
                assignment.save(update_fields=["family"])
        # Déplace les membres.
        FamilyMember.objects.filter(family=source).update(family=target)
        if not FamilyMember.objects.filter(family=source).exists():
            source.delete()
            report["families_merged"] += 1
    return target


@transaction.atomic
def sync_family_for_pupil(pupil):
    """Rattache les représentants légaux d'un élève à une famille commune.

    Retourne un dict de rapport (vide si rien à faire).
    """
    report = {
        "families_created": 0,
        "members_created": 0,
        "families_merged": 0,
    }

    links = _representatives_of_pupil(pupil)
    if not links:
        return report

    representatives = [link.legal_representative for link in links]
    families = []
    for rep in representatives:
        fam = _family_of(rep)
        if fam is not None and fam not in families:
            families.append(fam)

    if families:
        # La plus ancienne famille gagne ; les autres sont fusionnées dedans.
        target = sorted(families, key=lambda f: (f.created_at, f.pk))[0]
        others = [f for f in families if f.pk != target.pk]
        if others:
            _merge_families(target, others, report)
    else:
        target = Family.objects.create(name=pupil.lastname or "")
        report["families_created"] += 1

    for rep in representatives:
        if not FamilyMember.objects.filter(legal_representative=rep).exists():
            FamilyMember.objects.create(family=target, legal_representative=rep)
            report["members_created"] += 1

    return report


def sync_all_families():
    """Reconstruit/répare toutes les familles à partir des élèves + représentants."""
    report = {
        "families_created": 0,
        "members_created": 0,
        "families_merged": 0,
    }
    for pupil in Pupil.objects.order_by("id"):
        sub = sync_family_for_pupil(pupil)
        for key in report:
            report[key] += sub.get(key, 0)
    return report


# ── Import .ods ───────────────────────────────────────────────────────────────

ODS_CONTENT_PATH = "content.xml"

NS_TABLE = "urn:oasis:names:tc:opendocument:xmlns:table:1.0"
NS_TEXT = "urn:oasis:names:tc:opendocument:xmlns:text:1.0"
NS_OFFICE = "urn:oasis:names:tc:opendocument:xmlns:office:1.0"

MAX_REPEAT = 1024  # garde-fou contre les répétitions absurdes


class InvalidOdsFile(Exception):
    """Le fichier fourni n'est pas un .ods exploitable."""


def parse_ods_dates(file_bytes):
    """Retourne la liste des dates trouvées dans un .ods (JJ/MM/AA).

    Utilise uniquement la stdlib (zipfile + ElementTree).
    """
    import io

    try:
        zf = zipfile.ZipFile(io.BytesIO(file_bytes))
    except (zipfile.BadZipFile, OSError) as exc:
        raise InvalidOdsFile("Fichier .ods invalide ou illisible.") from exc

    try:
        content = zf.read(ODS_CONTENT_PATH)
    except KeyError as exc:
        raise InvalidOdsFile("Fichier .ods invalide : content.xml absent.") from exc

    try:
        root = ET.fromstring(content)
    except ET.ParseError as exc:
        raise InvalidOdsFile("Fichier .ods invalide : XML illisible.") from exc

    dates = []
    for table in root.iter(f"{{{NS_TABLE}}}table"):
        for row in table.findall(f"{{{NS_TABLE}}}table-row"):
            row_repeat = _row_repeat(row)
            for cell in row.findall(f"{{{NS_TABLE}}}table-cell"):
                col_repeat = _col_repeat(cell)
                value = _cell_text(cell)
                if not value:
                    continue
                parsed = _parse_date(value)
                if parsed is None:
                    continue
                repeats = min(row_repeat * col_repeat, MAX_REPEAT)
                dates.extend([parsed] * max(1, repeats))
    if not dates:
        raise InvalidOdsFile("Aucune date exploitable trouvée dans le fichier .ods.")
    return dates


def _row_repeat(element):
    try:
        return max(1, int(element.get(f"{{{NS_TABLE}}}number-rows-repeated", "1")))
    except (TypeError, ValueError):
        return 1


def _col_repeat(element):
    try:
        return max(1, int(element.get(f"{{{NS_TABLE}}}number-columns-repeated", "1")))
    except (TypeError, ValueError):
        return 1


def _cell_text(cell):
    """Texte de la cellule ; retombe sur office:date-value si le texte est vide."""
    text = "".join(cell.itertext()).strip()
    if text:
        return text
    date_value = cell.get(f"{{{NS_OFFICE}}}date-value")
    if date_value:
        return date_value
    return ""


def _parse_date(value):
    value = value.strip()
    for fmt in ("%d/%m/%y", "%d/%m/%Y"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            continue
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def campaign_name_for(dates):
    """Nom de campagne déduit des dates : '2026-2027'."""
    min_year = min(dates).year
    return f"{min_year}-{min_year + 1}"


def _lessive_weekday(day):
    """Jours de lessive : mardi (1) et vendredi (4)."""
    return day.weekday() in (1, 4)


@transaction.atomic
def import_slots_from_ods(file_bytes):
    """Importe les créneaux d'un .ods. N'ajoute que ce qui manque.

    Retourne un dict de rapport.
    """
    dates = parse_ods_dates(file_bytes)
    dates = sorted(set(dates))

    name = campaign_name_for(dates)
    campaign, created = CleaningCampaign.objects.get_or_create(
        name=name,
        defaults={
            "start_date": dates[0],
            "end_date": dates[-1],
        },
    )

    menage_type = CleaningSlotType.objects.filter(code=MENAGE_CODE).first()
    if menage_type is None:
        menage_type = CleaningSlotType.objects.create(
            code=MENAGE_CODE, label="Ménage", allows_binome=True
        )
    lessive_type = CleaningSlotType.objects.filter(code=LESSIVE_CODE).first()
    if lessive_type is None:
        lessive_type = CleaningSlotType.objects.create(
            code=LESSIVE_CODE, label="Lessive", allows_binome=False
        )

    report = {
        "created_menage": 0,
        "created_lessive": 0,
        "skipped_menage": 0,
        "skipped_lessive": 0,
        "campaign": {"id": campaign.id, "name": campaign.name},
    }

    for day in dates:
        _, was_created = CleaningSlot.objects.get_or_create(
            campaign=campaign,
            date=day,
            slot_type=menage_type,
        )
        if was_created:
            report["created_menage"] += 1
        else:
            report["skipped_menage"] += 1

        if _lessive_weekday(day):
            _, was_created = CleaningSlot.objects.get_or_create(
                campaign=campaign,
                date=day,
                slot_type=lessive_type,
            )
            if was_created:
                report["created_lessive"] += 1
            else:
                report["skipped_lessive"] += 1

    return report
