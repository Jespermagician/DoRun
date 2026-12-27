# Docker / Docker Compose Setup

This document explains why the project runs in Docker, what changed in the
codebase to support it, how the pieces fit together, and how to operate the
stack day to day. Read it top to bottom the first time; use the command
reference and the troubleshooting section afterwards.

---

## 1. Why Docker

DoRun is "self hostable" and "low infrastructure cost" (see the root
`README.md`). Before Docker, running it required a hand-built environment:

- A specific Python version, a PostgreSQL server, and the full pip + npm
  dependency trees installed manually.
- OS-specific setup. The only guided path was the Windows installer under
  `.Installer/`, and `mailSender.py` even hardcoded Windows path separators.
- Credentials and the database schema lived outside the repository
  (`SQL-Files/` had to be applied by hand), so "works on my machine" was the
  norm.

Docker fixes those problems:

- **Reproducibility** — the runtime is pinned (`python:3.12-slim`, `node:20-alpine`,
  `postgres:16-alpine`), so every machine gets the same versions.
- **One command** — `docker compose up` brings up database, backend and frontend
  together, wired and seeded.
- **Cross-platform** — the Linux containers behave the same on Linux, macOS and
  Windows (WSL2), so the Windows-only path is no longer required.
- **Schema source of truth** — Django now owns the schema through migrations, so
  the database is created and seeded automatically on first start.

The Windows installer workflow under `.Installer/` is **not** removed. Docker is
an additional, recommended way to run DoRun.

---

## 2. What changed in the repository for Docker

Docker only works cleanly if configuration is external and the schema is
managed. The following changes were made for that reason.

### 2.1 Database schema is now owned by Django

File: `Backend/BackendApp/api/models.py`

- Added a real `Roles` model (replaces a dead `roles()` function). It maps to
  the existing `api_roles` table.
- `Users.email` is now `max_length=320, unique=True`; `password_hash` and `salt`
  are nullable; `kilometers` defaults to `0` and `verified` to `False`. This
  matches `SQL-Files/CreateTables.sql`.
- `donationrecord.donation` is a `DecimalField` to match the SQL `numeric`
  column.

Migrations live in `Backend/BackendApp/api/migrations/`:

- `0001_initial.py` — creates `api_users`, `api_roles`, `api_donationrecord`.
- `0002_default_data.py` — seeds roles `1/2/3` (Admin, Helfer, Laeufer) and the
  admin user. It uses `get_or_create`, so it is idempotent, and the admin email
  comes from `DORUN_ADMIN_EMAIL`.
- `0003_admin_default_password.py` — gives the seeded admin the default
  password `Admin123!` and requires changing it on first sign-in. An existing
  admin password is left unchanged.

> Existing databases created from `SQL-Files/` are adopted with
> `migrate --fake-initial` — see section 8.

### 2.2 SQL injection removed, `DelUser` fixed

Also in `models.py` / `views.py`:

- The email duplicate check and the "highest user id" lookup used raw SQL with
  string concatenation. Both now use the ORM
  (`Users.objects.filter(...)`, `aggregate(Max("iduser"))`).
- `DelUser` used `Users.objects.raw("Delete ...")`, which never executed a
  `DELETE`. It now filters by `iduser`/`email`, deletes, and returns a JSON
  response.

### 2.3 Configuration is environment-driven

File: `Backend/BackendApp/BackendApp/settings.py`

- Loads a repository-root `.env` via `python-dotenv`.
- `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, the database block, CORS/CSRF origins
  and cookie flags are read from the environment.
- Removed the hardcoded database password.
- Added `STATIC_ROOT` (needed by `collectstatic` in production).

Other portability fixes:

- `Backend/requirements.txt` was UTF-16 and unreadable by `pip`; it is now UTF-8
  and includes `gunicorn`.
- `mail/mailSender.py` uses `pathlib` instead of Windows `\` separators.
- `CustomData/MailConfig.json.example` had a missing comma (invalid JSON).
- `Frontend/frontend/src/utils/backend-domain.js` honours
  `REACT_APP_BACKEND_URL` (empty value means "use relative `/api/...` URLs").
- Registration no longer hard-fails when the mail server is unconfigured in
  development (the verify-mail error is swallowed while `DEBUG` is on).
- Added `.env.example` at the repository root. `.env` was already ignored by
  `.gitignore`.

---

## 3. Architecture

Two run modes share one base compose file.

### 3.1 Development (default)

```
browser
  |  http://localhost:3000
  v
frontend  (node:20-alpine, CRA dev server, hot reload)
  |  fetch REACT_APP_BACKEND_URL = http://127.0.0.1:8000  (cross-origin, CORS)
  v
