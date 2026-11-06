# Security & Error Fixes

Session log of the security issues and errors that were found and fixed while
preparing the Docker/Django setup. Each entry covers the problem, its impact,
the fix, and the lesson. A short list of still-open issues is at the end.

## Summary

| # | Type | Severity | Status |
| --- | --- | --- | --- |
| 1 | SQL injection (email lookup) | critical | fixed |
| 2 | `DelUser` never deletes | high (correctness) | fixed |
| 3 | Hardcoded secrets in settings | high | fixed |
| 4 | CSRF/CORS cookie misconfiguration | medium | fixed |
| 5 | Registration mail failure kills signup | medium (availability) | fixed |
| 6 | Invalid `MailConfig.json.example` (missing comma) | low | fixed |
| 7 | `requirements.txt` UTF-16, unreadable by pip | medium | fixed |
| 8 | Windows-only path in `mailSender.py` | low (portability) | fixed |
| 9 | Hardcoded backend URL in frontend | low | fixed |
| 10 | Production `/static/` routing kills the React bundle | high | fixed |
| 11 | Password-reset endpoints call missing methods | high | open |

---

## 1. SQL injection — email duplicate check

**Where:** `Backend/BackendApp/api/models.py`, `Users.RegisterUser`.

**Before:**
```python
CheckForDoubleUser = Users.objects.raw(
    "Select * From api_users Where email = " + "'" + email + "'"
)
```

**Problem.** The email value is concatenated directly into the SQL string.
Anything the client sends becomes part of the query, so a value like
`' OR '1'='1` changes the query's meaning. This is a classic SQL injection and
allowed reading or writing rows the request was never meant to touch.

**Fix:**
```python
double = Users.objects.filter(email=email).exists()
```
The ORM binds the parameter instead of interpolating it, so the value can only
ever be data.

**Why the other raw queries were OK.** `LoginUser` already used placeholders:
`Users.objects.raw("... Where email = %s", [email])` — the driver substitutes
`%s` safely, so the value is not treated as SQL. Only the email check in
`RegisterUser` used string concatenation and was exploitable.

**Lesson.** Never build a query by string concatenation. Prefer the ORM
(`filter`, `exclude`, `aggregate`). If raw SQL is unavoidable, always use
`%s` placeholders with a parameter list.

---

## 2. `DelUser` never deleted anything

**Where:** `Backend/BackendApp/api/views.py`, `DelUser`.

**Before:**
```python
iduser = Users.objects.raw("Select iduser From api_users Where email = %s", [email])
if iduser is not None:
    Users.objects.raw("Delete From api_users Where iduser = %s", [iduser])
```

**Problem.** `QuerySet.raw()` only fetches rows; it does **not** execute
`DELETE` (or any write). The method reported success but deleted nothing, and
the view returned no response at all.

**Fix:**
```python
deleted = 0
for entry in data:
    iduser = entry.get("Userid")
    email = entry.get("email")
    if iduser is not None:
        deleted += Users.objects.filter(iduser=iduser).delete()[0]
    elif email is not None:
        deleted += Users.objects.filter(email=email).delete()[0]
return JsonResponse({"message": f"Deleted {deleted} user(s)"}, status=200)
```

**Lesson.** Reads and writes have different APIs. `raw()` is read-only. Deletes
go through `QuerySet.delete()`, which also honours any `on_delete` cascades.

---

## 3. Hardcoded secrets in settings

**Where:** `Backend/BackendApp/BackendApp/settings.py`.

**Before:**
```python
SECRET_KEY = "django-insecure-nma=xi6x2p-crjg^ifqqkapyu1qjd0l=+wn)-rijk_o%$!k3w_"
...
"PASSWORD": "ZyZLeG331Bqfoo9ClIQD",
```

**Problem.** The Django signing key and the database password were committed to
the repository. Anyone with repository access gets both. The database password
remains visible in git history even after removal.

**Fix.** Both now come from the environment:
```python
SECRET_KEY = os.getenv("SECRET_KEY", "django-insecure-dev-only-change-me")
...
"PASSWORD": os.getenv("DB_PASSWORD", ""),
```
Repository-root `.env` supplies them locally and in containers; `.env` is
gitignored.

**Lesson.** Move all secrets to environment variables and expose them only via a
documented `.env.example`. **Rotate** anything that ever touched git history — a
new commit cannot erase the old value.

---

## 4. CSRF/CORS cookie misconfiguration

**Where:** `Backend/BackendApp/BackendApp/settings.py`, CSRF/CORS block.

**Before.** Cookie flags and allowed origins were hardcoded for a specific
HTTPS localhost setup and `CORS_ORIGIN_ALLOW_ALL=True` sat next to a fixed
origin list.

**Problem.** Hardcoded origins/flags mean the same file can't support
development (plain HTTP, different ports) and production. A misbehaving
`SameSite`/`Secure` combination either blocks legitimate POSTs with 403 or
silently disables CSRF protection.

**Fix.** All values are environment-driven with sensible defaults:
```python
CSRF_COOKIE_SAMESITE = os.getenv("CSRF_COOKIE_SAMESITE", "None")
CSRF_COOKIE_SECURE = env_bool("CSRF_COOKIE_SECURE", True)
CSRF_TRUSTED_ORIGINS = [o.strip() for o in os.getenv("CSRF_TRUSTED_ORIGINS", "...").split(",") if o.strip()]
```
CORS is likewise configurable. See `doc/setup/docker.md` section 7 for the full
cookie/plain-HTTP rationale.

