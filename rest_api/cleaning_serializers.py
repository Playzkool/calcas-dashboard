"""Serializers du module Ménage (contrat API caldas/cleaning)."""

from rest_framework import serializers

from cleaning.models import (
    CleaningCampaign,
    CleaningSlot,
    CleaningSlotType,
    Family,
    FamilyCleaningAssignment,
    FamilyMember,
)
from cleaning.services import (
    effective_quota,
    family_parents,
    family_progress,
    family_pupils,
    get_cleaning_settings,
)


class CleaningSlotTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CleaningSlotType
        fields = ("id", "code", "label", "allows_binome")


class CleaningCampaignSerializer(serializers.ModelSerializer):
    is_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = CleaningCampaign
        fields = ("id", "name", "start_date", "end_date", "is_active")


class FamilyMemberSerializer(serializers.ModelSerializer):
    firstname = serializers.CharField(source="legal_representative.firstname", read_only=True)
    lastname = serializers.CharField(source="legal_representative.lastname", read_only=True)

    class Meta:
        model = FamilyMember
        fields = ("id", "firstname", "lastname")


def _progress_payload(progress):
    return {
        code: {
            "realise": float(data["realise"]),
            "planifie": float(data["planifie"]),
            "attendu": float(data["attendu"]),
            "status": data["status"],
        }
        for code, data in progress.items()
    }


class FamilySerializer(serializers.ModelSerializer):
    is_single_parent = serializers.BooleanField(read_only=True)
    members = FamilyMemberSerializer(many=True, read_only=True)
    parents = serializers.SerializerMethodField()
    pupils = serializers.SerializerMethodField()
    quota_menage = serializers.SerializerMethodField()
    quota_lessive = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Family
        fields = (
            "id",
            "name",
            "is_single_parent",
            "members",
            "parents",
            "pupils",
            "quota_menage",
            "quota_lessive",
            "quota_menage_override",
            "quota_lessive_override",
            "progress",
        )

    def _settings(self):
        settings = self.context.get("settings")
        if settings is None:
            settings = get_cleaning_settings()
            self.context["settings"] = settings
        return settings

    def get_parents(self, obj):
        return family_parents(obj)

    def get_pupils(self, obj):
        return family_pupils(obj)

    def get_quota_menage(self, obj):
        return float(effective_quota(obj, "menage", self._settings()))

    def get_quota_lessive(self, obj):
        return float(effective_quota(obj, "lessive", self._settings()))

    def get_progress(self, obj):
        return _progress_payload(
            family_progress(obj, settings=self._settings())
        )


class FamilyAssignmentDetailSerializer(serializers.ModelSerializer):
    slot_id = serializers.IntegerField(read_only=True)
    date = serializers.DateField(source="slot.date", read_only=True)
    slot_type = serializers.CharField(source="slot.slot_type.code", read_only=True)
    slot_type_label = serializers.CharField(source="slot.slot_type.label", read_only=True)
    part = serializers.FloatField(source="share", read_only=True)
    state = serializers.SerializerMethodField()

    class Meta:
        model = FamilyCleaningAssignment
        fields = ("id", "slot_id", "date", "slot_type", "slot_type_label", "part", "state")

    def get_state(self, obj):
        from datetime import date

        return "realise" if obj.slot.date < date.today() else "a_venir"


class FamilyDetailSerializer(FamilySerializer):
    assignments = serializers.SerializerMethodField()

    class Meta(FamilySerializer.Meta):
        fields = FamilySerializer.Meta.fields + ("assignments",)

    def get_assignments(self, obj):
        assignments = (
            obj.assignments.select_related("slot__slot_type")
            .order_by("slot__date", "id")
        )
        return FamilyAssignmentDetailSerializer(assignments, many=True).data


class AssignmentFamilySerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(read_only=True)


class CleaningAssignmentSerializer(serializers.ModelSerializer):
    family = AssignmentFamilySerializer(read_only=True)
    share = serializers.FloatField(read_only=True)

    class Meta:
        model = FamilyCleaningAssignment
        fields = ("id", "family", "share")


class CleaningSlotSerializer(serializers.ModelSerializer):
    slot_type = CleaningSlotTypeSerializer(read_only=True)
    campaign = serializers.IntegerField(source="campaign_id", read_only=True)
    status = serializers.CharField(read_only=True)
    is_past = serializers.BooleanField(read_only=True)
    assignments = CleaningAssignmentSerializer(many=True, read_only=True)

    class Meta:
        model = CleaningSlot
        fields = (
            "id",
            "date",
            "slot_type",
            "campaign",
            "status",
            "is_past",
            "assignments",
        )
