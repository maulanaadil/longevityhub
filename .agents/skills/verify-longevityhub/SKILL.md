---
name: verify-longevityhub
description: Prove LongevityHub behaviour the way members and staff use it, by driving the local stack through the public gateway (:8080) with a scripted helper and, for the dashboard, Playwright screenshots. Use when a change in identity-service, member-service, the gateway or the dashboard needs evidence that it works in the running app, not just in tests.
---

# Verify LongevityHub

The helper `scripts/lh.ts` talks to the gateway the way the mobile app and
dashboard do: real sign-up, password + TOTP sign-in, signed uploads to fake
GCS. Run every command from the repository root with a run directory set:

```sh
export LH_RUN_DIR=.verify/$(date +%Y%m%d-%H%M%S)-<feature>
LH=.agents/skills/verify-longevityhub/scripts/lh.ts
```

Read [`features/README.md`](features/README.md) before driving, then follow
the matching feature file.

## Launch

```sh
$LH launch
```

- If something already listens on :8080 it attaches, writes `attached` to the
  run directory and starts nothing. `cleanup` then stops nothing.
- Otherwise it runs `docker compose up -d --wait postgres gcs`,
  `bun run db:migrate` and `bun run seed` (both idempotent, logs in the run
  directory), then starts `bunx turbo run dev --ui=stream` in its own process
  group, logging to `$LH_RUN_DIR/dev.log` and recording the group in `dev.pid`.
- Ready means gateway, identity and member `/healthz` and dashboard `/login`
  all return 200 (it waits up to 180 s), followed by a `doctor` that prints `READY`.
- Docker must be running first (`open -a OrbStack`). The mobile app is not
  started. Metro and the simulator stay manual (see the `longevityhub-demo` skill).
- Teardown: `$LH cleanup`.

## Doctor

```sh
$LH doctor
```

This is read-only. It prints the checkout, branch and commit; the postgres and
gcs containers; each port's owning pid and working directory; and the signed
upload host from `services/member-service/.env`. It exits 1 unless everything
answers 200 and every port belongs to **this** checkout. A
`← NOT this checkout` marker means another Conductor workspace owns the port:
stop and use that workspace, or stop its stack, rather than driving it.

## Drive

| Command                                              | What it does                                                                                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `$LH member [HUB_CODE]`                              | Signs up a fresh member with a unique `0812…` phone (hub `JKT01` by default). Prints `{"who","phone","nik","hubId"}`; `nik` is unique and meant for the admin verification.                |
| `$LH staff <email>`                                  | Signs in a seeded staff user with `Rahasia-Dev-123` and a TOTP code from `bun run --cwd services/identity-service totp <email>`. `<who>` is the email.                                     |
| `$LH call <who\|anon> <METHOD> <path> [json\|@file]` | Calls the gateway with that user's bearer token and a fresh `Idempotency-Key`. Prints `{status, body}` and exits 1 on ≥400 (set `LH_ALLOW_ERROR=1` when an error is the expected result).  |
| `$LH upload <who> <upload-url path> <file> [json]`   | Requests a signed URL, uploads the bytes to fake GCS, then calls `<id>/confirm`. Use it for registration documents (`'{"type":"KTP"}'`) and payment proofs. Accepts jpg, png, mp4 and mov. |

Seeded staff (hubs `JKT01` and `DPS01`): `superadmin@longevityhub.local`,
and per hub `admincrm.<hub>`, `hublead.<hub>`, `dokter.<hub>` and
`healthcoach.<hub>`, all at `@longevityhub.local`.

Dashboard (secondary surface): Playwright 1.64 matches the cached Chromium,
so no install is needed:

```sh
(cd /tmp && bunx playwright@1.64 screenshot --full-page http://localhost:3000/<route> "$PWD/$LH_RUN_DIR/<name>.png")
```

For an authenticated page, sign the staff user in with `$LH staff <email>`,
then run `$LH shot <who> <route> <name> [W,H]`. It fails instead of capturing
when the route does not answer 200 for that user, and writes
`$LH_RUN_DIR/<name>.png`. It captures how a page renders only, so prove staff
actions through the API that the dashboard calls.

## Evidence

Everything lives in `$LH_RUN_DIR` (git-ignored under `.verify/`):

- `http.log` records every request, with its body and the response (first
  4 000 chars), plus storage uploads.
- `tokens/<who>.json` holds the session of each actor used.
- `dev.log`, `db-migrate.log` and `seed.log` hold the stack output, when this
  run launched it.
- Fixtures and screenshots go next to these files.

Proof standards:

- Drive the public gateway paths a user's client calls. Never write to the
  database or call `/internal/*` to set up state.
- For a mutation, record the call and then a **second read** from another actor
  or endpoint. Example: the admin verifies, then the member's
  `GET /v1/me/registration` shows `TERVERIFIKASI` and the Member ID.
- Check side effects the user can see, such as masked NIK, status labels,
  issued numbers, and stored documents that come back with `downloadUrl`.
- When a recipe cannot be completed, report the failing call from `http.log`
  and the unmet precondition. Never switch to a weaker path and call it
  verified.

## Cleanup

```sh
$LH cleanup
```

This stops only the process group recorded in `dev.pid`, then removes that
file. It never kills processes by name and never stops docker, because other
workspaces share the containers. The run directory and its evidence stay.
Members created during the run stay in the dev database, because recipes are
additive and the database is never reset.

## Helpers

- `scripts/lh.ts`: an executable Bun script with no dependencies. Run
  `$LH` with no arguments to see its usage.
- The agreement payload comes from the contracts package and must not be
  copied by hand:

  ```sh
  (cd services/member-service && bun -e 'import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts"; console.log(JSON.stringify({ decisions: AgreementType.options.map((type) => ({ type, version: AGREEMENT_DOCUMENTS[type].version, accepted: true, items: AGREEMENT_DOCUMENTS[type].items.map((i) => i.code) })) }))') > "$LH_RUN_DIR/agreements.json"
  ```