backend  (python:3.12-slim, manage.py runserver, hot reload)
  |  TCP 5432
  v
db  (postgres:16-alpine) -----> named volume "pgdata"
```

Ports exposed to the host: `3000` (frontend), `8000` (backend),
`5432` (database). Source is bind-mounted for hot reload.

### 3.2 Production

```
browser
  |  http://localhost:80
  v
frontend  (nginx:alpine, serves the built React app)
  |  /api/  -> proxy_pass http://backend:8000/api/   (same-origin)
  v
backend  (python:3.12-slim, gunicorn BackendApp.wsgi:application)
  |
  v
db  (postgres:16-alpine) -----> named volume "pgdata"
```

Only port `80` is published. The React app is built with an **empty**
`REACT_APP_BACKEND_URL`, so its requests go to relative `/api/...` URLs on the
same origin, and nginx forwards them to the backend. Same-origin means no CORS
and no cross-site cookie problems.

---

## 4. Files and what each does

### 4.1 `Backend/Dockerfile`

Builds the Python image:

- Base `python:3.12-slim`.
- Installs `Backend/requirements.txt` **before** copying the source, so the
  dependency layer is cached and only rebuilds when requirements change.
- Copies `Backend/` into `/app/Backend/`.
- Creates a non-root user `appuser` (uid 1000) and hands it the app.
- `WORKDIR /app/Backend/BackendApp` (where `manage.py` lives).
- `ENTRYPOINT` is the entrypoint script; the default `CMD` runs the dev server.

No system libraries are installed: the DB driver is `psycopg` (v3) with
`psycopg-binary`, which bundles `libpq`.

### 4.2 `Backend/entrypoint.sh`

Runs every time the backend container starts, before the real command:

1. **Wait for the database** — a loop that opens a `psycopg` connection until
   Postgres accepts it. This avoids a race where the backend starts before the
   database is ready.
2. `python manage.py migrate --noinput` — applies migrations, including the
   default-data seed.
3. **Collect static** — `collectstatic --noinput`, but only when `DEBUG=0`
   (production). Not needed for `runserver` in development.
4. `exec "$@"` — replaces the shell with the container command
   (`runserver` or `gunicorn`), so signals/exit codes are handled correctly.

### 4.3 `Frontend/frontend/Dockerfile`

A multi-stage build with three usable stages:

- `base` — `node:20-alpine`, `npm ci` from the lockfile (reproducible installs).
- `dev` — copies the source and runs `npm start` (CRA dev server).
- `build` — copies the source, takes `REACT_APP_BACKEND_URL` as a build arg,
  runs `npm run build`.
- `prod` — `nginx:alpine`, copies the built static files and `nginx.conf`.

Compose selects the stage with `target:` (`dev` in development, `prod` in
production).

### 4.4 `Frontend/frontend/nginx.conf`

- Serves the SPA from `/usr/share/nginx/html` with `try_files ... /index.html`
  (client-side routing).
- Proxies `/api/` and `/admin/` to `backend:8000`.
- React's own assets live under `/static/` in the build output and are served by
  the `location /` `try_files` rule. There is deliberately **no** `/static/`
  proxy: routing `/static/` to Django would send the React bundle to the backend
  and return 404.
- `backend` is resolved by Docker's internal DNS on the compose network.

### 4.5 `docker-compose.yml` (base, shared)

Defines the three long-lived services:

- `db` — `postgres:16-alpine`, credentials from env, the `pgdata` named volume,
  and a `pg_isready` **healthcheck**.
- `backend` — builds with the **repository root** as build context (see the
  layout note below), loads `.env`, forces `DB_HOST=db`, and waits for the
  database to be healthy (`depends_on: condition: service_healthy`).
- `frontend` — builds the `prod` stage of the frontend image.

Declares the `pgdata` volume.

### 4.6 `docker-compose.override.yml` (development, auto-loaded)

Compose automatically merges this file when you run bare `docker compose`. It
overrides the base for development:

- `db` publishes `5432`.
- `backend` runs `manage.py runserver 0.0.0.0:8000`, bind-mounts `./Backend`, and
  publishes `8000`.
- `frontend` builds the `dev` stage, runs `npm start`, sets
  `REACT_APP_BACKEND_URL=http://127.0.0.1:8000` and `WATCHPACK_POLLING=true`
  (reliable file watching on mounted volumes), bind-mounts `src` and `public`,
  and publishes `3000`.

### 4.7 `docker-compose.prod.yml`

Applied explicitly on top of the base. It:

- Runs `gunicorn BackendApp.wsgi:application --bind 0.0.0.0:8000`.
- Sets `DEBUG=0` and secure-cookie flags.
- Builds the frontend with `REACT_APP_BACKEND_URL=""` (relative URLs) and
  publishes only port `80`.

