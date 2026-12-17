from django.db import migrations


def create_slot_types(apps, schema_editor):
    """Crée les 2 types de créneaux : ménage (binôme possible) et lessive."""
    CleaningSlotType = apps.get_model("cleaning", "CleaningSlotType")
    CleaningSlotType.objects.update_or_create(
        code="menage",
        defaults={"label": "Ménage", "allows_binome": True},
    )
    CleaningSlotType.objects.update_or_create(
        code="lessive",
        defaults={"label": "Lessive", "allows_binome": False},
    )


def remove_slot_types(apps, schema_editor):
    CleaningSlotType = apps.get_model("cleaning", "CleaningSlotType")
    CleaningSlotType.objects.filter(code__in=["menage", "lessive"]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("cleaning", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(create_slot_types, remove_slot_types),
    ]
