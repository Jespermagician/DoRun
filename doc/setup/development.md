# Developer Quickstart

Run DoRun locally with Docker Compose. This is the short path; see
[Docker / Docker Compose setup](docker.md) for architecture, full
configuration, and production details.

## At a glance

| Part | Address |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| PostgreSQL | localhost:5432 |

Repository layout:

| Path | Contents |
| --- | --- |
| `Backend/` | Django backend and REST API |
| `Frontend/frontend/` | React frontend |
| `SQL-Files/` | Legacy schema reference |
| `.Installer/` | Legacy Windows installer |

## Before you start

- Docker Engine with Compose v2
- `make` (optional; raw `docker compose` commands work too)
- Free ports `3000`, `8000`, and `5432`

Check Docker:

```bash
docker --version
docker compose version
```

On Windows, use WSL2 with Docker Desktop integration and run the commands
from a WSL terminal.

## Quick start

1. Open a terminal in the repository root.

2. Create the environment file:

   ```bash
   make env
   ```

   This copies `.env.example` to `.env` only when `.env` does not exist.

3. Edit `.env` and set at least:

   ```env
   DB_PASSWORD=choose-a-strong-db-password
   SECRET_KEY=choose-a-long-random-string
   DORUN_ADMIN_EMAIL=admin@example.com
   ```

   `DB_PASSWORD` must not be empty. Compose stops with
   `set DB_PASSWORD in .env` when it is missing.

4. Build and start the development stack:

   ```bash
   make up
   ```

   Use `make up-d` to run in the background.

5. Open http://localhost:3000.

The first build takes a few minutes. The backend waits for PostgreSQL, then
applies migrations automatically. Later starts are faster.

## What starts

- **frontend** — React development server with hot reload on port `3000`
- **backend** — Django development server with hot reload on port `8000`
- **db** — PostgreSQL 16 with a persistent `pgdata` volume

The development Compose file is loaded automatically by `make up` and
`docker compose up`. The production setup is documented in
[Docker / Docker Compose setup](docker.md).

## Everyday commands

Run `make help` to list all targets.

| Command | Effect |
| --- | --- |
| `make up` | Build and start the development stack in the foreground |
| `make up-d` | Build and start in the background |
| `make down` | Stop the stack; database data stays in the volume |
| `make logs` | Follow all development logs |
| `make migrate` | Apply Django migrations |
| `make makemigrations` | Create new migrations |
| `make check` | Run Django system checks |
| `make shell` | Open the Django shell |
| `make test` | Run backend tests |
| `make psql` | Open a PostgreSQL shell |
| `make clean` | Stop the stack and delete the database volume |

> **Warning:** `make clean` runs `docker compose down -v` and deletes all
> local database data. Use it only when you want a fresh database.

## Environment variables

`.env.example` is the canonical list. The most important values are:

| Variable | Purpose |
| --- | --- |
| `SECRET_KEY` | Django signing key. Change it outside local development. |
| `DEBUG` | `1` for development, `0` for production. |
| `DB_NAME` | PostgreSQL database name. Default: `DoRun`. |
| `DB_USER` | PostgreSQL user. Default: `admin`. |
| `DB_PASSWORD` | PostgreSQL password. Required by Compose. |
| `DB_HOST` | Database host. Compose sets this to `db`; use `localhost` outside Docker. |
| `DB_PORT` | PostgreSQL port. Default: `5432`. |
| `DORUN_ADMIN_EMAIL` | Email of the admin user created by the first migration. |
| `CSRF_TRUSTED_ORIGINS` | Comma-separated origins allowed to send CSRF requests. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins allowed to call the API. |
| `REACT_APP_BACKEND_URL` | Backend origin for the frontend. Empty means relative `/api/...` URLs. |

The development stack sets `REACT_APP_BACKEND_URL=http://127.0.0.1:8000`
automatically through `docker-compose.override.yml`.

## First login and test accounts

The first migration seeds:

- roles `Admin`, `Helfer`, and `Laeufer`
- one admin user with the email from `DORUN_ADMIN_EMAIL`

The seeded admin starts with the password `Admin123!`. On the first sign-in,
the UI requires changing this password before other pages are accessible.
Migration `0003_admin_default_password.py` fills only an empty admin password;
an existing admin password is left unchanged.

Normal registration creates an **unverified** user, and verification normally
happens through email.

For local testing without a mail server, mark a user as verified directly:

```bash
make psql
```

```sql
UPDATE api_users SET verified = true WHERE email = 'you@example.com';
```

Log in with `admin@example.com` (or the address in `DORUN_ADMIN_EMAIL`) and
`Admin123!`, then set a new password when prompted.

## Optional: mail configuration

Mail is needed for registration and donation verification links. To
configure it:

```bash
cp Backend/CustomData/MailConfig.json.example Backend/CustomData/MailConfig.json
```

Fill in the SMTP values. Do not commit the real `MailConfig.json`; it is
gitignored.

In development, registration still succeeds when mail is not configured
because the mail error is swallowed while `DEBUG=1`. The user stays
unverified until you verify them manually.

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `set DB_PASSWORD in .env` | `DB_PASSWORD` is empty. Set it in `.env`. |
| `port is already allocated` | Another process uses `3000`, `8000`, or `5432`. Stop it or change the port mapping. |
| Backend restarts in a loop | Database is unreachable or migrations fail. Check `make logs`. |
| Login or registration returns `403` | CSRF/cookie mismatch. Check the CSRF and CORS origins in `.env`, clear cookies, and use the same hostname consistently. |
| Code changes do not reload | Start with `make up` so the development override is loaded. Wait for the watcher to rebuild. |
| Registration says mail was sent, but no mail arrives | SMTP is not configured, or `MailConfig.json` is wrong. Check the logs. |
| Admin cannot log in | The seeded admin starts with `Admin123!` and must change it on first sign-in. If it was already changed, reset it from the Django shell or Django admin. |
| `make clean` removed data | Expected. `make clean` deletes the `pgdata` volume. |

## Known issues

- The email-based password-reset endpoint in `views.py` still calls a method
  that does not exist on the `Users` model, so it fails.
- Registration requires a verified account. Without SMTP, verify users
  directly in the database for local testing.
- Production Django admin is functional but unstyled because the React
  build owns `/static/`.
- Production HTTPS is not configured; put a TLS reverse proxy in front of
  the frontend when needed.

See [Security & error fixes](../error_sec_learnings/security-and-error-fixes.md)
and [Docker / Docker Compose setup](docker.md) for details.

## Next steps

- [Docker / Docker Compose setup](docker.md)
- [SSL certificates (development)](certificates.md)
- [Useful commands](commands.md)
