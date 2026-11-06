# Infrastructure, Environments & Delivery

> **As built (6 Nov 2026):** there is no GCP environment yet. The code runs locally (§4), and CI verifies every pull request and builds the service images on push to `dev` and `main` (§3). §1–§2 and §5–§6 are the **planned** target for when the GCP staging project exists (P1-D11). They plan for 4 Cloud Run services: gateway, identity-service, member-service and notification-service ([ADR-002](./README.md#adr-002-two-services-notification-is-the-only-planned-split)).

This follows the PO report's minimal infrastructure: **Cloud Run + Cloud SQL Postgres + Cloud Storage + Secret Manager + GitHub Actions**, with no GKE, Redis, Cloud Build or Cloud Deploy. The service split adds **Pub/Sub** (identity events and notification requests) and **Cloud Scheduler** (jobs).

## 1. Environments (planned)

|                | Dev/Staging                            | Production                                              |
| -------------- | -------------------------------------- | ------------------------------------------------------- |
| GCP project    | `longevityhub-staging`                 | `longevityhub-prod`                                     |
| Region         | `asia-southeast2` (Jakarta)            | `asia-southeast2`                                       |
| Data           | **synthetic only**                     | operational                                             |
| Cloud SQL      | 1 shared-core instance, non-HA, 10 GiB | 1 instance, 2 vCPU / 8 GiB, non-HA, 30 GiB, PITR on     |
| Cloud Run      | 4 services, min 0, max 2               | 4 services, min 0 (gateway min 1 recommended), max 5–10 |
| Bucket         | `lh-staging-documents` (private)       | `lh-prod-documents` (private, versioning on)            |
| Deploy trigger | merge to `main`                        | git tag `v*` + manual approval (GitHub Environment)     |

## 2. Resource map per environment (planned)

```
Cloud Run services (ingress: all, auth: IAM except gateway)
  gateway              public (allUsers invoker), 1 vCPU / 512 MiB
  identity-service     1 vCPU / 512 MiB
  member-service       1 vCPU / 1 GiB    (all domain modules, compliance recompute, exports)
  notification-service 1 vCPU / 512 MiB
Cloud Run jobs
  <service>-migrate    runs drizzle-kit migrate before each deploy
Cloud SQL (Postgres 16)
  databases: identity_db, member_db, notification_db
  one DB user per service; each owns only its DB
Pub/Sub
  topics: identity-service-events, member-service-events (+ <topic>-dlq)
  push subscription: notification-service--member-service-events, filtered to notification.requested.v1,
    dead-letter to <topic>-dlq after 5 attempts (rejected events answer 422)
Cloud Scheduler (OIDC → /internal/jobs/*)
  member-service: outbox-sweep (every 1 min), events-prune (daily), entry-reminders,
    compliance-recompute, materialize-tasks, week-rollover, weekly-summary, complete-events,
    membership-expiry
  identity-service: outbox-sweep (every 1 min), events-prune (daily)
  notification-service: events-prune (daily); scheduled, receipts (planned jobs)
Cloud Storage: 1 private bucket, prefixes per module, lifecycle on reporting/exports (24 h)
Secret Manager: DB passwords, NIK encryption key, HMAC key, JWT signing key (`JWT_PRIVATE_JWK`), MFA encryption key, Expo access token
Artifact Registry: 1 Docker repo, cleanup policy keeps last 10 images per service
Service accounts: sa-<service> (runtime), sa-pubsub-push, sa-scheduler, sa-github-deployer (WIF)
```

### Cloud SQL connection budget

Four services share one instance. Cloud Run connects through the built-in Cloud SQL connector (unix socket, no VPC connector needed).

- Dev (shared-core) has a low `max_connections`, so the pool size is **2** per container and max instances is 2: 4 × 2 × 2 = 16 at most. Raise the `max_connections` flag if needed.
- Prod: pool **5** per container. Set `max_connections` explicitly and alert at 80 %.
- If we outgrow this, the next step is a managed connection pooler (Cloud SQL Managed Connection Pooling) or per-service instances. **Not needed for the MVP.**

## 3. CI/CD (GitHub Actions)

### Built

| Workflow        | Trigger                   | Does                                                                                                                                                                                           |
| --------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml` verify | PRs, push to `dev`/`main` | `bun install --frozen-lockfile` → `turbo run lint check-types` → drizzle migration drift check → `turbo run test` → `turbo run build`                                                          |
| `ci.yml` images | push to `dev` and `main`  | `docker build` of `gateway`, `identity-service`, `member-service` and `notification-service` from the root `Dockerfile` (`SERVICE` and `SERVICE_DIR` build args). Images are built, not pushed |
| `pr-policy.yml` | pull requests             | Conventional Commits title; only `dev` may merge into `main`                                                                                                                                   |

Branch protection is not configured on `main` or `dev`, so these checks are advisory until it is.

### Planned

```mermaid
flowchart LR
  PR[Pull request] --> CI["verify (built)"]
  CI -->|merge dev| BUILD["docker build (built)<br/>push → Artifact Registry"]
  BUILD --> MIG[Cloud Run job: migrate]
  MIG --> DEP[gcloud run deploy staging]
  DEP --> SMOKE[smoke tests via gateway]
  SMOKE -->|dev → main, tag v*| APPROVE{{manual approval}}
  APPROVE --> PROD[migrate + deploy prod]
```

- Auth to GCP uses **Workload Identity Federation** (no JSON keys), as the PO report requires.
- Images (built today) are multi-stage: `turbo prune <service> --docker` → `bun install --frozen-lockfile` and build → `node:24-slim` runtime as the non-root `node` user.
- Migrations are **forward-only** and backward-compatible (expand → migrate → contract), so old and new revisions can run side by side during rollout.
- Pub/Sub topics, subscriptions and Scheduler jobs are declared in `infra/` (Terraform, or `gcloud` scripts for MVP speed) and applied by the same pipeline. `infra/pubsub.sh` creates the topics, dead-letter topics (each with a `--hold` subscription so dead letters are kept for replay), the publisher and Pub/Sub service-agent bindings, and notification-service's OIDC push subscription with 5 delivery attempts. It is not run yet: no GCP project exists.

## 4. Local development

Docker only provides infrastructure; the apps run as local Bun processes with hot reload (AGENTS.md: do not build or run service containers for local work).

| Container (`docker-compose.yml`)                          | Port    | Purpose                                                                                                                    |
| --------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `postgres:16-alpine`                                      | `54321` | `docker/postgres/init.sql` creates `identity_db`, `member_db` and `notification_db`, each with its own user, and `pg_trgm` |
| `fsouza/fake-gcs-server`                                  | `4443`  | Cloud Storage stand-in for signed uploads and downloads                                                                    |
| `google-cloud-cli:emulators` (profile `pubsub`, optional) | `8085`  | Pub/Sub emulator for `EVENT_TRANSPORT=pubsub`; topics via `bun run --cwd packages/events dev:pubsub`                       |

```sh
bun run infra:up                # docker compose up -d
# once, if your Postgres volume predates notification-service:
docker compose exec -T postgres psql -U postgres < docker/postgres/notification-db.sql
bun run db:migrate && bun run seed
bun run dev                     # turbo run dev
bun run --cwd apps/mobile start # Metro
```

| Process              | Port   |
| -------------------- | ------ |
| gateway              | `8080` |
| identity-service     | `8081` |
| member-service       | `8082` |
| notification-service | `8083` |
| dashboard            | `3000` |
| Metro (Expo)         | `8090` |

Conductor workspaces run the same commands through `.conductor/settings.toml`. Services use `tsx watch` with `.env` copied from `.env.example`. Internal auth runs in `dev` mode (an `x-internal-caller` header instead of a Google ID token), which `service-kit` refuses when `NODE_ENV=production`. identity-service events default to `EVENT_TRANSPORT=log`; member-service defaults to `http`, delivering `notification.requested.v1` to `http://localhost:8083/internal/events`. The Expo app points to `http://<lan-ip>:8080`.

`bun run seed` creates the pilot hubs (`JKT01`, `DPS01`), one staff user per hub role with TOTP enabled (secrets printed to the console), and the packages. The `longevityhub-demo` and `verify-longevityhub` skills in `.agents/skills` drive a running stack.

## 5. Backup & recovery (planned)

- Cloud SQL automated daily backups + PITR (7 days) in prod. Staging keeps daily backups only.
- **W7 restore drill**: restore prod-like staging into a clone instance, run smoke tests, and record RTO/RPO (PO gate W7).
- The bucket uses object versioning in prod and a soft-delete policy.

## 6. Cost changes vs the PO report (monthly, planning numbers from v0.2)

| Item                                      | PO report (Dev / Prod) | Blueprint (Dev / Prod)                                     | Note                                                                                                    |
| ----------------------------------------- | ---------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Cloud Run – Web                           | 3 / 12                 | **0 / 0**                                                  | v0.2 had no web app; the Next.js dashboard is not costed yet                                            |
| Cloud Run – API                           | 5 / 20                 | **8 / 32**                                                 | v0.2 estimate for 11 services; with 4 it is lower. Recompute in the calculator. Usage-billed with min 0 |
| Cloud Run – gateway min-instance 1 (prod) | —                      | **0 / ~8–10**                                              | optional. Removes cold-start fan-out. Verify in the calculator                                          |
| Pub/Sub                                   | —                      | **~0 / ~0**                                                | first 10 GiB/month free. MVP volume is far below that                                                   |
| Cloud Scheduler                           | —                      | **~1 / ~1**                                                | 3 free jobs per billing account, US$0.10/job/month after                                                |
| Cloud Run jobs (migrations)               | —                      | **~0 / ~0**                                                | seconds per deploy                                                                                      |
| Everything else                           | unchanged              | unchanged                                                  | Cloud SQL, storage, secrets, registry, network, logging                                                 |
| **Total change**                          |                        | **≈ +1 / +1** per month (+ ~9–11 prod with a warm gateway) | over 2 months: ≈ +US$4, or ≈ +US$24 with a warm gateway, on top of US$588.80                            |

Not in the PO budget and needed later: an email provider (invitations, password reset), SMS/WA OTP, Apple Developer (US$99/yr) and Google Play (US$25 once) for internal distribution in W8, and EAS paid tiers if the free build quota is exceeded.
