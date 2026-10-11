# LongevityHub (Indonesia Longevity Community Hub)

TypeScript microservices backend for the ILCH CRM, plus (later) one role-based Expo React Native app.

- Architecture blueprint: [docs/architecture](docs/architecture/README.md)
- Delivery phases: [docs/roadmap](docs/roadmap/README.md). **Phase 1 (registration) is implemented**, see [phase-1-registration.md](docs/roadmap/phase-1-registration.md#implementation-status)

## What runs in Phase 1

| Workspace                   | Port | Purpose                                                                                                      |
| --------------------------- | ---- | ------------------------------------------------------------------------------------------------------------ |
| `apps/gateway`              | 8080 | Public BFF: token check, staff MFA enforcement, rate limits, routing, `/v1/me`, merged API docs (`/v1/docs`) |
| `services/identity-service` | 8081 | Member sign-up, sign-in, refresh-token rotation, staff invitations + TOTP MFA, roles, hubs, JWKS             |
| `services/member-service`   | 8082 | Calon Member self-service registration, Admin review, duplicates, consents, Member ID, corrections           |
| `packages/contracts`        | –    | Zod schemas: enums, DTOs, events, error codes (shared with the app)                                          |
| `packages/service-kit`      | –    | Hono app factory, auth guards, problem+json, idempotency, outbox/audit, DB helpers, logging                  |
| `packages/events`           | –    | Outbox publisher, Pub/Sub / HTTP transports, idempotent consumer                                             |
| `packages/storage`          | –    | Signed URLs for Cloud Storage (fake-gcs locally)                                                             |

Data and content are in **Bahasa Indonesia** (tables, columns, status values, error titles); code, API keys, events and logs are in English. See [the naming convention](docs/architecture/cross-cutting.md#7-language--naming-convention) and [glossary](docs/architecture/glossary.md).

## Prerequisites

- Bun 1.3.14, Node ≥ 24, Docker (Postgres, fake-gcs and Testcontainers)

## Local development

```sh
bun install
bun run infra:up                                   # Postgres :54321, fake-gcs :4443
for d in services/identity-service services/member-service apps/gateway; do cp -n $d/.env.example $d/.env; done
bun run db:migrate                                 # services also migrate on start in development
bun run --cwd services/identity-service seed       # pilot hubs + one staff user per role (prints TOTP secrets)
bun run dev                                        # gateway :8080, identity :8081, member :8082
```

- API docs: http://localhost:8080/v1/docs (each service also has `/docs`).
- Run the full journey (sign-up → review → Member ID) against the running stack:

  ```sh
  DEMO_ADMIN_TOTP_SECRET=<admincrm.jkt01 secret from the seed output> bun run --cwd apps/gateway demo
  ```

- Events are delivered service-to-service over HTTP locally (`EVENT_TRANSPORT=http`). To use the Pub/Sub emulator instead, see `docker-compose.yml` (`--profile pubsub`).
- Seeded staff sign in with `Rahasia-Dev-123` plus a TOTP code. Members sign up through `POST /v1/auth/sign-up`.

## Quality gates

```sh
bun run lint
bun run check-types
bun run test        # unit + integration (Testcontainers Postgres) + gateway end-to-end
bun run build       # tsdown bundles in */dist
```

New columns or tables: edit `src/db/schema.ts` → `bun run db:generate` → commit the migration and update the glossary.

## Container image

One Dockerfile for every service:

```sh
docker build --build-arg SERVICE=member-service --build-arg SERVICE_DIR=services/member-service -t member-service .
```

In production, migrations run as a separate step (`node dist/db/migrate.mjs`, a Cloud Run job) before deploy, and services require `INTERNAL_AUTH_MODE=google` and `JWT_PRIVATE_JWK` from Secret Manager.
