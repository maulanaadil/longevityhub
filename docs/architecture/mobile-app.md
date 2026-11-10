# Mobile App (Expo React Native) and Staff Dashboard

**Two clients, one API.** Members and field staff (Hub Admin, Doctor, Health Coach) use the Expo app; after login its tabs are built from the JWT `roles` claim. Hub Admin desk work also runs in the Next.js staff dashboard (§5). Both call only the gateway, and both keep their HTTP, service and hook layers in the shape [AGENTS.md](../../AGENTS.md#module-layout) defines.

## 1. Stack

| Concern        | Choice                                                                                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework      | Expo SDK 57, TypeScript, React Native New Architecture, development build (`expo-dev-client`)                                                                                                                                                                                                                                                                                        |
| Navigation     | Expo Router (file-based), `NativeTabs` per role group, `Stack.Protected` guards                                                                                                                                                                                                                                                                                                      |
| Server state   | TanStack Query; hooks in `src/hooks/<module>/use-*.ts`                                                                                                                                                                                                                                                                                                                               |
| Local state    | Zustand (`src/lib/session.ts`: tokens, user, roles)                                                                                                                                                                                                                                                                                                                                  |
| API client     | axios in `src/config/http.ts`, the only HTTP seam: bearer token, `Idempotency-Key` on writes, one shared refresh on `401`, problem+json → `ApiError`. Endpoint functions in `src/services/<service>/v1/<module>.ts` typed from `@repo/contracts`                                                                                                                                     |
| Secure storage | `expo-secure-store` for the refresh token and user; access token in memory                                                                                                                                                                                                                                                                                                           |
| Files          | `expo-camera`, `expo-image-picker`, `react-native-compressor` → signed PUT upload → confirm                                                                                                                                                                                                                                                                                          |
| Push           | `expo-notifications` → token registered with `PUT /v1/me/devices` (notification-service, `api.notification.v1.notifications`)                                                                                                                                                                                                                                                        |
| UI kit         | `@repo/ui/native` primitives and `@repo/ui` tokens, app-only pieces in `src/components`, `@expo/ui` native controls                                                                                                                                                                                                                                                                  |
| Motion         | Reanimated 4; shared curve and entrances in `src/lib/motion.ts` (one strong ease-out, step slides, result settle, reduced-motion fallbacks). The logo assembles once per account per device after its first sign-in; the session is committed only once the logo has assembled, so mounting the app cannot stall the animation (`src/lib/intro.ts`, `src/components/logo-intro.tsx`) |
| Tests          | Vitest with `@` mapped to `src`; `config/http.ts` tested through a fake axios adapter                                                                                                                                                                                                                                                                                                |
| Builds         | **Planned:** EAS Build profiles `development`, `preview`, `production` and EAS Update during UAT                                                                                                                                                                                                                                                                                     |

## 2. Route structure

`apps/mobile` is an Expo development build (Metro on `:8090`). It is tested manually; see `apps/mobile/README.md`.

```
apps/mobile/src/app/
  _layout.tsx                         providers; Stack.Protected guards: signed out / MFA pending / member / staff
  (auth)/index.tsx                    welcome
  (auth)/onboarding.tsx               member sign-up onboarding (one question per screen)
  (auth)/sign-in.tsx                  sign-in (phone or email + password)
  mfa.tsx                             staff TOTP setup / verify
  notifications.tsx                   inbox (member and staff)
  (member)/(home)/home.tsx            Beranda: Member ID card, one focus card for the current step + journey checklist
  (member)/(home)/registration-documents.tsx   foto KTP + video perkenalan before verification
  (member)/(home)/reapply.tsx         ajukan ulang after DITOLAK, with an optional surat dokter
  (member)/(home)/health-info.tsx     health info before the first screening
  (member)/(home)/screening-visit.tsx pick or move the SKRINING visit
  (member)/(home)/agreements.tsx      ketentuan & persetujuan: one document per page, statements ticked in order
  (member)/(home)/program.tsx         program from the doctor: approve, or program-reject.tsx with a reason
  (member)/(home)/choose-coach.tsx    pick a Health Coach
  (member)/(home)/invoice.tsx         tagihan and bukti pembayaran upload
  (member)/(home)/passport-data.tsx   Paspor Sehat data
  (member)/(home)/member-onboarding.tsx   onboarding after payment
  (member)/(home)/baseline.tsx        kondisi awal: the 8 baseline domains, read-only
  (member)/(home)/coaching.tsx        book a coaching session
  (member)/(home)/community-sessions.tsx   sesi komunitas the member is enrolled in
  (member)/schedule/                  Jadwal: week calendar of the member's visits, coaching and sesi komunitas, plus the Health Coach's free slots
  (member)/packages/                  Paket list and detail
  (member)/account/                   Profil: data pribadi, Paspor Sehat & kontak darurat, keanggotaan, keluar
  (staff)/(verify)/                   Verifikasi queue, registration detail, reject sheet, member schedules
  (staff)/(payments)/                 Pembayaran queue, invoice detail, reject-proof sheet
  (staff)/(schedules)/                Jadwal, new schedule, baseline per member and domain, sesi komunitas
  (staff)/(screening)/                Skrining queue (DOKTER) and decision
  (staff)/(program)/                  program list, program-builder (DOKTER), implementation schedule (Hub Admin)
  (staff)/tasks/                      placeholder for staff without another tab
  (staff)/account/                    Profil
```

**Onboarding** (one question per screen): nama lengkap → tanggal lahir → jenis kelamin → hub → nomor HP (+ email opsional) → kata sandi. The last step calls `POST /v1/auth/sign-up`, then `POST /v1/me/registration`. If a signed-in member has no registration yet (`404 REGISTRATION_NOT_FOUND`), Beranda shows the first four steps again (`complete-profile` mode).

**Journey on Beranda** follows [golden-path A–E](./golden-path.md): documents → verifikasi Admin Hub → health info and skrining visit → doctor decision → ketentuan & persetujuan → program from the doctor → coach → paket & pembayaran → onboarding, baseline and coaching → program running and sesi komunitas.

### Tabs per role

Hub Admin means `ADMIN_CRM`, `HUB_LEAD` or `SUPER_ADMIN_IT` (`src/lib/session.ts`). A user with several roles sees the union of their tabs.

| Role         | Tabs (built)                                        |
| ------------ | --------------------------------------------------- |
| MEMBER       | Beranda · Jadwal · Paket · Profil                   |
| Hub Admin    | Verifikasi · Pembayaran · Jadwal · Program · Profil |
| DOKTER       | Skrining · Program · Profil                         |
| HEALTH_COACH | Jadwal · Profil                                     |
| other staff  | Tugas (placeholder) · Profil                        |

### Later phases (planned)

Member: Paspor (daily entries), Program tasks and evidence, community sign-up, billing history. Staff: Action Center, Member 360°, leads, full clinical screening (exam, H/K/M versions, referrals), finance and admin screens.

The tabs only hide what the API would reject anyway: **the backend is the authority**.

## 3. Data & reliability rules

Built:

- **Idempotency**: `config/http.ts` adds a fresh `Idempotency-Key` to every non-GET request.
- **Errors**: problem+json `code` → localized message; unknown codes fall back to a generic message.
- **Session**: access token in memory, refresh token in secure store. On `401` the app refreshes once (single-flight, because identity revokes the whole token family when a rotated refresh token is reused), then signs out. Staff need MFA at login.
- **Localization**: Bahasa Indonesia; labels come from `@repo/contracts` and `src/lib`.

Planned:

- Persist the `Idempotency-Key` with a pending mutation so a retry after a network drop reuses it (PO W7: "koneksi terputus").
- Daily entry drafts autosaved locally and to `PUT /entries/:date`, synced when connectivity returns.
- `If-Match` on edit screens with a "updated by someone else, reload" message on `412`.
- Blur staff and clinical screens in the app switcher; never cache clinical or identity content to disk.
- Accessibility pass: dynamic type, 44 pt touch targets, screen reader labels (PO W7 "aksesibilitas").

## 4. Delivery

- W1: Expo setup, auth shell, role-based navigation skeleton.
- W2–W6: feature screens follow the backend modules week by week (see [README §7](./README.md#7-roadmap--service-mapping)).
- W7: sync all endpoints, error handling, sessions, retries, accessibility, internal test builds for Android and iOS.
- W8: distribute to internal testers (TestFlight / Play internal testing). This needs Apple Developer and Google Play accounts, which are **not in the PO budget**.

## 5. Staff dashboard (`apps/dashboard`)

Next.js 16 App Router on port `3000`, server components and server actions only, so the staff token never reaches the browser.

| Concern  | Choice                                                                                                                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP     | `src/config/http.ts` over `fetch`: staff token from the `lh_at` cookie, `Idempotency-Key` on writes, the browser's `x-forwarded-for`, problem+json → `ApiError`, redirect to `/login` on a missing token or `401` |
| Refresh  | `src/proxy.ts` rotates the refresh token before any page renders when the access cookie has expired                                                                                                               |
| Services | `src/services/<service>/v1/<module>.ts`, same module and action names as mobile; called as `api.<service>.v1.<module>.<action>()`                                                                                 |
| Hooks    | `src/hooks/<module>/use-*.ts` wrap React Query for client components; the `queryFn` is a server action                                                                                                            |
| UI       | Tailwind with rem tokens from `@theme` in `src/app/globals.css`, `@repo/ui/web` primitives, labels in `src/lib`                                                                                                   |
| Access   | Sign-in limited to `DASHBOARD_ROLES`: `SUPER_ADMIN_IT`, `HUB_LEAD`, `ADMIN_CRM`, `HEALTH_COACH`. Each server action calls `requireRole` again                                                                     |

| Route                                                  | Who                     | Does                                                  |
| ------------------------------------------------------ | ----------------------- | ----------------------------------------------------- |
| `/login`                                               | staff                   | password + TOTP                                       |
| `/verifications`, `/verifications/[profileId]`         | Hub Admin               | registration queue, verify or reject                  |
| `/payments`, `/payments/[invoiceId]`                   | Hub Admin               | proof queue, verify or reject proof                   |
| `/schedules`, `/schedules/new`                         | Hub Admin, Health Coach | calendar of member schedules                          |
| `/community`, `/community/new`, `/community/[eventId]` | Hub Admin, Health Coach | sesi komunitas with images, edit before start, cancel |
| `/packages`, `/packages/new`, `/packages/[packageId]`  | `SUPER_ADMIN_IT`        | paket & harga                                         |
| `/passports/[passportId]`                              | Hub Admin               | printable Paspor Sehat                                |
