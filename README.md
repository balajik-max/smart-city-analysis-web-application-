# Davangere Smart Urban Survey & Architecture Dashboard

Monolithic FastAPI + PostGIS backend with a React/MapLibre frontend, built strictly in the phase order defined in `Davangere_Master_Build_Prompt.md`. **No AI-based damage/anomaly detection** — the AI layer only reasons over already human-verified data.

## Status: Phases 1-11 complete (full build order)

All phases from the build order are implemented and were smoke-tested against a real running stack (real file uploads, real DB rows, real JWT-authenticated role checks). See "What still needs a human" at the bottom before treating this as production-ready.

## Architecture

Single deployable backend service, internally modularized, plus a separate frontend container:

```
backend/
  app/
    core/       # settings (env-var driven), S3-compatible storage client
    db/         # SQLAlchemy async engine/session
    models/     # ORM models = source of truth for schema
    ingestion/  # reader-registry (GIS/Table + stub readers) + upload API (Phase 2)
    query/      # bbox feature API, dashboard, review workflow, activity/notifications (Phase 3-6, 9)
    ai/         # Claude-backed grounded AI endpoints (Phase 7-8)
    auth/       # JWT + bcrypt, role-enforcement dependencies (Phase 10)
  alembic/      # migrations
  seed.py       # creates 2 test users
  Dockerfile
frontend/
  src/
    lib/api.ts          # fetch wrapper, JWT storage
    context/AuthContext.tsx
    components/MapView.tsx        # MapLibre: satellite base layer, pins, heatmap toggle
    components/NotificationBell.tsx
    pages/LoginPage.tsx
    pages/DashboardPage.tsx       # summary cards, ward/monthly charts (Recharts), list view
    pages/AIPage.tsx              # grounded AI chat panel
  Dockerfile           # multi-stage build -> nginx
docker-compose.yml     # db (Postgres+PostGIS), minio (S3-compatible), api, web
.env.example
```

## Local setup

Prerequisites: Docker Desktop, `docker compose` v2.

```bash
cp .env.example .env        # fill in real secrets locally; never commit .env
docker compose up -d db minio
docker compose build api web
docker compose run --rm api alembic upgrade head
docker compose run --rm api python seed.py
docker compose up -d api web
curl http://localhost:8000/healthz
```

Open `http://localhost:5173` and log in with one of the seeded users below.

Verify schema directly (do not trust the API alone):

```bash
docker compose exec db psql -U davangere -d davangere -c "\dt public.*"
docker compose exec db psql -U davangere -d davangere -c "SELECT email, role FROM users;"
```

Test users seeded (bcrypt-hashed, never plaintext):
- `admin@davangere.gov.in` / `AdminPass123!` (role: admin)
- `architect@davangere.gov.in` / `ArchPass123!` (role: architect)

### Creating new migrations

Models in `app/models/` are the source of truth. After changing a model:

```bash
docker compose run --rm api alembic revision --autogenerate -m "describe the change"
```

Then **manually check the generated file** before applying:
1. Add `import geoalchemy2` to the top if any `Geometry` column changed (Alembic's autogenerate doesn't add this import automatically).
2. Confirm no extension-owned tables (`tiger.*`, `topology.*`, `spatial_ref_sys`) show up as drops — `alembic/env.py` already filters these via `include_object`, but double check on schema changes to the PostGIS extension.

Apply with `docker compose run --rm api alembic upgrade head`.

