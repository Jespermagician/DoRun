COMPOSE := docker compose
COMPOSE_PROD := docker compose -f docker-compose.yml -f docker-compose.prod.yml
BACKEND := backend

.DEFAULT_GOAL := help

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

env: ## Create .env from .env.example (no overwrite)
	@test -f .env || cp .env.example .env
	@echo ".env ready"

up: ## Start dev stack (build, foreground)
	$(COMPOSE) up --build

up-d: ## Start dev stack (build, detached)
	$(COMPOSE) up --build -d

down: ## Stop dev stack
	$(COMPOSE) down

logs: ## Tail dev logs
	$(COMPOSE) logs -f

prod-up: ## Start prod stack (build, detached)
	$(COMPOSE_PROD) up --build -d

prod-down: ## Stop prod stack
	$(COMPOSE_PROD) down

prod-logs: ## Tail prod logs
	$(COMPOSE_PROD) logs -f

migrate: ## Apply migrations (dev)
	$(COMPOSE) exec $(BACKEND) python manage.py migrate --noinput

makemigrations: ## Generate migrations (dev)
	$(COMPOSE) exec $(BACKEND) python manage.py makemigrations

check: ## Run Django system checks (dev)
	$(COMPOSE) exec $(BACKEND) python manage.py check

shell: ## Open Django shell (dev)
	$(COMPOSE) exec $(BACKEND) python manage.py shell

test: ## Run backend tests (dev)
	$(COMPOSE) exec $(BACKEND) python manage.py test

psql: ## Open psql shell in db (dev)
	$(COMPOSE) exec db sh -c 'psql -U "$${POSTGRES_USER:-admin}" -d "$${POSTGRES_DB:-DoRun}"'

clean: ## Stop dev stack and delete volumes (destroys DB data)
	$(COMPOSE) down -v

.PHONY: help env up up-d down logs prod-up prod-down prod-logs migrate makemigrations check shell test psql clean
