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


class FamilySerializer(serializers.ModelSerializer):
    is_single_parent = serializers.BooleanField(read_only=True)
    members = FamilyMemberSerializer(many=True, read_only=True)

    class Meta:
        model = Family
        fields = ("id", "name", "is_single_parent", "members")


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
