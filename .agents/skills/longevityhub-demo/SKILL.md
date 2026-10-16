---
name: longevityhub-demo
description: Prepare, start, verify, and present the LongevityHub local demo across mobile, dashboard, gateway, identity, and member services without resetting demo data.
---

# LongevityHub Demo

Use the repository's local Bun processes and Docker only for Postgres and fake
GCS. Preserve the existing database unless the user explicitly requests a reset.

## Start and verify

1. Confirm `.env` files exist using their `.env.example` files as templates.
2. Run `docker compose up -d postgres gcs`.
3. Apply migrations and seed only when required; both should be safe to rerun.
4. Run `bun run dev` for services, gateway, and dashboard.
5. Run `bun run --cwd apps/mobile start` for an installed development build, or
   `bun run --cwd apps/mobile ios` when the native development build is missing.
6. Verify gateway, identity, and member `/healthz` endpoints and dashboard login.

Expected local endpoints:

- dashboard: `http://localhost:3000`
- gateway: `http://localhost:8080`
- identity: `http://localhost:8081`
- member: `http://localhost:8082`
- Metro: `http://localhost:8090`

## Demo sequence

Present the smallest complete story:

```text
register → admin verification → health information → doctor screening
→ consent → personal data → package → payment proof → activation
→ coach → schedule → onboarding
```

Prepare unique phone numbers, a valid proof image, and staff TOTP codes. Keep a
screenshot fallback for each major checkpoint. Never expose `.env` secrets in
the presentation or logs.

## Handoff

Report active endpoints, health-check results, presentation accounts, known
limitations, and the exact command needed to resume any stopped process.
