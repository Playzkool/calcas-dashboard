from django.contrib import admin

from cleaning.models import (
    CleaningCampaign,
    CleaningSettings,
    CleaningSlot,
    CleaningSlotType,
    Family,
    FamilyCleaningAssignment,
    FamilyMember,
)


class FamilyMemberInline(admin.TabularInline):
    model = FamilyMember
    extra = 0
    raw_id_fields = ("legal_representative",)


class CleaningSlotInline(admin.TabularInline):
    model = CleaningSlot
    extra = 0
    raw_id_fields = ("slot_type",)


@admin.register(Family)
class FamilyAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "member_count",
        "is_single_parent",
        "quota_menage_override",
        "quota_lessive_override",
        "created_at",
    )
    search_fields = ("name", "members__legal_representative__lastname")
    list_filter = ("created_at",)
    inlines = (FamilyMemberInline,)


@admin.register(FamilyMember)
class FamilyMemberAdmin(admin.ModelAdmin):
    list_display = ("family", "legal_representative", "created_at")
    search_fields = (
        "family__name",
        "legal_representative__firstname",
        "legal_representative__lastname",
    )
    list_filter = ("family",)
    raw_id_fields = ("family", "legal_representative")


@admin.register(CleaningSlotType)
class CleaningSlotTypeAdmin(admin.ModelAdmin):
    list_display = ("code", "label", "allows_binome")
    list_filter = ("code", "allows_binome")
    search_fields = ("code", "label")


@admin.register(CleaningCampaign)
class CleaningCampaignAdmin(admin.ModelAdmin):
    list_display = ("name", "start_date", "end_date", "is_active")
    search_fields = ("name",)
    date_hierarchy = "start_date"
    inlines = (CleaningSlotInline,)


@admin.register(CleaningSlot)
class CleaningSlotAdmin(admin.ModelAdmin):
    list_display = ("date", "slot_type", "campaign", "status", "is_past")
    list_filter = ("slot_type", "campaign", "date")
    search_fields = ("campaign__name",)
    date_hierarchy = "date"
    raw_id_fields = ("campaign", "slot_type")


@admin.register(CleaningSettings)
class CleaningSettingsAdmin(admin.ModelAdmin):
    list_display = ("quota_menage", "quota_lessive")

    def has_add_permission(self, request):
        return not CleaningSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(FamilyCleaningAssignment)
class FamilyCleaningAssignmentAdmin(admin.ModelAdmin):
    list_display = ("slot", "family", "share", "created_at")
    list_filter = ("slot__slot_type", "slot__campaign")
    search_fields = ("family__name",)
    raw_id_fields = ("slot", "family")
