from django.db import migrations


def create_menage_team(apps, schema_editor):
    """Crée le groupe Django `menage_team` (équipe Ménage, sans is_staff)."""
    Group = apps.get_model("auth", "Group")
    Group.objects.get_or_create(name="menage_team")


def remove_menage_team(apps, schema_editor):
    Group = apps.get_model("auth", "Group")
    Group.objects.filter(name="menage_team").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
        ("cleaning", "0002_cleaning_slot_types"),
    ]

    operations = [
        migrations.RunPython(create_menage_team, remove_menage_team),
    ]
