"""Tests du module Ménage (règles d'affectation, familles, import .ods, API)."""

import os
from datetime import date, timedelta

from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from cleaning.models import (
    CleaningCampaign,
    CleaningSlot,
    CleaningSlotType,
    Family,
    FamilyCleaningAssignment,
    FamilyMember,
)
from cleaning.services import (
    InvalidOdsFile,
    assign_family,
    import_slots_from_ods,
    parse_ods_dates,
    sync_all_families,
    sync_family_for_pupil,
    unassign,
)
from registration.models import LegalRepresentative, Pupil, PupilLegalRepresentative

ODS_PATH = os.environ.get("ODS_PATH") or os.path.join(
    os.path.dirname(__file__), "..", "tests", "fixtures", "jours-26-27.ods"
)


class OutWriter:
    """Writer minimal pour capturer la sortie des commandes de management."""

    def __init__(self):
        self.lines = []

    def write(self, text):
        self.lines.append(text)

    def flush(self):
        pass


class CleaningTestMixin:
    def setUp(self):
        super().setUp()
        self.menage = CleaningSlotType.objects.get(code="menage")
        self.lessive = CleaningSlotType.objects.get(code="lessive")
        self.campaign = CleaningCampaign.objects.create(
            name="2026-2027",
            start_date=date(2026, 9, 1),
            end_date=date(2027, 7, 2),
        )

    def make_family(self, name="DUPONT"):
        return Family.objects.create(name=name)

    def make_slot(self, day=None, slot_type=None, campaign=None):
        return CleaningSlot.objects.create(
            campaign=campaign or self.campaign,
            date=day or date(2026, 9, 1),
            slot_type=slot_type or self.menage,
        )

    def make_user(self, username="user@example.com", superuser=False):
        return User.objects.create_user(
            username=username, email=username, password="x", is_superuser=superuser
        )

    def make_legal_representative(self, user, firstname="Marie", lastname="DUPONT"):
        return LegalRepresentative.objects.create(
            user=user, firstname=firstname, lastname=lastname
        )


# ── Affectations ──────────────────────────────────────────────────────────────


class AssignmentRulesTestCase(CleaningTestMixin, TestCase):
    def test_solo_assignment_share_1(self):
        slot = self.make_slot()
        family = self.make_family()
        assignment = assign_family(slot, family)
        self.assertEqual(assignment.share, 1.0)
        self.assertEqual(slot.assignments.count(), 1)

    def test_second_family_converts_solo_to_binome(self):
        slot = self.make_slot()
        f1 = self.make_family("DUPONT")
        f2 = self.make_family("MARTIN")
        first = assign_family(slot, f1)
        second = assign_family(slot, f2)
        first.refresh_from_db()
        self.assertEqual(first.share, 0.5)
        self.assertEqual(second.share, 0.5)

    def test_incomplete_binome_completed_at_half(self):
        slot = self.make_slot()
        f1 = self.make_family("A")
        f2 = self.make_family("B")
        assign_family(slot, f1)
        # Solo -> binôme avec f2
        assign_family(slot, f2)
        # On retire f2 : la famille f1 restante récupère la part complète (1.0).
        assignment_f2 = slot.assignments.get(family=f2)
        unassign(assignment_f2)
        remaining = slot.assignments.get(family=f1)
        self.assertEqual(remaining.share, 1.0)

    def test_third_family_raises(self):
        slot = self.make_slot()
        assign_family(slot, self.make_family("A"))
        assign_family(slot, self.make_family("B"))
        with self.assertRaises(ValidationError) as ctx:
            assign_family(slot, self.make_family("C"))
        self.assertIn("Créneau déjà complet (binôme)", ctx.exception.messages)

    def test_same_family_twice_raises(self):
        slot = self.make_slot()
        family = self.make_family()
        assign_family(slot, family)
        with self.assertRaises(ValidationError) as ctx:
            assign_family(slot, family)
        self.assertIn("déjà affectée", ctx.exception.messages[0])

    def test_lessive_single_family_only(self):
        slot = self.make_slot(slot_type=self.lessive)
        assign_family(slot, self.make_family("A"))
        with self.assertRaises(ValidationError) as ctx:
            assign_family(slot, self.make_family("B"))
        self.assertIn("Lessive déjà affectée", ctx.exception.messages)

    def test_lessive_share_is_1(self):
        slot = self.make_slot(slot_type=self.lessive)
        assignment = assign_family(slot, self.make_family("A"))
        self.assertEqual(assignment.share, 1.0)

    def test_unassign_removes_assignment(self):
        slot = self.make_slot()
        family = self.make_family()
        assignment = assign_family(slot, family)
        unassign(assignment)
        self.assertEqual(slot.assignments.count(), 0)
        self.assertEqual(FamilyCleaningAssignment.objects.count(), 0)

    def test_slot_status(self):
        slot = self.make_slot(day=date.today() + timedelta(days=1))
        self.assertEqual(slot.status, "a_affecter")
        assign_family(slot, self.make_family("A"))
        self.assertEqual(slot.status, "affecte")

        past = self.make_slot(day=date.today() - timedelta(days=1))
        self.assertEqual(past.status, "a_affecter")
        assign_family(past, self.make_family("B"))
        self.assertEqual(past.status, "realise")
        self.assertTrue(past.is_past)


