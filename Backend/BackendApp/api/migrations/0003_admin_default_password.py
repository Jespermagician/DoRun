import hashlib
import secrets

from django.db import migrations, models


DEFAULT_ADMIN_PASSWORD = "Admin123!"


def set_default_admin_password(apps, schema_editor):
    Users = apps.get_model("api", "Users")
    admin = Users.objects.filter(iduser=1).first()

    if admin is None or admin.password_hash:
        return

    salt = secrets.token_hex(32)
    password_hash = hashlib.sha256(
        (DEFAULT_ADMIN_PASSWORD + salt).encode("utf-8")
    ).digest()

    admin.password_hash = password_hash
    admin.salt = bytes.fromhex(salt)
    admin.must_change_password = True
    admin.save(update_fields=["password_hash", "salt", "must_change_password"])


def clear_default_admin_password(apps, schema_editor):
    Users = apps.get_model("api", "Users")
    admin = Users.objects.filter(iduser=1).first()

    if (
        admin is None
        or not admin.must_change_password
        or not admin.password_hash
        or not admin.salt
    ):
        return

    salt = bytes(admin.salt).hex()
    default_hash = hashlib.sha256(
        (DEFAULT_ADMIN_PASSWORD + salt).encode("utf-8")
    ).digest()

    if bytes(admin.password_hash) != default_hash:
        return

    admin.password_hash = b""
    admin.salt = b""
    admin.must_change_password = False
    admin.save(update_fields=["password_hash", "salt", "must_change_password"])


class Migration(migrations.Migration):

    dependencies = [("api", "0002_default_data")]

    operations = [
        migrations.AddField(
            model_name="users",
            name="must_change_password",
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(
            set_default_admin_password,
            clear_default_admin_password,
        ),
    ]
