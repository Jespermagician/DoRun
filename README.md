# DoRun

- DoRun is a web-based software to manage a charity run, created in a project as preparation for the final apprenticeship project by 4 developer.
- DoRun development has continued to create management software that is 100% customisable and can be hosted on anyone's server, not through third party applications or APIs.

<hr>

## Special features
1. Self hostable
2. Free software
3. low infrastructure costs
4. Simple UI 
5. Sponsors don't have to log in



<hr>

<br> ⠀⠀⠀ ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣀⡀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣾⣿⣿⣷⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠸⣿⣿⣿⡿⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣀⣤⡈⠛⢉⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣴⣿⣿⣿⣿⣿⣿⠃⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⣴⣿⣿⢿⣿⣿⣿⣿⣿⠀⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⢰⣿⡏⠀⢸⣿⣿⣿⣿⡇⢸⣷⣤⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⣼⣿⠁⠀⢸⣿⣿⣿⣿⠁⠀⠙⠻⢿⣿⣶⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠛⠋⠀⠀⠸⣿⣿⣿⡏⠀⠀⠀⠀⠀⠈⠉⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣄⠙⣿⣿⣷⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢸⣿⣦⠈⢿⣿⣿⣦⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣼⣿⡟⠀⠀⠻⣿⣿⣧⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⠀⣠⣾⣿⠟⠁⠀⠀⠀⠘⢿⣿⣧⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
<br>⠀⠀⠀⠀⠀⠀⠀⢾⣿⠟⠁⠀⠀⠀⠀⠀⠀⠈⢻⣿⠇⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀

<hr>

## Setup

To run DoRun you need to set up the DBMS Interface. To set up the Database you need the sql files in `/SQL-Files`. 
- Mail: 
    - create the file `...\DoRun\Backend\BackendApp\mail\MailConfig.json`
    - how? read: `...\DoRun\Backend\BackendApp\mail\interface.py`

>  A Release for Windows will be released soon, which includes an installer

<hr>

## Run with Docker

Prerequisites: Docker with the Compose plugin.

1. Create your environment file and set the secrets:
```
cp .env.example .env
```
Set at least `DB_PASSWORD`, `SECRET_KEY`, and `DORUN_ADMIN_EMAIL` in `.env`.

2. Development (hot reload, plain HTTP):
```
docker compose up --build
```
- Frontend: http://localhost:3000
- Backend: http://localhost:8000
- Postgres: localhost:5432

3. Production (Gunicorn + Nginx on port 80):
```
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build
```
The app is served on http://localhost. HTTPS can be added later with a reverse proxy such as Caddy.

The Windows installer workflow under `.Installer/` is unchanged.

<hr>

## Setup and run with Make

The root `Makefile` wraps the Docker Compose commands. Run `make` to list every target:

```
make
```

Requirements: `make` (GNU Make) and Docker with the Compose plugin.

1. Create `.env` from the example (does not overwrite an existing file):
```
make env
```
Then set at least `DB_PASSWORD`, `SECRET_KEY`, and `DORUN_ADMIN_EMAIL` in `.env`.

2. Start the development stack (builds, applies migrations, seeds the admin):
```
make up       # foreground, logs in the terminal
make up-d     # detached
```
- Frontend: http://localhost:3000
- Backend: http://localhost:8000
- Postgres: localhost:5432

3. Stop the stack:
```
make down
```

4. Common maintenance targets:
```
make logs            # tail dev logs
make migrate         # apply migrations
make makemigrations  # generate migrations
make check           # Django system checks
make shell           # Django shell
make test            # backend tests
make psql            # psql inside the db container
```

5. Production stack (Gunicorn + Nginx on port 80):
```
make prod-up
make prod-logs
make prod-down
```
The app is served on http://localhost. HTTPS can be added later with a reverse proxy such as Caddy.

> `make clean` stops the stack **and deletes the database volume**. All data is lost.

<hr>

## First admin login

The first migration seeds one admin account:

- Email: the value of `DORUN_ADMIN_EMAIL` in `.env` (default `admin@example.com`)
- Password: `Admin123!`

After you sign in, the app requires a new password before you can use the admin pages.

If `Admin123!` is rejected, the password was already changed. Reset it from the backend shell:

```
make shell
```

```python
from api.models import Users
from api.password import pwd

u = Users.objects.get(email="admin@example.com")
h, s = pwd.PasswordHashing("Admin123!")
u.password_hash = bytes.fromhex(h)
u.salt = bytes.fromhex(s)
u.must_change_password = True
u.logintrys = 0
u.save()
```

Then log in with `admin@example.com` and `Admin123!`, and set a new password when prompted.

<hr>
 <i>Contributors Fabian, Jannik, Jesper, Nico</i>