# ── Import .ods ───────────────────────────────────────────────────────────────


class OdsImportTestCase(CleaningTestMixin, TestCase):
    def setUp(self):
        super().setUp()
        if not os.path.exists(ODS_PATH):
            self.skipTest(f"Fichier source introuvable : {ODS_PATH}")

    def read_ods(self):
        with open(ODS_PATH, "rb") as fh:
            return fh.read()

    def test_parser_extracts_140_dates(self):
        dates = parse_ods_dates(self.read_ods())
        self.assertEqual(len(dates), 140)
        self.assertEqual(min(dates), date(2026, 9, 1))
        self.assertEqual(max(dates), date(2027, 7, 2))

    def test_import_creates_211_slots_first_time(self):
        report = import_slots_from_ods(self.read_ods())
        self.assertEqual(report["created_menage"], 140)
        self.assertEqual(report["created_lessive"], 71)
        self.assertEqual(report["skipped_menage"], 0)
        self.assertEqual(report["skipped_lessive"], 0)
        self.assertEqual(report["campaign"]["name"], "2026-2027")
        self.assertEqual(CleaningSlot.objects.count(), 211)

    def test_second_import_creates_nothing(self):
        import_slots_from_ods(self.read_ods())
        report = import_slots_from_ods(self.read_ods())
        self.assertEqual(report["created_menage"], 0)
        self.assertEqual(report["created_lessive"], 0)
        self.assertEqual(report["skipped_menage"], 140)
        self.assertEqual(report["skipped_lessive"], 71)
        self.assertEqual(CleaningSlot.objects.count(), 211)

    def test_import_creates_campaign(self):
        import_slots_from_ods(self.read_ods())
        campaign = CleaningCampaign.objects.get(name="2026-2027")
        self.assertEqual(campaign.start_date, date(2026, 9, 1))
        self.assertEqual(campaign.end_date, date(2027, 7, 2))

    def test_import_does_not_delete_existing_slots(self):
        slot = self.make_slot(day=date(2026, 9, 1))
        import_slots_from_ods(self.read_ods())
        self.assertTrue(CleaningSlot.objects.filter(pk=slot.pk).exists())

    def test_import_invalid_file_raises(self):
        with self.assertRaises(InvalidOdsFile):
            import_slots_from_ods(b"not an ods file")

    def test_import_command_reports(self):
        out = OutWriter()
        call_command("import_cleaning_slots", ODS_PATH, stdout=out)
        output = "".join(out.lines)
        self.assertIn("Ménage", output)
        self.assertIn("Lessive", output)
        self.assertEqual(CleaningSlot.objects.count(), 211)

    def test_import_command_refuses_non_ods(self):
        from django.core.management.base import CommandError

        with self.assertRaises(CommandError):
            call_command("import_cleaning_slots", __file__)


# ── Familles ──────────────────────────────────────────────────────────────────