> When you pass `-f docker-compose.yml -f docker-compose.prod.yml`, Compose uses
> only those two files: the implicit `docker-compose.override.yml` is **not**
> auto-loaded. Bare `docker compose` (development) is the only mode that merges
> the override automatically.

### 4.8 `Makefile`

Convenience wrapper over `docker compose` / the prod compose pair. See section 6.

---

## 5. The build-context / path constraint (important)

The backend image is built with the **repository root** as its context
(`build.context: .`), not `Backend/`. This is deliberate.

`Backend/BackendApp/mail/views.py` computes its base directory relative to the
file location, and `mailSender.py` builds the mail config path as:

```
Path(views.BASE_DIR) / "Backend" / "CustomData" / "MailConfig.json"
```

For that path to resolve inside the container, the directory literally named
`Backend` must sit under the container root. So the image reproduces the layout:

```
/app/Backend/BackendApp/...        # Django project
/app/Backend/CustomData/...        # templates + MailConfig.json
/app/Backend/requirements.txt
```

The root `.dockerignore` keeps the context small (it excludes `Frontend`,
`.git`, `.venv`, `__pycache__`, `staticfiles`, `.env`, `MailConfig.json`
secrets and `*.pem`).

---

## 6. Commands

### 6.1 Make targets

`make help` lists everything. Common ones:

| Target | Effect |
| --- | --- |
| `make env` | Copy `.env.example` to `.env` if missing |
| `make up` | Build and start the dev stack (foreground) |
| `make up-d` | Build and start the dev stack (detached) |
| `make down` | Stop the dev stack |
| `make logs` | Follow dev logs |
| `make prod-up` | Build and start the prod stack (detached) |
| `make prod-down` | Stop the prod stack |
| `make prod-logs` | Follow prod logs |
| `make migrate` | Run migrations in the backend container |
| `make makemigrations` | Generate migrations |
| `make check` | Django system checks |
| `make shell` | Django shell |
| `make test` | Backend tests |
| `make psql` | psql shell inside the database container |
| `make clean` | `docker compose down -v` — **deletes the database volume** |

### 6.2 Raw Docker commands

```
# Development
docker compose up --build
docker compose down

# Production
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build
docker compose -f docker-compose.yml -f docker-compose.prod.yml down

# One-off commands inside the running backend
docker compose exec backend python manage.py <subcommand>

# Follow logs of one service
docker compose logs -f backend
```

### 6.3 First run

```
cp .env.example .env          # or: make env
# edit .env: set DB_PASSWORD, SECRET_KEY, DORUN_ADMIN_EMAIL
docker compose up --build     # or: make up-d
```

Then open http://localhost:3000 (dev) or http://localhost (prod). On first
start the entrypoint waits for Postgres, applies `0001` + `0002`, and the
database is seeded.

---

## 7. Environment variables

All backend variables are read in `settings.py`; the frontend variable is read
by CRA at build time. See `.env.example` for the canonical list.

Compose itself also reads `.env` from the project directory for `${...}`
interpolation (for example `${DB_PASSWORD:?}` in the compose file), independent
of the `env_file:` directive that injects it into the container.

| Variable | Used by | Meaning |
| --- | --- | --- |
| `SECRET_KEY` | Django | Signing key. Set a strong unique value outside dev. |
| `DEBUG` | Django | `1`/`0`. Enables the dev server, verbose errors, `runserver`. |
| `ALLOWED_HOSTS` | Django | Comma-separated hostnames. |
| `DB_NAME` | Django / Postgres | Database name (default `DoRun`). |
| `DB_USER` | Django / Postgres | Database user (default `admin`). |
| `DB_PASSWORD` | Django / Postgres | Database password. Required by compose. |
| `DB_HOST` | Django | Compose sets this to `db`. |
| `DB_PORT` | Django | Default `5432`. |
| `CSRF_TRUSTED_ORIGINS` | Django | Comma-separated origins allowed for CSRF. |
| `CORS_ALLOWED_ORIGINS` | Django | Comma-separated CORS origins. |
| `CORS_ALLOW_ALL_ORIGINS` | Django | `1` to allow any origin (dev convenience). |
| `CSRF_COOKIE_SECURE` | Django | Send CSRF cookie only over HTTPS. |
| `CSRF_COOKIE_SAMESITE` | Django | `None` required for cross-site XHR with credentials. |
| `SESSION_COOKIE_SECURE` | Django | Send session cookie only over HTTPS. |
| `DORUN_ADMIN_EMAIL` | seed migration | Email of the seeded admin user. |
| `REACT_APP_BACKEND_URL` | frontend | Backend origin. Empty string = relative URLs. |