**Lesson.** Security-relevant cookie/environment flags must not be hardcoded.
Keep them configurable and document the interplay (the frontend and backend are
different origins, so `SameSite=None` + `Secure` is required for credentialed
requests).

---

## 5. Registration mail failure killed signup

**Where:** `Backend/BackendApp/api/views.py`, `register`.

**Before:**
```python
mail_handle.sendUserVerifyMail(request=request, UserID=int(NewUser.iduser), frontendDomain=domain)
```

**Problem.** The user row is written first, then mail is sent. If
`MailConfig.json`/SMTP is unconfigured, `MailSender()` raises while reading the
config, and the whole register request 500s — the account is created but the
client sees an error and retries, producing duplicates.

**Fix:**
```python
try:
    mail_handle.sendUserVerifyMail(request=request, UserID=int(NewUser.iduser), frontendDomain=domain)
except Exception as e:
    if settings.DEBUG:
        print(f"Registration mail not sent (DEBUG): {e}")
    else:
        raise
```
In development the send is best-effort; in production it still fails loudly so
a broken SMTP setup is not silently ignored.

**Lesson.** A notification step must not break the primary operation. Make
optional side effects non-fatal in dev, keep them fatal in prod.

---

## 6. `MailConfig.json.example` was invalid JSON

**Where:** `Backend/CustomData/MailConfig.json.example`.

**Before:** a comma was missing after the `password` entry, so `pd.read_json`
failed on anyone who copied the example verbatim.

**Fix:** added the missing comma. The example is now valid JSON.

**Lesson.** Example/template config files should be valid as-is; otherwise they
cause hard-to-trace first-run failures.

---

## 7. `requirements.txt` was UTF-16

**Where:** `Backend/requirements.txt`.

**Problem.** The file was UTF-16 encoded, so `pip install -r` (and the Docker
build) could not parse it. It also silently misled tooling that expects UTF-8.

**Fix:** re-encoded to UTF-8 and added `gunicorn`.

**Lesson.** Treat UTF-8 as the default for all source/config files; anything
else is a portability trap.

---

## 8. Windows-only path in `mailSender.py`

**Where:** `Backend/BackendApp/mail/mailSender.py`.

**Before:**
```python
_getData = pd.read_json(f"{views.BASE_DIR}\\Backend\\CustomData\\MailConfig.json", typ="series")
```

**Problem.** Backslashes are Windows-only; the code broke on Linux (and inside
the Docker image's Linux container).

**Fix:**
```python
config_path = Path(views.BASE_DIR) / "Backend" / "CustomData" / "MailConfig.json"
_getData = pd.read_json(config_path, typ="series")
```

**Lesson.** Use `pathlib` for cross-platform paths. Never hand-concatenate
directory separators.

---

## 9. Hardcoded backend URL in the frontend

**Where:** `Frontend/frontend/src/utils/backend-domain.js`.

**Before:**
```js
return "http://127.0.0.1:8000";
```

**Problem.** The API origin was fixed in the bundle, so the built app could not
point at a different host and the same code could not support production.

**Fix:**
```js
const url = process.env.REACT_APP_BACKEND_URL;
return url !== undefined ? url : "http://127.0.0.1:8000";
```
`REACT_APP_BACKEND_URL=""` (production) means "use relative `/api/...` URLs".

The subtle detail: an empty string is falsy, so the original `||` version would
have fallen back to `127.0.0.1:8000` in production. `!== undefined` was required
to make "empty = relative" work.

**Lesson.** Make the backend origin configurable at build time, and check for
`undefined`, not truthiness, when "empty string" is a meaningful value.

---

## 10. Production `/static/` routing killed the React bundle

**Where:** `Frontend/frontend/nginx.conf`.

**Before:** nginx proxied `/static/` to `backend:8000/static/`.

**Problem.** Create React App outputs its JS/CSS bundle under `/static/` in the
build. Proxying that path to Django meant every `main.js` / `main.css` request
went to the backend, where gunicorn does **not** serve static files, returning
404. The production app would not load its own assets.

**Fix:** removed the `/static/` proxy. React's assets are now served by the
`location / { try_files $uri /index.html; }` rule directly from the build
directory.

**Lesson.** Reserve a URL namespace. Django's default `/static/` and CRA's
`/static/` collide; only one can own that prefix in front of nginx. If Django
static (e.g. the admin) needs serving, give it a distinct `STATIC_URL`.

---

## Still open (not fixed in this session)

These were observed but deliberately left alone; fixing them was outside the
scope of the Docker work.

- **Password-reset endpoints 500.** `views.py` `resetpassword` and
  `resetUserPasswort` call `Users.SetPassword` and
  `Users.SetJustPasswordWith_iduser`, but those methods live on the `pwd` class
  in `api/password.py`, not on the `Users` model. The calls raise
  `AttributeError`.
- **`password.py` import shadowing.** `from multiprocessing import connection`
  shadows Django's DB connection, and `SetPassword` uses `connection.cursor()`
  without `with`, so the reset path is unreliable even if the method binding is
  corrected.