class FamilySyncTestCase(TestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(username="p@example.com", password="x")
        self.user2 = User.objects.create_user(username="p2@example.com", password="x")
        self.lr1 = LegalRepresentative.objects.create(
            user=self.user, firstname="Marie", lastname="DUPONT"
        )
        self.lr2 = LegalRepresentative.objects.create(
            user=self.user2, firstname="Paul", lastname="DUPONT"
        )
        self.pupil = Pupil.objects.create(firstname="Jean", lastname="DUPONT")

    def test_two_parents_one_family_named_after_pupil(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr2
        )
        family = Family.objects.get()
        self.assertEqual(family.name, "DUPONT")
        self.assertEqual(family.members.count(), 2)
        self.assertFalse(family.is_single_parent)

    def test_single_parent_is_deduced(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        family = Family.objects.get()
        self.assertEqual(family.members.count(), 1)
        self.assertTrue(family.is_single_parent)

    def test_pupil_without_representative_does_nothing(self):
        sync_family_for_pupil(self.pupil)
        self.assertEqual(Family.objects.count(), 0)

    def test_second_parent_joins_existing_family(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr2
        )
        self.assertEqual(Family.objects.count(), 1)
        family = Family.objects.get()
        self.assertEqual(family.members.count(), 2)

    def test_merges_two_families_when_parent_already_in_family(self):
        # LR1 déjà rattaché à une famille "MARTIN" (renommée manuellement)
        family_martin = Family.objects.create(name="MARTIN")
        FamilyMember.objects.create(family=family_martin, legal_representative=self.lr1)

        # L'élève arrive avec LR1 + LR2
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr2
        )
        # LR1 est déjà membre : pas de famille créée pour lui
        self.assertEqual(Family.objects.count(), 1)
        family = Family.objects.get()
        self.assertEqual(family.members.count(), 2)
        self.assertEqual(
            set(family.members.values_list("legal_representative_id", flat=True)),
            {self.lr1.id, self.lr2.id},
        )

    def test_merge_keeps_existing_assignments(self):
        family_a = Family.objects.create(name="A")
        FamilyMember.objects.create(family=family_a, legal_representative=self.lr1)
        family_b = Family.objects.create(name="B")
        FamilyMember.objects.create(family=family_b, legal_representative=self.lr2)

        campaign = CleaningCampaign.objects.create(
            name="C", start_date=date(2026, 9, 1), end_date=date(2027, 7, 2)
        )
        slot = CleaningSlot.objects.create(
            campaign=campaign,
            date=date(2026, 9, 1),
            slot_type=CleaningSlotType.objects.get(code="menage"),
        )
        assignment = FamilyCleaningAssignment.objects.create(
            slot=slot, family=family_b, share=1.0
        )

        # Élève lié aux deux parents -> fusion des 2 familles
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr2
        )

        self.assertEqual(Family.objects.count(), 1)
        assignment.refresh_from_db()
        self.assertEqual(assignment.family_id, Family.objects.get().id)

    def test_sync_all_families_report(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        report = sync_all_families()
        self.assertEqual(report["families_created"], 0)
        self.assertEqual(report["members_created"], 0)
        self.assertEqual(Family.objects.count(), 1)

    def test_sync_command_is_idempotent(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        out = OutWriter()
        call_command("sync_cleaning_families", stdout=out)
        call_command("sync_cleaning_families", stdout=out)
        self.assertEqual(Family.objects.count(), 1)
        self.assertEqual(FamilyMember.objects.count(), 1)
        self.assertIn("familles", "".join(out.lines))

    def test_signal_creates_family_on_pupil_link(self):
        PupilLegalRepresentative.objects.create(
            pupil=self.pupil, legal_representative=self.lr1
        )
        self.assertEqual(Family.objects.count(), 1)
        self.assertEqual(FamilyMember.objects.count(), 1)


# ── API ───────────────────────────────────────────────────────────────────────


class CleaningApiTestCase(CleaningTestMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.group, _ = Group.objects.get_or_create(name="menage_team")
        self.user = self.make_user("menage@example.com")
        self.user.groups.add(self.group)
        self.client.force_login(self.user)

    def test_campaigns_endpoint(self):
        response = self.client.get("/api/cleaning/campaigns/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload[0]["name"], "2026-2027")
        self.assertIn("is_active", payload[0])

    def test_types_endpoint(self):
        response = self.client.get("/api/cleaning/types/")
        self.assertEqual(response.status_code, 200)
        codes = [t["code"] for t in response.json()]
        self.assertEqual(codes, ["menage", "lessive"])
        self.assertTrue(response.json()[0]["allows_binome"])
        self.assertFalse(response.json()[1]["allows_binome"])

    def test_families_endpoint(self):
        family = self.make_family("DUPONT")
        FamilyMember.objects.create(
            family=family,
            legal_representative=LegalRepresentative.objects.create(
                user=self.make_user("parent@example.com"),
                firstname="Marie",
                lastname="DUPONT",
            ),
        )
        FamilyMember.objects.create(
            family=family,
            legal_representative=LegalRepresentative.objects.create(
                user=self.make_user("parent2@example.com"),
                firstname="Paul",
                lastname="DUPONT",
            ),
        )
        response = self.client.get("/api/cleaning/families/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()[0]
        self.assertEqual(payload["name"], "DUPONT")
        self.assertFalse(payload["is_single_parent"])
        self.assertEqual(len(payload["members"]), 2)
        self.assertEqual(payload["members"][0]["firstname"], "Marie")

    def test_slots_endpoint_contract(self):
        family = self.make_family("DUPONT")
        slot = self.make_slot(day=date.today() + timedelta(days=10))
        assign_family(slot, family)
        response = self.client.get("/api/cleaning/slots/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()[0]
        self.assertEqual(payload["id"], slot.id)
        self.assertEqual(payload["date"], (date.today() + timedelta(days=10)).isoformat())
        self.assertEqual(payload["slot_type"]["code"], "menage")
        self.assertEqual(payload["campaign"], self.campaign.id)
        self.assertEqual(payload["status"], "affecte")
        self.assertFalse(payload["is_past"])
        self.assertEqual(payload["assignments"][0]["family"]["name"], "DUPONT")
        self.assertEqual(payload["assignments"][0]["share"], 1.0)

    def test_slots_filters(self):
        other = CleaningCampaign.objects.create(
            name="2025-2026", start_date=date(2025, 9, 1), end_date=date(2026, 7, 2)
        )
        self.make_slot(day=date(2026, 9, 1))
        self.make_slot(day=date(2026, 10, 5), slot_type=self.lessive)
        self.make_slot(day=date(2025, 10, 1), campaign=other)

        response = self.client.get("/api/cleaning/slots/?campaign=%s" % self.campaign.id)
        self.assertEqual(len(response.json()), 2)

        response = self.client.get("/api/cleaning/slots/?month=2026-10")
        self.assertEqual(len(response.json()), 1)

        response = self.client.get("/api/cleaning/slots/?type=lessive")
        self.assertEqual(len(response.json()), 1)

    def test_slots_filter_by_family(self):
        family = self.make_family("DUPONT")
        slot = self.make_slot()
        assign_family(slot, family)
        self.make_slot(day=date(2026, 9, 2))
        response = self.client.get("/api/cleaning/slots/?family=%s" % family.id)
        self.assertEqual(len(response.json()), 1)

    def test_create_slot_manual(self):
        response = self.client.post(
            "/api/cleaning/slots/",
            data={"date": "2026-09-01", "type": "menage"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["date"], "2026-09-01")

    def test_create_slot_duplicate_returns_400(self):
        self.make_slot()
        response = self.client.post(
            "/api/cleaning/slots/",
            data={"date": "2026-09-01", "type": "menage"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_create_slot_invalid_date_returns_400(self):
        response = self.client.post(
            "/api/cleaning/slots/",
            data={"date": "01/09/2026", "type": "menage"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_delete_slot_returns_204(self):
        slot = self.make_slot()
        response = self.client.delete("/api/cleaning/slots/%s/" % slot.id)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(CleaningSlot.objects.filter(pk=slot.pk).exists())

    def test_assign_family_endpoint(self):
        family = self.make_family("DUPONT")
        slot = self.make_slot()
        response = self.client.post(
            "/api/cleaning/assignments/",
            data={"slot": slot.id, "family": family.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        payload = response.json()
        self.assertIn("slot", payload)
        self.assertEqual(payload["slot"]["assignments"][0]["share"], 1.0)

    def test_assign_family_error_returns_400(self):
        family = self.make_family("DUPONT")
        other = self.make_family("MARTIN")
        slot = self.make_slot()
        self.client.post(
            "/api/cleaning/assignments/",
            data={"slot": slot.id, "family": family.id},
            content_type="application/json",
        )
        self.client.post(
            "/api/cleaning/assignments/",
            data={"slot": slot.id, "family": other.id},
            content_type="application/json",
        )
        third = self.make_family("MOREAU")
        response = self.client.post(
            "/api/cleaning/assignments/",
            data={"slot": slot.id, "family": third.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.json())

    def test_unassign_endpoint(self):
        family = self.make_family("DUPONT")
        slot = self.make_slot()
        assignment = assign_family(slot, family)
        response = self.client.delete("/api/cleaning/assignments/%s/" % assignment.id)
        self.assertEqual(response.status_code, 204)
        self.assertEqual(slot.assignments.count(), 0)

    def test_import_endpoint(self):
        if not os.path.exists(ODS_PATH):
            self.skipTest("Fichier .ods indisponible")
        with open(ODS_PATH, "rb") as fh:
            payload = fh.read()
        from django.core.files.uploadedfile import SimpleUploadedFile

        upload = SimpleUploadedFile("jours-26-27.ods", payload)
        response = self.client.post("/api/cleaning/slots/import/", {"file": upload})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["created_menage"], 140)
        self.assertEqual(data["created_lessive"], 71)
        self.assertEqual(data["campaign"]["name"], "2026-2027")

    def test_import_endpoint_invalid_file(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        upload = SimpleUploadedFile("bad.ods", b"not an ods")
        response = self.client.post("/api/cleaning/slots/import/", {"file": upload})
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.json())

    def test_permission_denied_for_other_role(self):
        other = self.make_user("other@example.com")
        self.client.force_login(other)
        response = self.client.get("/api/cleaning/slots/")
        self.assertEqual(response.status_code, 403)

    def test_permission_denied_for_anonymous(self):
        self.client.logout()
        response = self.client.get("/api/cleaning/slots/")
        self.assertIn(response.status_code, (401, 403))

    def test_superuser_allowed(self):
        admin = self.make_user("admin@example.com", superuser=True)
        self.client.force_login(admin)
        response = self.client.get("/api/cleaning/slots/")
        self.assertEqual(response.status_code, 200)

    def test_role_menage_team(self):
        from rest_api.views import _get_role

        self.assertEqual(_get_role(self.user), "menage_team")

# ── Quotas et progression (étape 2) ───────────────────────────────────────────


class QuotaRulesTestCase(CleaningTestMixin, TestCase):
    def test_default_settings(self):
        from cleaning.models import CleaningSettings
        from cleaning.services import get_cleaning_settings

        settings = get_cleaning_settings()
        self.assertEqual(settings.quota_menage, 8)
        self.assertEqual(settings.quota_lessive, 4)
        self.assertEqual(CleaningSettings.objects.count(), 1)

    def test_global_quota_for_two_parent_family(self):
        from cleaning.services import effective_quota, get_cleaning_settings

        family = self.make_family("DUPONT")
        for username, first in (("p1@example.com", "Marie"), ("p2@example.com", "Paul")):
            user = self.make_user(username)
            rep = self.make_legal_representative(user, firstname=first)
            FamilyMember.objects.create(family=family, legal_representative=rep)
        self.assertFalse(family.is_single_parent)
        settings = get_cleaning_settings()
        self.assertEqual(effective_quota(family, "menage", settings), 8)
        self.assertEqual(effective_quota(family, "lessive", settings), 4)

    def test_single_parent_quota_halved(self):
        from cleaning.services import effective_quota, get_cleaning_settings

        family = self.make_family("SOLO")
        rep = self.make_legal_representative(self.make_user("solo@example.com"))
        FamilyMember.objects.create(family=family, legal_representative=rep)
        self.assertTrue(family.is_single_parent)
        settings = get_cleaning_settings()
        settings.quota_menage = 7
        settings.save()
        self.assertEqual(str(effective_quota(family, "menage", settings)), "3.5")
        self.assertEqual(str(effective_quota(family, "lessive", settings)), "2")

    def test_override_wins_and_is_not_halved(self):
        from cleaning.services import effective_quota, get_cleaning_settings

        family = self.make_family("OVR")
        rep = self.make_legal_representative(self.make_user("ovr@example.com"))
        FamilyMember.objects.create(family=family, legal_representative=rep)
        family.quota_menage_override = 5
        family.save()
        self.assertEqual(effective_quota(family, "menage", get_cleaning_settings()), 5)
        self.assertEqual(effective_quota(family, "lessive", get_cleaning_settings()), 2)


class FamilyProgressTestCase(CleaningTestMixin, TestCase):
    def test_realise_planifie_binome_half_and_status(self):
        from cleaning.services import family_progress

        today = date.today()
        family = self.make_family("PROG")
        other = self.make_family("AUTRE")
        # Passé : 1.0 + 0.5 (binôme) = 1.5 ; futur : 1.0 + 0.5 = 1.5
        past1 = self.make_slot(day=today - timedelta(days=5))
        FamilyCleaningAssignment.objects.create(slot=past1, family=family, share=1.0)
        past2 = self.make_slot(day=today - timedelta(days=4))
        FamilyCleaningAssignment.objects.create(slot=past2, family=family, share=0.5)
        FamilyCleaningAssignment.objects.create(slot=past2, family=other, share=0.5)
        future1 = self.make_slot(day=today + timedelta(days=2))
        FamilyCleaningAssignment.objects.create(slot=future1, family=family, share=1.0)
        future2 = self.make_slot(day=today + timedelta(days=3))
        FamilyCleaningAssignment.objects.create(slot=future2, family=family, share=0.5)
        FamilyCleaningAssignment.objects.create(slot=future2, family=other, share=0.5)

        progress = family_progress(family)
        menage = progress["menage"]
        self.assertEqual(str(menage["realise"]), "1.5")
        self.assertEqual(str(menage["planifie"]), "1.5")
        self.assertEqual(str(menage["attendu"]), "8")
        self.assertEqual(menage["status"], "non_planifie")
        lessive = progress["lessive"]
        self.assertEqual(str(lessive["realise"]), "0")
        self.assertEqual(str(lessive["planifie"]), "0")
        self.assertEqual(lessive["status"], "non_planifie")

    def test_status_termine_and_planifie(self):
        from cleaning.services import family_progress

        today = date.today()
        family = self.make_family("ST")
        family.quota_menage_override = 2
        family.save()
        past = self.make_slot(day=today - timedelta(days=1))
        FamilyCleaningAssignment.objects.create(slot=past, family=family, share=1.0)
        future = self.make_slot(day=today + timedelta(days=1))
        FamilyCleaningAssignment.objects.create(slot=future, family=family, share=1.0)
        self.assertEqual(family_progress(family)["menage"]["status"], "planifie")

        family3 = self.make_family("ST3")
        family3.quota_menage_override = 2
        family3.save()
        p1 = self.make_slot(day=today - timedelta(days=3))
        p2 = self.make_slot(day=today - timedelta(days=4))
        FamilyCleaningAssignment.objects.create(slot=p1, family=family3, share=1.0)
        FamilyCleaningAssignment.objects.create(slot=p2, family=family3, share=1.0)
        self.assertEqual(family_progress(family3)["menage"]["status"], "termine")


class CleaningStep2ApiTestCase(CleaningTestMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.group, _ = Group.objects.get_or_create(name="menage_team")
        self.user = self.make_user("menage2@example.com")
        self.user.groups.add(self.group)
        self.client.force_login(self.user)

    def make_family_with_parents(self, name="BONNET", count=2):
        family = self.make_family(name)
        reps = []
        for i in range(count):
            first = "Sophie" if i == 0 else "Marc"
            user = self.make_user(f"{name.lower()}{i}@example.com")
            rep = self.make_legal_representative(
                user, firstname=first, lastname=name
            )
            FamilyMember.objects.create(family=family, legal_representative=rep)
            reps.append(rep)
        return family, reps

    # ── Settings ──

    def test_get_settings_default(self):
        response = self.client.get("/api/cleaning/settings/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"quota_menage": 8, "quota_lessive": 4})

    def test_patch_settings_partial(self):
        response = self.client.patch(
            "/api/cleaning/settings/",
            data={"quota_menage": 10},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"quota_menage": 10, "quota_lessive": 4})

    def test_patch_settings_invalid_returns_400(self):
        for payload in (
            {"quota_menage": 0},
            {"quota_lessive": 100},
            {"quota_menage": "huit"},
            {"quota_lessive": True},
        ):
            response = self.client.patch(
                "/api/cleaning/settings/",
                data=payload,
                content_type="application/json",
            )
            self.assertEqual(response.status_code, 400, payload)
            self.assertIn("detail", response.json())

    # ── Familles ──

    def test_families_list_enriched(self):
        family, reps = self.make_family_with_parents()
        pupil = Pupil.objects.create(firstname="Léa", lastname="BONNET")
        PupilLegalRepresentative.objects.create(
            pupil=pupil, legal_representative=reps[0]
        )
        past = self.make_slot(day=date.today() - timedelta(days=1))
        FamilyCleaningAssignment.objects.create(slot=past, family=family, share=1.0)
        future = self.make_slot(day=date.today() + timedelta(days=1))
        FamilyCleaningAssignment.objects.create(slot=future, family=family, share=1.0)

        response = self.client.get("/api/cleaning/families/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()[0]
        self.assertEqual(payload["name"], "BONNET")
        self.assertFalse(payload["is_single_parent"])
        self.assertIn("members", payload)
        self.assertEqual(payload["parents"], ["Sophie BONNET", "Marc BONNET"])
        self.assertEqual(payload["pupils"], ["Léa BONNET"])
        self.assertEqual(payload["quota_menage"], 8.0)
        self.assertEqual(payload["quota_lessive"], 4.0)
        self.assertIsNone(payload["quota_menage_override"])
        self.assertIsNone(payload["quota_lessive_override"])
        menage = payload["progress"]["menage"]
        self.assertEqual(menage["realise"], 1.0)
        self.assertEqual(menage["planifie"], 1.0)
        self.assertEqual(menage["attendu"], 8.0)
        self.assertEqual(menage["status"], "non_planifie")
        self.assertEqual(payload["progress"]["lessive"]["attendu"], 4.0)

    def test_family_parent_name_fallback_username(self):
        family = self.make_family("ANON")
        user = self.make_user("fallback@example.com")
        rep = self.make_legal_representative(user, firstname="", lastname="")
        FamilyMember.objects.create(family=family, legal_representative=rep)
        response = self.client.get("/api/cleaning/families/")
        self.assertEqual(response.json()[0]["parents"], ["fallback@example.com"])

    def test_family_detail_assignments_and_state(self):
        family, _ = self.make_family_with_parents(count=1)
        other, _ = self.make_family_with_parents("MARTIN", count=1)
        past = self.make_slot(day=date.today() - timedelta(days=2))
        a1 = FamilyCleaningAssignment.objects.create(
            slot=past, family=family, share=0.5
        )
        FamilyCleaningAssignment.objects.create(slot=past, family=other, share=0.5)
        future = self.make_slot(day=date.today() + timedelta(days=2))
        lessive_slot = self.make_slot(
            day=date.today() + timedelta(days=3), slot_type=self.lessive
        )
        a2 = FamilyCleaningAssignment.objects.create(
            slot=future, family=family, share=1.0
        )
        a3 = FamilyCleaningAssignment.objects.create(
            slot=lessive_slot, family=family, share=1.0
        )
        response = self.client.get(f"/api/cleaning/families/{family.id}/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["quota_menage"], 4.0)
        self.assertEqual(len(payload["assignments"]), 3)
        self.assertEqual(
            [a["id"] for a in payload["assignments"]], [a1.id, a2.id, a3.id]
        )
        first = payload["assignments"][0]
        self.assertEqual(first["slot_id"], past.id)
        self.assertEqual(first["date"], past.date.isoformat())
        self.assertEqual(first["slot_type"], "menage")
        self.assertEqual(first["slot_type_label"], "Ménage")
        self.assertEqual(first["part"], 0.5)
        self.assertEqual(first["state"], "realise")
        self.assertEqual(payload["assignments"][1]["state"], "a_venir")
        self.assertEqual(payload["assignments"][2]["slot_type"], "lessive")

    def test_patch_family_override_and_reset(self):
        family, _ = self.make_family_with_parents()
        response = self.client.patch(
            f"/api/cleaning/families/{family.id}/",
            data={"quota_menage_override": 6},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["quota_menage_override"], 6)
        self.assertEqual(response.json()["quota_menage"], 6.0)
        self.assertEqual(response.json()["quota_lessive"], 4.0)

        response = self.client.patch(
            f"/api/cleaning/families/{family.id}/",
            data={"quota_menage_override": None},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["quota_menage_override"])
        self.assertEqual(response.json()["quota_menage"], 8.0)

    def test_patch_family_override_invalid_returns_400(self):
        family, _ = self.make_family_with_parents()
        for value in (-1, 100, "six", 2.5, True):
            response = self.client.patch(
                f"/api/cleaning/families/{family.id}/",
                data={"quota_lessive_override": value},
                content_type="application/json",
            )
            self.assertEqual(response.status_code, 400, value)
            self.assertIn("detail", response.json())

    # ── Dashboard ──

    def test_dashboard_kpis_and_alerts(self):
        today = date.today()
        active_family, _ = self.make_family_with_parents("ACTIVE")
        pupil = Pupil.objects.create(firstname="Léa", lastname="ACTIVE")
        PupilLegalRepresentative.objects.create(
            pupil=pupil,
            legal_representative=active_family.members.first().legal_representative,
        )
        # Famille sans élève ne compte pas dans active_families.
        self.make_family("VIDE")

        assigned_past = self.make_slot(day=today - timedelta(days=1))
        FamilyCleaningAssignment.objects.create(
            slot=assigned_past, family=active_family, share=1.0
        )
        # Binôme : 1 créneau affecté.
        assigned_binome = self.make_slot(day=today - timedelta(days=2))
        other, _ = self.make_family_with_parents("OTHER")
        FamilyCleaningAssignment.objects.create(
            slot=assigned_binome, family=active_family, share=0.5
        )
        FamilyCleaningAssignment.objects.create(
            slot=assigned_binome, family=other, share=0.5
        )
        # Non affectés : dans les 2 semaines, après, et avant today.
        unassigned_soon = self.make_slot(day=today + timedelta(days=1))
        unassigned_edge = self.make_slot(day=today + timedelta(days=14))
        unassigned_later = self.make_slot(day=today + timedelta(days=15))
        self.make_slot(day=today - timedelta(days=3))
        lessive_soon = self.make_slot(
            day=today + timedelta(days=1), slot_type=self.lessive
        )

        response = self.client.get("/api/cleaning/dashboard/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(
            payload["campaign"], {"id": self.campaign.id, "name": "2026-2027"}
        )
        self.assertEqual(payload["kpis"]["total_slots"], 7)
        self.assertEqual(payload["kpis"]["assigned_slots"], 2)
        self.assertEqual(payload["kpis"]["unassigned_slots"], 5)
        self.assertEqual(payload["kpis"]["active_families"], 1)
        self.assertEqual(
            payload["progress"]["menage"], {"total": 6, "assigned": 2, "unassigned": 4}
        )
        self.assertEqual(
            payload["progress"]["lessive"], {"total": 1, "assigned": 0, "unassigned": 1}
        )
        self.assertEqual(
            payload["alerts"]["unassigned_next_two_weeks"],
            {"menage": 2, "lessive": 1},
        )
        alert_ids = [s["id"] for s in payload["alerts"]["unassigned_slots"]]
        self.assertEqual(
            alert_ids, [unassigned_soon.id, lessive_soon.id, unassigned_edge.id]
        )
        by_id = {s["id"]: s for s in payload["alerts"]["unassigned_slots"]}
        self.assertEqual(by_id[unassigned_soon.id]["slot_type"], "menage")
        self.assertEqual(by_id[unassigned_soon.id]["slot_type_label"], "Ménage")
        self.assertEqual(by_id[lessive_soon.id]["slot_type_label"], "Lessive")

    # ── Droits ──

    def test_permissions_parent_and_anonymous(self):
        family, _ = self.make_family_with_parents(count=1)
        parent = self.make_user("parent-non-menage@example.com")
        LegalRepresentative.objects.create(
            user=parent, firstname="Parent", lastname="NonMenage"
        )
        self.client.force_login(parent)
        endpoints = [
            ("get", "/api/cleaning/settings/"),
            ("patch", "/api/cleaning/settings/"),
            ("get", "/api/cleaning/families/"),
            ("get", f"/api/cleaning/families/{family.id}/"),
            ("patch", f"/api/cleaning/families/{family.id}/"),
            ("get", "/api/cleaning/dashboard/"),
        ]
        for method, url in endpoints:
            if method == "get":
                response = self.client.get(url)
            else:
                response = self.client.patch(
                    url, data={}, content_type="application/json"
                )
            self.assertEqual(response.status_code, 403, (method, url))

        self.client.logout()
        for _, url in endpoints:
            response = self.client.get(url)
            self.assertIn(response.status_code, (401, 403), url)

    def test_role_menage_team_prime_sur_parent(self):
        from rest_api.views import _get_role
        from registration.models import LegalRepresentative

        parent_user = User.objects.create_user(username="parent-menage", password="x")
        LegalRepresentative.objects.create(user=parent_user)
        self.assertEqual(_get_role(parent_user), "legal_representative")
        parent_user.groups.add(self.group)
        self.assertEqual(_get_role(parent_user), "menage_team")
        from rest_api.views import _get_roles

        self.assertEqual(
            _get_roles(parent_user), ["menage_team", "legal_representative"]
        )
        self.client.force_login(parent_user)
        res = self.client.get("/api/me/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["role"], "menage_team")
        self.assertEqual(res.json()["roles"], ["menage_team", "legal_representative"])