### Cookies and the plain-HTTP development choice

The frontend (`localhost:3000`) and backend (`localhost:8000`) are different
origins, and the app sends requests with credentials. For the Django CSRF cookie
to be sent, it must be `SameSite=None`, and `SameSite=None` requires `Secure`.
Browsers accept `Secure` cookies on `localhost` even over plain HTTP (localhost
is treated as a secure context), so development works without TLS. The defaults
in `settings.py` therefore keep `SameSite=None` + `Secure=True`; relax them only
for a non-localhost plain-HTTP deployment. HTTPS in production is intentionally
out of scope for now and can be added later with a reverse proxy such as Caddy.

---

## 8. Database behaviour

- **Fresh database** — the entrypoint runs `0001_initial` then
  `0002_default_data`, creating the tables and seeding roles and the admin.
- **Existing database** created from `SQL-Files/` — adopt it without recreating
  tables:
  ```
  docker compose exec backend python manage.py migrate --fake-initial
  ```
  `--fake-initial` marks `0001_initial` as applied because the tables already
  exist; `0002_default_data` then runs and seeds idempotently.
- **Data persistence** — data lives in the `pgdata` named volume and survives
  `docker compose down`. `docker compose down -v` (or `make clean`) deletes it.

`SQL-Files/` stays in the repository as reference documentation of the original
schema.

---

## 9. Dependencies

- **Backend** — pinned in `Backend/requirements.txt`, installed into the image
  with `pip`. Includes Django, DRF, `python-dotenv`, `psycopg`(+binary),
  `pandas`/`numpy`, and `gunicorn`.
- **Frontend** — pinned in `Frontend/frontend/package-lock.json`, installed with
  `npm ci` for deterministic builds.
- **Database** — provided by the `postgres:16-alpine` image; no local install.

To add a Python dependency: edit `requirements.txt`, then rebuild
(`docker compose build backend`). To add an npm dependency: change
`package.json`, commit the updated lockfile, and rebuild the frontend image.

---

## 10. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `database "DoRun" does not exist` | Wrong credentials in `.env`, or the volume was created with different settings. Align `.env` or recreate with `make clean`. |
| Backend restarts in a loop | Database not reachable or migrations failing; check `docker compose logs backend`. |
| Login/registration POST returns 403 | CSRF/cookie mismatch. Confirm `CSRF_COOKIE_SAMESITE=None`, `CSRF_COOKIE_SECURE` and that the frontend uses the backend origin. |
| Changes not reflected (dev) | Ensure the stack was started with the override (plain `docker compose up`); source is only bind-mounted in dev. |
| Frontend calls the wrong host in prod | It must be built with `REACT_APP_BACKEND_URL=""` (see `docker-compose.prod.yml`) so it uses relative URLs. |
| `docker: command not found` on Windows/WSL | Enable Docker Desktop → Settings → Resources → WSL Integration for the distro, then reopen the shell. |
| Mail-related error on registration in dev | Expected when `MailConfig.json`/SMTP is not set; the error is swallowed while `DEBUG` is on. |

---

## 11. Known limitations / not covered

- **HTTPS in production** is not configured. Put Caddy (or another TLS
  terminator) in front of the `frontend` service when needed.
- **The Windows installer** under `.Installer/` and the HTTPS dev certificate
  path (`doc/setup/certificates.md`) are unchanged and still supported.
- **Django admin is unstyled in production.** Django's default `/static/` URL is
  reserved by the React build (CRA outputs its bundle under `/static/`), so the
  production nginx config does not proxy `/static/` to Django. `collectstatic`
  still populates `STATIC_ROOT` (run automatically when `DEBUG=0`), but nothing
  serves it in the current prod setup. The admin at `/admin/` remains functional
  but unstyled. If styled admin matters, give Django a distinct `STATIC_URL`
  (e.g. `/django-static/`) and serve `STATIC_ROOT` from a shared volume.
- **Pre-existing bug** (not part of the Docker work): the password-reset views
  (`views.py` `resetpassword`, `resetUserPasswort`) call
  `Users.SetPassword`/`Users.SetJustPasswordWith_iduser`, but those methods live
  on the `pwd` class in `api/password.py`, so those endpoints currently fail.

---

## 12. Verification checklist

1. `cp .env.example .env` and set `DB_PASSWORD`, `SECRET_KEY`, `DORUN_ADMIN_EMAIL`.
2. `docker compose up --build`.
3. `docker compose exec backend python manage.py makemigrations --check` →
   `No changes detected`.
4. Inspect the database: `api_roles` has 3 rows; `api_users` has the admin.
5. Register a user and log in at http://localhost:3000.
6. Production smoke test:
   `docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build`
   then load http://localhost.
