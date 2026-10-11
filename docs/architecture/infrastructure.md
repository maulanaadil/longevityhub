# Infrastructure, Environments & Delivery

This follows the PO report's minimal infrastructure: **Cloud Run + Cloud SQL Postgres + Cloud Storage + Secret Manager + GitHub Actions**, with no GKE, Redis, Cloud Build or Cloud Deploy. The microservice split adds **Pub/Sub** and **Cloud Scheduler**.

## 1. Environments

|                | Dev/Staging                                      | Production                                               |
| -------------- | ------------------------------------------------ | -------------------------------------------------------- |
| GCP project    | `longevityhub-staging`                           | `longevityhub-prod`                                      |
| Region         | `asia-southeast2` (Jakarta)                      | `asia-southeast2`                                        |
| Data           | **synthetic only**                               | operational                                              |
| Cloud SQL      | 1 shared-core instance, non-HA, 10 GiB           | 1 instance, 2 vCPU / 8 GiB, non-HA, 30 GiB, PITR on      |
| Cloud Run      | 11 services (added phase by phase), min 0, max 2 | 11 services, min 0 (gateway min 1 recommended), max 5–10 |
| Bucket         | `lh-staging-documents` (private)                 | `lh-prod-documents` (private, versioning on)             |
| Deploy trigger | merge to `main`                                  | git tag `v*` + manual approval (GitHub Environment)      |

## 2. Resource map per environment

```
Cloud Run services (ingress: all, auth: IAM except gateway)
  gateway              public (allUsers invoker), 1 vCPU / 512 MiB
  identity-service     1 vCPU / 512 MiB
  member-service       1 vCPU / 512 MiB
  screening-service    1 vCPU / 512 MiB
  membership-service   1 vCPU / 512 MiB
  passport-service     1 vCPU / 1 GiB    (compliance recompute)
  program-service      1 vCPU / 512 MiB
  community-service    1 vCPU / 512 MiB
  notification-service 1 vCPU / 512 MiB
  reporting-service    1 vCPU / 1 GiB    (projections, exports)
  task-service         1 vCPU / 512 MiB
Cloud Run jobs
  <service>-migrate    runs drizzle-kit migrate before each deploy
Cloud SQL (Postgres 16)
  databases: identity_db, member_db, screening_db, membership_db, passport_db,
             program_db, community_db, notification_db, reporting_db, task_db
  one DB user per service; each owns only its DB
Pub/Sub
  topics: <service>-events (×10) + <topic>-dlq
  push subscriptions: <consumer>--<producer> with attribute filters
Cloud Scheduler (OIDC → /internal/jobs/*)
  outbox-sweep (every 1 min, all producers), entry-reminders, compliance-recompute,
  materialize-tasks, week-rollover, weekly-summary, complete-events,
  membership-expiry, push-receipts
Cloud Storage: 1 private bucket, prefixes per service, lifecycle on reporting/exports (24 h)
Secret Manager: DB passwords, NIK encryption key, HMAC key, JWT signing key (`JWT_PRIVATE_JWK`), MFA encryption key, Expo access token
Artifact Registry: 1 Docker repo, cleanup policy keeps last 10 images per service
Service accounts: sa-<service> (runtime), sa-pubsub-push, sa-scheduler, sa-github-deployer (WIF)
```

### Cloud SQL connection budget

Ten services share one instance, so connections are the main limit. Cloud Run connects through the built-in Cloud SQL connector (unix socket, no VPC connector needed).

- Dev (shared-core) has a low `max_connections`, so the pool size is **2** per container and max instances is 2: 11 × 2 × 2 = 44 at most. Raise the `max_connections` flag if needed.
- Prod: pool **5** per container. Set `max_connections` explicitly and alert at 80 %.
- If we outgrow this, the next step is a managed connection pooler (Cloud SQL Managed Connection Pooling) or per-service instances. **Not needed for the MVP.**

## 3. CI/CD (GitHub Actions)

