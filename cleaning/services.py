"""Règles métier du module Ménage (affectations, familles, import .ods)."""

import logging
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta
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


# ── Quotas et progression ─────────────────────────────────────────────────────


def get_cleaning_settings():
    from cleaning.models import CleaningSettings

    return CleaningSettings.get_solo()


def effective_quota(family, slot_type_code, settings=None):
    """Quota annuel effectif de la famille pour un type de créneau.

    Override famille s'il est défini, sinon quota global (÷2 si monoparentale).
    """
    if settings is None:
        settings = get_cleaning_settings()
    if slot_type_code == MENAGE_CODE:
        override = family.quota_menage_override
        global_quota = settings.quota_menage
    elif slot_type_code == LESSIVE_CODE:
        override = family.quota_lessive_override
        global_quota = settings.quota_lessive
    else:
        raise ValidationError("Type de créneau inconnu.")

    if override is not None:
        return Decimal(override)
    quota = Decimal(global_quota)
    if family.is_single_parent:
        quota = quota / Decimal(2)
    return quota


def _progress_for_type(family, slot_type_code, attendu, today):
    assignments = FamilyCleaningAssignment.objects.filter(
        family=family, slot__slot_type__code=slot_type_code
    ).select_related("slot")
    realise = Decimal("0")
    planifie = Decimal("0")
    for assignment in assignments:
        if assignment.slot.date < today:
            realise += assignment.share
        else:
            planifie += assignment.share
    if realise >= attendu:
        status = "termine"
    elif realise + planifie >= attendu:
        status = "planifie"
    else:
        status = "non_planifie"
    return {
        "realise": realise,
        "planifie": planifie,
        "attendu": attendu,
        "status": status,
    }


def family_progress(family, settings=None, today=None):
    """Progression ménage et lessive d'une famille."""
    if settings is None:
        settings = get_cleaning_settings()
    if today is None:
        today = date.today()
    return {
        MENAGE_CODE: _progress_for_type(
            family,
            MENAGE_CODE,
            effective_quota(family, MENAGE_CODE, settings),
            today,
        ),
        LESSIVE_CODE: _progress_for_type(
            family,
            LESSIVE_CODE,
            effective_quota(family, LESSIVE_CODE, settings),
            today,
        ),
    }


def _person_name(person):
    firstname = (person.firstname or "").strip()
    lastname = (person.lastname or "").strip()
    full = f"{firstname} {lastname}".strip()
    if full:
        return full
    return person.user.username if person.user else ""


def family_parents(family):
    """Noms 'Prénom Nom' des représentants légaux de la famille."""
    members = family.members.select_related(
        "legal_representative__user"
    ).order_by("id")
    return [_person_name(m.legal_representative) for m in members]


def family_pupils(family):
    """Élèves liés aux représentants légaux de la famille."""
    rep_ids = list(
        family.members.values_list("legal_representative_id", flat=True)
    )
    if not rep_ids:
        return []
    pupil_ids = (
        PupilLegalRepresentative.objects.filter(legal_representative_id__in=rep_ids)
        .values_list("pupil_id", flat=True)
        .distinct()
    )
    pupils = Pupil.objects.filter(pk__in=list(pupil_ids)).order_by("id")
    return [f"{p.firstname} {p.lastname}".strip() for p in pupils]


def active_families_count():
    """Familles ayant au moins un élève rattaché à un de leurs représentants."""
    from registration.models import PupilLegalRepresentative

    family_ids = (
        PupilLegalRepresentative.objects.filter(
            legal_representative__family_member__isnull=False
        )
        .values_list("legal_representative__family_member__family_id", flat=True)
        .distinct()
    )
    return Family.objects.filter(pk__in=list(family_ids)).count()


def dashboard_campaign():
    """Campagne active, sinon celle du dernier créneau, sinon la dernière créée."""
    campaigns = list(CleaningCampaign.objects.all().order_by("-start_date", "-id"))
    for campaign in campaigns:
        if campaign.is_active:
            return campaign
    latest_slot = (
        CleaningSlot.objects.select_related("campaign").order_by("-date", "-id").first()
    )
    if latest_slot is not None:
        return latest_slot.campaign
    return campaigns[0] if campaigns else None


def dashboard_payload(today=None):
    """Données du tableau de bord Ménage."""
    if today is None:
        today = date.today()
    campaign = dashboard_campaign()

    if campaign is None:
        return {
            "campaign": None,
            "kpis": {
                "total_slots": 0,
                "assigned_slots": 0,
                "unassigned_slots": 0,
                "active_families": active_families_count(),
            },
            "progress": {
                MENAGE_CODE: {"total": 0, "assigned": 0, "unassigned": 0},
                LESSIVE_CODE: {"total": 0, "assigned": 0, "unassigned": 0},
            },
            "alerts": {
                "unassigned_next_two_weeks": {MENAGE_CODE: 0, LESSIVE_CODE: 0},
                "unassigned_slots": [],
            },
        }

    slots = list(
        CleaningSlot.objects.filter(campaign=campaign)
        .select_related("slot_type")
        .prefetch_related("assignments")
        .order_by("date", "slot_type__code", "id")
    )

    total_slots = len(slots)
    assigned_slots = sum(1 for s in slots if len(s.assignments.all()) > 0)
    unassigned_slots = total_slots - assigned_slots

    progress = {
        MENAGE_CODE: {"total": 0, "assigned": 0, "unassigned": 0},
        LESSIVE_CODE: {"total": 0, "assigned": 0, "unassigned": 0},
    }
    horizon = today + timedelta(days=14)
    next_two_weeks = {MENAGE_CODE: 0, LESSIVE_CODE: 0}
    alert_slots = []

    for slot in slots:
        code = slot.slot_type.code
        if code not in progress:
            progress[code] = {"total": 0, "assigned": 0, "unassigned": 0}
        has_assignment = len(slot.assignments.all()) > 0
        progress[code]["total"] += 1
        if has_assignment:
            progress[code]["assigned"] += 1
        else:
            progress[code]["unassigned"] += 1
            if today <= slot.date <= horizon:
                next_two_weeks[code] = next_two_weeks.get(code, 0) + 1
                alert_slots.append(slot)

    alert_payload = [
        {
            "id": slot.id,
            "date": slot.date.isoformat(),
            "slot_type": slot.slot_type.code,
            "slot_type_label": slot.slot_type.label,
        }
        for slot in sorted(alert_slots, key=lambda s: (s.date, s.id))[:20]
    ]

    return {
        "campaign": {"id": campaign.id, "name": campaign.name},
        "kpis": {
            "total_slots": total_slots,
            "assigned_slots": assigned_slots,
            "unassigned_slots": unassigned_slots,
            "active_families": active_families_count(),
        },
        "progress": progress,
        "alerts": {
            "unassigned_next_two_weeks": next_two_weeks,
            "unassigned_slots": alert_payload,
        },
    }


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
