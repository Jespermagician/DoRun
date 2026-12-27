import json

from django.test import TestCase
from django.urls import reverse

from .models import Users
from .password import pwd


class DefaultAdminTests(TestCase):
    def test_seeded_admin_has_default_password_and_must_change_flag(self):
        admin = Users.objects.get(iduser=1)

        self.assertTrue(admin.verified)
        self.assertTrue(admin.must_change_password)
        self.assertTrue(
            pwd.CheckPassword(
                "Admin123!", admin.password_hash, admin.salt
            )
        )

    def test_login_reports_password_change_required(self):
        response = self.client.post(
            reverse("login"),
            data=json.dumps(
                {"email": "admin@example.com", "password": "Admin123!"}
            ),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["UserIsAuth"])
        self.assertTrue(payload["MustChangePassword"])
        self.assertEqual(payload["Role"], 1)

    def test_changing_password_rejects_the_same_password(self):
        response = self.client.post(
            reverse("ResetUserPasswort"),
            data=json.dumps(
                {
                    "iduser": "1",
                    "oldPwd": "Admin123!",
                    "newPwd": "Admin123!",
                }
            ),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        admin = Users.objects.get(iduser=1)
        self.assertTrue(admin.must_change_password)
        self.assertTrue(
            pwd.CheckPassword(
                "Admin123!", admin.password_hash, admin.salt
            )
        )

    def test_changing_password_clears_the_flag_and_replaces_the_hash(self):
        response = self.client.post(
            reverse("ResetUserPasswort"),
            data=json.dumps(
                {
                    "iduser": "1",
                    "oldPwd": "Admin123!",
                    "newPwd": "NewAdmin123!",
                }
            ),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        admin = Users.objects.get(iduser=1)
        self.assertFalse(admin.must_change_password)
        self.assertTrue(
            pwd.CheckPassword(
                "NewAdmin123!", admin.password_hash, admin.salt
            )
        )
        self.assertFalse(
            pwd.CheckPassword(
                "Admin123!", admin.password_hash, admin.salt
            )
        )

        response = self.client.post(
            reverse("login"),
            data=json.dumps(
                {"email": "admin@example.com", "password": "NewAdmin123!"}
            ),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["MustChangePassword"])
        self.assertEqual(response.json()["Role"], 1)
