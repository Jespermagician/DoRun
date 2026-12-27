import os

from django.db import migrations


def seed(apps, schema_editor):
    Roles = apps.get_model("api", "Roles")
    Users = apps.get_model("api", "Users")

    for roleid, rolename in ((1, "Admin"), (2, "Helfer"), (3, "Laeufer")):
        Roles.objects.get_or_create(roleid=roleid, defaults={"rolename": rolename})

    Users.objects.get_or_create(
        iduser=1,
        defaults={
            "firstname": "Admin",
            "lastname": "DoRunAdmin",
            "email": os.getenv("DORUN_ADMIN_EMAIL", "admin@example.com"),
            "password_hash": b"",
            "salt": b"",
            "roleid": 1,
            "kilometers": 0,
            "verified": True,
        },
    )


def unseed(apps, schema_editor):
    Roles = apps.get_model("api", "Roles")
    Users = apps.get_model("api", "Users")
    Users.objects.filter(iduser=1).delete()
    Roles.objects.filter(roleid__in=(1, 2, 3)).delete()


class Migration(migrations.Migration):
    dependencies = [("api", "0001_initial")]
    operations = [migrations.RunPython(seed, unseed)]
