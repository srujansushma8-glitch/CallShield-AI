.PHONY: install lint format typecheck test audit run-backend run-frontend check

ifeq ($(OS),Windows_NT)
	VENV_DIR := .venv/Scripts
	SYS_PY := python
else
	VENV_DIR := .venv/bin
	SYS_PY := python3
endif

BACKEND_PY := $(if $(wildcard backend/$(VENV_DIR)/python*),$(VENV_DIR)/python,$(SYS_PY))

install:
	cd backend && $(BACKEND_PY) -m pip install -r requirements-dev.txt
	cd frontend && npm ci

lint:
	cd backend && $(BACKEND_PY) -m ruff check . && $(BACKEND_PY) -m black --check .
	cd frontend && npm run lint && npm run format:check

format:
	cd backend && $(BACKEND_PY) -m ruff check --fix . && $(BACKEND_PY) -m black .
	cd frontend && npm run format

typecheck:
	cd backend && $(BACKEND_PY) -m mypy app
	cd frontend && npm run typecheck

test:
	cd backend && $(BACKEND_PY) -m pytest --cov=app --cov-fail-under=85
	cd frontend && npm test

audit:
	cd backend && $(BACKEND_PY) -m pip_audit -r requirements.txt
	cd frontend && npm audit --audit-level=high

run-backend:
	cd backend && $(BACKEND_PY) -m uvicorn app.main:app --reload --port 8000

run-frontend:
	cd frontend && npm run dev

check: lint typecheck test