## API surface

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `GET /auth/me` |
| Ingestion | `POST /datasets/upload` (multipart, requires auth), `GET /datasets/{id}`, `DELETE /datasets/{id}` (admin only) |
| Map/query | `GET /features?bbox=...&ward=&category=&status=&architect=&file_type=` (bbox-filtered GeoJSON) |
| Dashboard | `GET /dashboard/summary`, `/ward-stats`, `/monthly`, `/response-times`, `/health-score`, `/features-list` |
| Review workflow | `POST /features/{id}/review` (admin only, assign), `PATCH /review-items/{id}`, `POST /review-items/{id}/comments`, `PATCH /features/{id}/status`, `POST /survey-requests` |
| Activity/notifications | `GET /activity-log?feature_id=`, `GET /notifications?user_id=`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read` |
| AI (grounded) | `POST /ai/summarize`, `/ask`, `/prioritize`, `/recommend/{feature_id}`, `/compare`, `/predict`, `/report` |

All write endpoints require a JWT (`Authorization: Bearer <token>` from `/auth/login`); assignment and dataset deletion additionally require the `admin` role, enforced server-side via `app/auth/security.py:require_role` — verified with direct curl calls returning 403 for a non-admin architect token, not just a hidden UI button.

### AI grounding pattern

Every `/ai/*` endpoint: (1) takes the request's filters (ward/category/feature id/date range), (2) queries real rows from Postgres via `app/ai/context.py`, (3) injects those rows as text into the Claude prompt, (4) instructs the model to answer only from that data, (5) returns the model's text — with `/recommend` and `/predict` responses prefixed server-side (not just requested via the prompt) with "AI suggestion — requires engineer approval" / "Estimate only — not a guarantee" labels, so the disclaimer can't be silently dropped by the model. Requires `ANTHROPIC_API_KEY` in `.env`; without it, endpoints return a real `503` error rather than fabricating an answer.

## Cloud deployment plan (provider-agnostic by design)

Everything is configured via environment variables (`app/core/config.py`) and containerized, so the same images run unmodified against local Docker or any managed cloud service. No provider has been chosen yet — this keeps that decision open.

| Local (docker-compose) | Cloud equivalent (any provider) |
|---|---|
| `db` service (postgis/postgis image) | Managed Postgres with PostGIS enabled: AWS RDS for PostgreSQL, Azure Database for PostgreSQL Flexible Server, or GCP Cloud SQL for PostgreSQL |
| `minio` service | S3-compatible object storage: AWS S3, Azure Blob Storage, or GCS — `boto3`/S3 API client already used, only `S3_ENDPOINT_URL`/credentials change |
| `api` service (Dockerfile) | Any container host: AWS ECS/Fargate or App Runner, Azure Container Apps, GCP Cloud Run — same image, same env vars |
| `web` service (nginx serving the Vite build) | Static hosting/CDN: S3+CloudFront, Azure Static Web Apps, GCS+Cloud CDN, or the same container on Cloud Run/Container Apps |
| `.env` file | Cloud secrets manager (AWS Secrets Manager, Azure Key Vault, GCP Secret Manager) injected as env vars at deploy time — never bake secrets into the image |

When a provider is chosen, the only changes needed are: `DATABASE_URL`, `S3_ENDPOINT_URL`/credentials, `VITE_API_BASE_URL` (must point at the API's public hostname, not a docker-internal one), and the container hosting target — no application code changes.

Deployment readiness checklist:
- [x] Dockerfiles build working images for both `api` and `web`
- [x] docker-compose for full local stack (db, object storage, api, web)
- [x] `.env.example` checked in, `.env` gitignored
- [x] JWT auth + server-side role enforcement verified via direct API calls (not just UI)
- [ ] CI pipeline (build images, run Alembic migrations against a throwaway DB, run tests)
- [ ] Managed Postgres+PostGIS instance provisioned once a provider is chosen
- [ ] Object storage bucket provisioned + IAM role (avoid long-lived static keys in prod)
- [ ] TLS termination / load balancer in front of the API and web service
- [ ] `ANTHROPIC_API_KEY` provisioned via secrets manager for AI features to activate

## What still needs a human before this ships

- **No visual browser verification of the frontend was performed in this environment** — the host had a nearly-full disk (see below) that blocked installing a headless browser. Typecheck and production build both succeed and every backend endpoint was verified via curl/psql, but nobody has looked at the rendered map/dashboard yet.
- **Host disk space**: C: drive had only ~300MB-6GB free during this build (out of 477GB). This is worth investigating independent of this project — it will affect other tooling too.
- **CI pipeline and cloud provider** are intentionally not chosen yet (per instruction to stay provider-agnostic) — pick a provider and wire up CI before a real deployment.
- Infrastructure health score weights (`HEALTH_SCORE_WEIGHT_*` in `.env`) and the "high severity" threshold (currently hardcoded at severity ≥ 4 in `app/query/dashboard_router.py`) are reasonable defaults, not confirmed requirements — confirm with stakeholders.

## Anti-patterns actively avoided

- No hardcoded secrets — everything reads from `Settings` (`pydantic-settings`), sourced from `.env`/environment.
- No fake data anywhere — every dataset upload produces real `features` rows (verified via direct `psql` query) or a real `failed` status with a real error message; unsupported formats (Orthomosaic/CAD/Media/PDF) fail loudly rather than faking success.
- Passwords are bcrypt-hashed before storage, never logged or stored plaintext.
- Migrations are reversible (`downgrade` tested down to `base` and back up to `head`).
- Every feature/review-item write inserts into `activity_log` (ingestion, assignment, comments, status changes) — verified via direct query, not just UI display.
- AI endpoints are grounded in real queried rows and refuse to answer (real `503`, not a fabricated response) when `ANTHROPIC_API_KEY` isn't configured.
- Role checks are enforced server-side (`require_role` dependency), verified via direct curl calls with a non-admin token returning 403 — not just a hidden button in the UI.
