# identity-service

|                     |                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Identity, access & organisation (Hubs, role assignment)                                                                                                         |
| **Location**        | `services/identity-service`                                                                                                                                     |
| **Database**        | `identity_db`                                                                                                                                                   |
| **Owned status**    | account status `status_akun`: `DIUNDANG`, `AKTIF`, `TERKUNCI`, `NONAKTIF`                                                                                       |
| **SRS**             | X-R01 (individual login, identity recovery, role/hub/assignment access) · NF-04 (staff MFA, strong password hashing, rate limit, revocable sessions) · A2 roles |
| **Phase**           | **Phase 1**                                                                                                                                                     |

## Purpose

Authenticates every user, issues JWTs, and is the source of truth for **who can act, with which role, in which Hub**. Hub master data lives here because every authorization decision is hub-scoped.

## Owned tables

Auth infra tables (`sessions` for refresh tokens, `signing_keys` for the dev signing key) keep English names ([cross-cutting §7](../cross-cutting.md#7-language--naming-convention)). The account itself is the domain table `pengguna`.

| Table (DB)        | Code name        | Key columns                                                                                                                                                                                                                                  | Constraints / notes                                                                                     |
| ----------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pengguna`        | `users`          | `telepon`, `email`, `hash_kata_sandi`, `status_akun`, `versi_token`, `profil_member_id`, `mfa_aktif`, `rahasia_totp_enc`, `gagal_masuk`, `terkunci_sampai`                                                                                   | `unique(email)` where not null, `unique(telepon)` where not null. A member may have no email (SRS M2.2) |
| `hub`             | `hub`            | `kode` (e.g. `JKT01`), `nama`, `alamat`, `kota`, `zona_waktu` (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`), `status` (`AKTIF`, `NONAKTIF`)                                                                                             | `unique(kode)`                                                                                          |
| `penugasan_peran` | `roleAssignment` | `user_id`, `peran` (`SUPER_ADMIN_IT`, `HUB_LEAD`, `ADMIN_CRM`, `DOKTER`, `HEALTH_COACH`, `FINANCE`, `MEMBER`), `hub_id` (null for `SUPER_ADMIN_IT`/`MEMBER`), `berlaku_mulai`, `berlaku_sampai`, `ditugaskan_oleh`, `dicabut_pada`, `alasan` | `unique(user_id, peran, hub_id)` where not revoked. Effective dates (SRS M2.2 "Penugasan")              |
| `undangan`        | `invitation`     | `email`/`telepon`, `peran`, `hub_id`, `token_hash`, `kedaluwarsa_pada`, `diterima_pada`, `dibuat_oleh`                                                                                                                                       | **staff only**, single use, 72 h expiry                                                                 |
| `log_audit`       | `auditLog`       | see [cross-cutting §4](../cross-cutting.md#4-audit)                                                                                                                                                                                          | append-only                                                                                             |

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

- **Member: public sign-up in the app.** A Non-Member signs up with **phone (required) + password**, email optional (SRS M2.2), and gets the `MEMBER` role. The app then calls member-service `POST /v1/me/registration`, which creates the Calon Member profile (`BELUM_LENGKAP`) and links it back to the account (`profil_member_id`). identity also emits `user.registered.v1` as a safety net.
- **Staff: invitation only.** SUPER_ADMIN_IT (any role) or HUB_LEAD (ADMIN_CRM/HEALTH_COACH of their own hub) creates an invitation. The invitee sets a password and **must enroll TOTP** before any staff API works. Staff can never sign up publicly.
- **No OTP in Phase 1** (SMS/WhatsApp/email delivery is outside the budget). The phone number is **not proven** at sign-up. The Admin confirms it by call/WA during the registration review (member-service `KONTAK_TERVERIFIKASI`). Abuse controls: strict per-IP and per-phone sign-up rate limits, one account per phone, and rejected registrations deactivate the account.
- **Identity recovery** (X-R01): there are no automated OTP channels in Phase 1, so password reset is **staff-assisted**. ADMIN_CRM issues a one-time reset link after confirming the person's identity, and the reset is audited.

## API

| Method       | Path                                                               | Roles                                          | Notes                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| *            | `/v1/auth/*`                                                       | public                                         | `sign-up` (**member sign-up (phone + password, email optional)**, sign-in (phone or email + password), sign-out, refresh, accept staff invitation, reset with token, TOTP enroll/verify |
| GET          | `/.well-known/jwks.json`                                           | internal                                       |                                                                                                                                                                                         |
| GET          | `/v1/users/me`                                                     | any                                            | user, roles, hubs, `memberId`                                                                                                                                                           |
| GET          | `/v1/users?hubId=&role=`                                           | SUPER_ADMIN_IT, HUB_LEAD                       | staff in scope                                                                                                                                                                          |
| POST         | `/v1/users/invitations`                                            | SUPER_ADMIN_IT, HUB_LEAD                       | staff invitation (HUB_LEAD: ADMIN_CRM/HEALTH_COACH in own hub only)                                                                                                                     |
| POST         | `/v1/users/:id/roles` · DELETE `/v1/users/:id/roles/:assignmentId` | SUPER_ADMIN_IT                                 | bumps `versi_token`                                                                                                                                                                     |
| POST         | `/v1/users/:id/deactivate` · `/reactivate` · `/unlock`             | SUPER_ADMIN_IT                                 | reason required                                                                                                                                                                         |
| POST         | `/v1/users/:id/password-reset-link`                                | ADMIN_CRM (members of own hub), SUPER_ADMIN_IT | staff-assisted recovery                                                                                                                                                                 |
| POST         | `/v1/sessions/:userId/revoke-all`                                  | SUPER_ADMIN_IT                                 | NF-04 revocable sessions                                                                                                                                                                |
| GET          | `/v1/hubs`                                                         | any (staff: own hubs)                          |                                                                                                                                                                                         |
| POST · PATCH | `/v1/hubs`, `/v1/hubs/:id`                                         | SUPER_ADMIN_IT                                 | includes `zona_waktu`                                                                                                                                                                   |
| POST         | `/internal/users/:id/link-profile`                                 | member-service                                 | sets `profil_member_id` (also used when a duplicate is resolved as `GUNAKAN_PROFIL_LAMA`)                                                                                               |
| POST         | `/internal/users/:id/deactivate`                                   | member-service                                 | on `DITOLAK`, with reason                                                                                                                                                               |
| GET          | `/internal/users/:id`                                              | internal                                       |                                                                                                                                                                                         |

## Events

**Publishes:** `user.registered.v1` (member sign-up), `user.invited.v1` / `user.activated.v1` (staff), `user.deactivated.v1`, `hub.created.v1`, `hub.updated.v1`, `role.assigned.v1`, `role.revoked.v1`, `audit.recorded.v1`
**Consumes (from member-service):** `registration.created.v1` / `profile.account_linked.v1` → link `profil_member_id`; `registration.rejected.v1` → deactivate the account (event-driven instead of a synchronous call, so a slow identity-service never blocks a review)

## Business rules

- JWT claims: `sub`, `roles`, `hubIds`, `memberId` (= `profil_member_id`), `mfa`. Access token 15 min, refresh token 30 days, rotating.
- Any role/hub change or deactivation bumps `versi_token`. Refresh tokens issued before the bump are rejected, and sessions can be revoked.
- `SUPER_ADMIN_IT` gets **no clinical read permission** from its role (SRS A2). Clinical services reject it.
- Passwords are hashed with scrypt (N=2^15, r=8, p=1, 16-byte salt). Minimum 10 characters, checked against a breached-password list. Rate limits on sign-in (gateway + Better Auth).
- All auth events (sign-up, sign-in success/failure, MFA enroll, invitation, reset, role change) are audited.

## Phase 1 exit gate

A Non-Member can sign up and immediately has a Calon Member profile. A test account for every staff role can sign in. The JWT carries the correct roles and hubs. A staff account without MFA is blocked from staff APIs. A member can read only their own data.

## Open questions

- Pilot hubs (codes, cities, timezones) and the staff list per role (seed data, SRS D01).
- Is phone + password without OTP acceptable for Phase 1, with the Admin confirming the phone during review? WhatsApp OTP is the recommended P1 upgrade.
