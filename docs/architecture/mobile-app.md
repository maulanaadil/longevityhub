# Mobile App (Expo React Native)

**One app for all roles.** Members and staff (Doctor, Coach, Finance, Hub Admin, Super Admin) install the same app. After login, the navigation is built from the JWT `roles` claim. Someone with several roles gets a **role switcher**.

## 1. Stack

| Concern        | Choice                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Framework      | Expo (latest SDK), TypeScript, React Native New Architecture                                                             |
| Navigation     | Expo Router (file-based, typed routes), deep links `longevityhub://`                                                     |
| Server state   | TanStack Query (+ persisted cache for offline reads)                                                                     |
| Local state    | Zustand (session, active role, UI)                                                                                       |
| Forms          | react-hook-form + Zod resolvers from `@repo/contracts`                                                                   |
| API client     | typed `fetch` wrapper around `@repo/contracts` schemas: injects auth, `Idempotency-Key`, `X-App-Version`, refresh-on-401 |
| Secure storage | `expo-secure-store` (tokens); MMKV for drafts and the query cache                                                        |
| Files          | `expo-image-picker`, `expo-document-picker` → signed PUT upload                                                          |
| Push           | `expo-notifications` → token registered with notification-service                                                        |
| Builds         | EAS Build profiles `development`, `preview` (internal testers), `production`; EAS Update for JS-only fixes during UAT    |
| UI kit         | decide in W1 with design (component library + design tokens)                                                             |

## 2. Route structure

### Phase 1 (built)

`apps/mobile` is an Expo development build (Metro on `:8090`). It is tested manually; see `apps/mobile/README.md`.

```
apps/mobile/src/app/
  _layout.tsx                         providers; Stack.Protected guards: signed out / MFA pending / member / staff
  (auth)/index.tsx                    welcome
  (auth)/onboarding.tsx               member sign-up onboarding (one question per screen)
  (auth)/sign-in.tsx                  sign-in (phone or email + password)
  mfa.tsx                             staff TOTP setup / verify
  (member)/(home)/home.tsx            Beranda: Member ID card, one focus card for the current step + journey checklist
  (member)/(home)/registration-documents.tsx   foto KTP + video perkenalan (kamera atau galeri) before verification
  (member)/(home)/reapply.tsx                  ajukan ulang after DITOLAK, with an optional surat dokter
  (member)/(home)/baseline.tsx                 kondisi awal: the 8 baseline domains, read-only
  (member)/(home)/agreements.tsx      ketentuan & persetujuan: one document per page, statements ticked in order
  (member)/account/                   Profil: data pribadi, Paspor Sehat & kontak darurat (edit), keanggotaan, keluar
  (staff)/(verify)/verifications.tsx  Verifikasi queue (Admin Hub: ADMIN_CRM, HUB_LEAD)
  (staff)/(verify)/registration/[profileId].tsx   detail → verify
  (staff)/(verify)/reject/[profileId].tsx         reject sheet (reason)
  (staff)/(screening)/screenings.tsx  Skrining queue (DOKTER), overdue flag
  (staff)/(screening)/screening/[screeningId].tsx detail → decision (DOKTER only)
  (staff)/(schedules)/baseline/[profileId].tsx        Health Coach: baseline per domain, Validasi (own members)
  (staff)/(schedules)/baseline-domain/[profileId]/[domain].tsx   baseline form sheet (status, temuan, tanggal, sumber/alasan)
  (staff)/tasks/                      placeholder for other staff roles
  (staff)/account/                    Profil
```

**Onboarding** (Ro-style, one question per screen): nama lengkap → tanggal lahir → jenis kelamin → hub → nomor HP (+ email opsional) → kata sandi. The last step calls `POST /v1/auth/sign-up`, then `POST /v1/me/registration`. If a signed-in member has no registration yet (`404 REGISTRATION_NOT_FOUND`), Beranda shows the first four steps again (`complete-profile` mode).

**Journey on Beranda**: foto KTP & video perkenalan → verifikasi Admin Hub (checks the KTP) → skrining awal di Hub (the member fills the health info, then picks or moves the `SKRINING` visit (Admin Hub can also book it); the doctor takes the anamnesis at the Hub) → ketentuan & persetujuan → data diri → paket & pembayaran.

### Tabs per role

| Role                   | Tabs                                                     |
| ---------------------- | -------------------------------------------------------- |
| MEMBER (Phase 1)       | Beranda · Paket · Profil                                 |
| ADMIN_CRM (Phase 1)    | Verifikasi · Profil (same as HUB_LEAD and the dashboard) |
| DOKTER (Phase 1)       | Skrining · Profil                                        |
| HUB_LEAD (Phase 1)     | Verifikasi · Profil                                      |
| other staff (Phase 1)  | Tugas (placeholder) · Profil                             |
| MEMBER (active, later) | Home · Paspor · Program · Komunitas · Profil             |
| ADMIN_CRM (later)      | Action Center · Members · Leads · Komunitas · More       |
| DOKTER (later)         | Action Center · Screening · Members · More               |
| HEALTH_COACH (later)   | Action Center · Reviews · Members · Komunitas · More     |
| FINANCE (later)        | Action Center · Payments · Invoices · More               |
| SUPER_ADMIN_IT (later) | Action Center · Members · Admin · More                   |

### Later phases (planned)

Member: Paspor (summary, daily entries), Program Saya, Komunitas, billing, profile data deferred from Phase 1 (emergency contacts, identity document, consents). Staff: Action Center, Member 360°, leads, full clinical screening (exam, H/K/M, referrals), finance, program, passport, community and admin screens.

Screens are also guarded per route (`<RequireRole roles={["DOKTER"]}>`), but **the backend is the authority**. The UI only hides what the API would reject anyway.

## 3. Data & reliability rules

- **Idempotency**: every mutation generates an `Idempotency-Key` **when the user acts**. The key is persisted with the pending mutation, so retries after a network drop reuse it (PO W7: "koneksi terputus").
- **Daily entry drafts** autosave locally (MMKV) and to `PUT /entries/:date` with debounce. If the app is offline, the draft stays local and syncs when connectivity returns. Submit needs connectivity.
- **Optimistic concurrency**: edit screens send `If-Match`. A `412` response shows "updated by someone else, reload".
- **Errors**: `problem+json` `code` → localized message map. Unknown codes fall back to a generic message plus the `traceId` for support.
- **Session**: access token in memory, refresh token in secure store. The token refreshes on 401 once, then the app logs out. Staff sessions need MFA at login, with a re-login prompt after 12 h of inactivity.
- **Privacy**: blur the app in the app switcher on staff screens and clinical views. Clinical/identity content is never cached to disk. Signed URLs are never persisted.
- **Accessibility**: dynamic type, minimum 44 pt touch targets, screen reader labels (PO W7 "aksesibilitas").
- **Localization**: Bahasa Indonesia first (`id`), English ready (`en`).

## 4. Delivery

- W1: Expo setup, auth shell, role-based navigation skeleton.
- W2–W6: feature screens follow the backend modules week by week (see [README §7](./README.md#7-roadmap--service-mapping)).
- W7: sync all endpoints, error handling, sessions, retries, accessibility, internal test builds for Android and iOS.
- W8: distribute to internal testers (TestFlight / Play internal testing). This needs Apple Developer and Google Play accounts, which are **not in the PO budget**.