```mermaid
flowchart LR
  PR[Pull request] --> CI["turbo run lint check-types test --affected<br/>+ contract tests + drizzle migration check"]
  CI -->|merge main| BUILD["docker build (affected services)<br/>push → Artifact Registry"]
  BUILD --> MIG[Cloud Run job: migrate]
  MIG --> DEP[gcloud run deploy staging]
  DEP --> SMOKE[smoke tests via gateway]
  SMOKE -->|tag v*| APPROVE{{manual approval}}
  APPROVE --> PROD[migrate + deploy prod]
```

- Auth to GCP uses **Workload Identity Federation** (no JSON keys), as the PO report requires.
- Images are multi-stage: `bun install --frozen-lockfile` → `turbo prune <service> --docker` → build → `node:24-slim` runtime, non-root user.
- Migrations are **forward-only** and backward-compatible (expand → migrate → contract), so old and new revisions can run side by side during rollout.
- Pub/Sub topics, subscriptions and Scheduler jobs are declared in `infra/` (Terraform, or `gcloud` scripts for MVP speed) and applied by the same pipeline.

## 4. Local development

`docker compose up` gives you:

| Container                                                   | Purpose                                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `postgres:16`                                               | init script creates the databases and users for the services in the current phase (Phase 1: `identity_db`, `member_db`)              |
| `gcr.io/google.com/cloudsdktool/google-cloud-cli:emulators` | Pub/Sub emulator, with topics and subscriptions created by `scripts/dev-pubsub.ts` and pushing to `localhost:<port>/internal/events` |
| `fsouza/fake-gcs-server`                                    | Cloud Storage emulator for signed-URL flows                                                                                          |

`bun run dev` → `turbo run dev` starts the gateway and all services with `tsx watch` on fixed ports (gateway 8080, services 8081–8089). Internal auth is relaxed in local mode: `service-kit` accepts a dev header instead of Google ID tokens, and this mode is impossible to enable when `NODE_ENV=production`. The Expo app points to `http://<lan-ip>:8080`.

Seed scripts (`bun run seed`) create hubs, staff for every role with TOTP secrets printed to the console, packages, a passport template, compliance rule v1, and synthetic members at each lifecycle stage.

## 5. Backup & recovery

- Cloud SQL automated daily backups + PITR (7 days) in prod. Staging keeps daily backups only.
- **W7 restore drill**: restore prod-like staging into a clone instance, run smoke tests, and record RTO/RPO (PO gate W7).
- The bucket uses object versioning in prod and a soft-delete policy.

## 6. Cost changes vs the PO report (monthly, planning numbers)

| Item                                      | PO report (Dev / Prod) | Blueprint (Dev / Prod)                                     | Note                                                                                                 |
| ----------------------------------------- | ---------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Cloud Run – Web                           | 3 / 12                 | **0 / 0**                                                  | no web app                                                                                           |
| Cloud Run – API                           | 5 / 20                 | **8 / 32**                                                 | the same request volume spread over 11 services. Usage-billed with min 0, so we reuse the Web budget |
| Cloud Run – gateway min-instance 1 (prod) | —                      | **0 / ~8–10**                                              | optional. Removes cold-start fan-out. Verify in the calculator                                       |
| Pub/Sub                                   | —                      | **~0 / ~0**                                                | first 10 GiB/month free. MVP volume is far below that                                                |
| Cloud Scheduler                           | —                      | **~1 / ~1**                                                | 3 free jobs per billing account, US$0.10/job/month after                                             |
| Cloud Run jobs (migrations)               | —                      | **~0 / ~0**                                                | seconds per deploy                                                                                   |
| Everything else                           | unchanged              | unchanged                                                  | Cloud SQL, storage, secrets, registry, network, logging                                              |
| **Total change**                          |                        | **≈ +1 / +1** per month (+ ~9–11 prod with a warm gateway) | over 2 months: ≈ +US$4, or ≈ +US$24 with a warm gateway, on top of US$588.80                         |

Not in the PO budget and needed later: an email provider (invitations, password reset), SMS/WA OTP, Apple Developer (US$99/yr) and Google Play (US$25 once) for internal distribution in W8, and EAS paid tiers if the free build quota is exceeded.
