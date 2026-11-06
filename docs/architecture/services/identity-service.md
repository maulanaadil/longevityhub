# identity-service

|                     |                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Identity, access & organisation (Hubs, role assignment)                                                                                                         |
| **Location**        | `services/identity-service`                                                                                                                                     |
| **Database**        | `identity_db`                                                                                                                                                   |
| **Owned status**    | account status `status_akun`: `DIUNDANG`, `AKTIF`, `TERKUNCI`, `NONAKTIF`                                                                                       |
| **SRS**             | X-R01 (individual login, identity recovery, role/hub/assignment access) · NF-04 (staff MFA, strong password hashing, rate limit, revocable sessions) · A2 roles |
| **Status**          | **Built** (Phase 1). Modules `auth`, `hubs`, `users` in `src/modules/`                                                                                          |

## Purpose

Authenticates every user, issues JWTs, and is the source of truth for **who can act, with which role, in which Hub**. Hub master data lives here because every authorization decision is hub-scoped.

## Owned tables

Auth infra tables (`sessions` for refresh tokens, `signing_keys` for the dev signing key) and the `service-kit`/`events` tables (`outbox`, `processed_events`, `idempotency_keys`) keep English names ([cross-cutting §7](../cross-cutting.md#7-language--naming-convention)). The account itself is the domain table `pengguna`.

| Table (DB)         | Code name        | Key columns                                                                                                                                                                                                                                  | Constraints / notes                                                                                     |
| ------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pengguna`         | `users`          | `telepon`, `email`, `hash_kata_sandi`, `status_akun`, `versi_token`, `profil_member_id`, `mfa_aktif`, `rahasia_totp_enc`, `gagal_masuk`, `terkunci_sampai`                                                                                   | `unique(email)` where not null, `unique(telepon)` where not null. A member may have no email (SRS M2.2) |
| `hub`              | `hub`            | `kode` (e.g. `JKT01`), `nama`, `alamat`, `kota`, `zona_waktu` (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`), `status` (`AKTIF`, `NONAKTIF`)                                                                                             | `unique(kode)`                                                                                          |
| `penugasan_peran`  | `roleAssignment` | `user_id`, `peran` (`SUPER_ADMIN_IT`, `HUB_LEAD`, `ADMIN_CRM`, `DOKTER`, `HEALTH_COACH`, `FINANCE`, `MEMBER`), `hub_id` (null for `SUPER_ADMIN_IT`/`MEMBER`), `berlaku_mulai`, `berlaku_sampai`, `ditugaskan_oleh`, `dicabut_pada`, `alasan` | `unique(user_id, peran, hub_id)` where not revoked. Effective dates (SRS M2.2 "Penugasan")              |
| `undangan`         | `invitation`     | `email`/`telepon`, `peran`, `hub_id`, `token_hash`, `kedaluwarsa_pada`, `diterima_pada`, `dibuat_oleh`                                                                                                                                       | **staff only**, single use, 72 h expiry                                                                 |
| `reset_kata_sandi` | `passwordResets` | `user_id`, `token_hash`, `kedaluwarsa_pada`, `dipakai_pada`                                                                                                                                                                                  | `unique(token_hash)`, single use; issued by staff for assisted recovery                                 |
| `log_audit`        | `auditLog`       | see [cross-cutting §4](../cross-cutting.md#4-audit)                                                                                                                                                                                          | append-only                                                                                             |

## Account status

```mermaid
stateDiagram-v2
  [*] --> DIUNDANG: staff invitation created
  [*] --> AKTIF: member public sign-up
  DIUNDANG --> AKTIF: invitation accepted, password + TOTP set
  AKTIF --> TERKUNCI: 5 failed logins
  TERKUNCI --> AKTIF: 15 min timeout / admin unlock
  AKTIF --> NONAKTIF: deactivated (reason)
  NONAKTIF --> AKTIF: reactivated
```

## How accounts are created (Phase 1)

- **Member: public sign-up in the app.** A Non-Member signs up with **phone (required) + password**, email optional (SRS M2.2), and gets the `MEMBER` role. The app then sends the onboarding data to member-service `POST /v1/me/registration`, which creates the Calon Member profile (`MENUNGGU_VERIFIKASI`). member-service does not call `link-profile`, so `profil_member_id` and the `memberId` claim stay empty; member-service finds the profile by `userId`.
- **Staff: invitation only.** SUPER_ADMIN_IT (any role) or HUB_LEAD (ADMIN_CRM/HEALTH_COACH of their own hub) creates an invitation. The invitee sets a password and **must enroll TOTP** before any staff API works. Staff can never sign up publicly.
- **No OTP in Phase 1** (SMS/WhatsApp/email delivery is outside the budget). The phone number is **not proven** at sign-up; the Admin hub confirms it during verification. Abuse controls: strict per-IP and per-phone sign-up rate limits and one account per phone. A rejected registration keeps the account active so the member can read the reason.
- **Identity recovery** (X-R01): there are no automated OTP channels in Phase 1, so password reset is **staff-assisted**. SUPER_ADMIN_IT issues a one-time reset link after confirming the person's identity, and the reset is audited. Letting ADMIN_CRM do it for members of their hub is planned.

## API

| Method       | Path                                                                                             | Roles                                                                                       | Notes                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| POST         | `/v1/auth/sign-up` · `sign-in` · `sign-out` · `refresh` · `accept-invitation` · `reset-password` | public                                                                                      | member sign-up (phone + password, email optional), sign-in (phone or email + password), accept staff invitation, reset with token |
| POST         | `/v1/auth/mfa/enroll` · `/v1/auth/mfa/verify`                                                    | staff (MFA pending allowed)                                                                 | TOTP enrollment and verification                                                                                                  |
| GET          | `/.well-known/jwks.json`                                                                         | internal                                                                                    |                                                                                                                                   |
| GET          | `/v1/users/me`                                                                                   | any                                                                                         | user, roles, hubs, `memberId`                                                                                                     |
| GET          | `/v1/users?hubId=&role=`                                                                         | SUPER_ADMIN_IT, HUB_LEAD                                                                    | staff in scope                                                                                                                    |
| POST         | `/v1/users/invitations`                                                                          | SUPER_ADMIN_IT, HUB_LEAD                                                                    | staff invitation (HUB_LEAD: ADMIN_CRM/HEALTH_COACH in own hub only)                                                               |
| POST         | `/v1/users/:id/roles` · DELETE `/v1/users/:id/roles/:assignmentId`                               | POST: SUPER_ADMIN_IT, HUB_LEAD (ADMIN_CRM/HEALTH_COACH in own hub) · DELETE: SUPER_ADMIN_IT | bumps `versi_token`                                                                                                               |
| POST         | `/v1/users/:id/deactivate` · `/reactivate` · `/unlock`                                           | SUPER_ADMIN_IT                                                                              | reason required                                                                                                                   |
| POST         | `/v1/users/:id/password-reset-link`                                                              | SUPER_ADMIN_IT                                                                              | staff-assisted recovery                                                                                                           |
| POST         | `/v1/sessions/:userId/revoke-all`                                                                | SUPER_ADMIN_IT                                                                              | NF-04 revocable sessions                                                                                                          |
| GET          | `/v1/hubs`                                                                                       | any (staff: own hubs)                                                                       |                                                                                                                                   |
| POST · PATCH | `/v1/hubs`, `/v1/hubs/:id`                                                                       | SUPER_ADMIN_IT                                                                              | includes `zona_waktu`                                                                                                             |
| GET          | `/internal/hubs`                                                                                 | internal                                                                                    | member-service syncs `hub_ref` at startup and on an unknown hub                                                                   |
| GET          | `/internal/staff?role=&hubId=`                                                                   | internal                                                                                    | member-service lists coaches, doctors and Hub Admins to notify                                                                    |
| GET          | `/internal/users/:id`                                                                            | internal                                                                                    | member-service copies phone and email into the profile                                                                            |
| POST         | `/internal/users/:id/link-profile` · `deactivate` · `password-reset-link`                        | internal                                                                                    | not called by member-service yet                                                                                                  |

## Events

**Publishes:** `user.registered.v1` (member sign-up), `user.invited.v1` / `user.activated.v1` (staff), `user.deactivated.v1`, `hub.created.v1`, `hub.updated.v1`, `role.assigned.v1`, `role.revoked.v1`, `audit.recorded.v1`
**Consumes:** nothing. `POST /internal/events` is mounted with no handlers. Linking `profil_member_id` from member events is **planned** for when member-service gets an outbox.

## Business rules

- JWT claims: `sub`, `roles`, `hubIds`, `memberId` (= `profil_member_id`), `mfa`, `tv` (token version). Access token 15 min, refresh token 30 days, rotating.
- Any role/hub change or deactivation bumps `versi_token`. Refresh tokens issued before the bump are rejected, and sessions can be revoked.
- `SUPER_ADMIN_IT` gets **no clinical read permission** from its role (SRS A2): the member-service screening routes accept `DOKTER` only.
- Passwords are hashed with scrypt (N=2^15, r=8, p=1, 16-byte salt). 10 to 128 characters (`Password` in `@repo/contracts`). Sign-up and sign-in are rate-limited at the gateway, and 5 failed logins lock the account.
- All auth events (sign-up, sign-in success/failure, MFA enroll, invitation, reset, role change) are audited.

## Phase 1 exit gate

A Non-Member can sign up and immediately has a Calon Member profile. A test account for every staff role can sign in. The JWT carries the correct roles and hubs. A staff account without MFA is blocked from staff APIs. A member can read only their own data.

## Open questions

- Pilot hubs (codes, cities, timezones) and the staff list per role (seed data, SRS D01).
- Is phone + password without OTP acceptable for Phase 1, with the Admin confirming the phone during review? WhatsApp OTP is the recommended P1 upgrade.
