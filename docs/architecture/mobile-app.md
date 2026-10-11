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

```
apps/mobile/app/
  _layout.tsx                 providers, auth gate, role resolver
  (auth)/                     sign-up (member), sign-in, forgot-password, mfa-setup, mfa-verify (staff)
  (member)/                   tabs, shown when the active role is MEMBER
    home.tsx                  /v1/me/home: status cards + today's actions
    registration/[section].tsx self-service registration (Calon Member): sections, consents, submit, review status/notes
    passport/index.tsx        Paspor summary, baseline, targets
    passport/entry/[date].tsx daily entry (draft autosave, submit)
    program/index.tsx         "Program Saya": this week's tasks
    program/task/[id].tsx     evidence submit
    community/index.tsx       calendar, register/cancel, attendance history
    billing/index.tsx         membership, invoices, upload payment proof
    profile/…                 profile, emergency contacts, consents, notifications, settings
  (staff)/                    tabs built from the active role
    action-center.tsx         /v1/staff/home: queues by role
    members/index.tsx         search (reporting member_360)
    members/[id]/index.tsx    Member 360°
    leads/…                   ADMIN_CRM
    registrations/…           ADMIN_CRM: verification queue, duplicates
    screening/…               DOKTER: queue, exam, decision, referrals
    finance/…                 FINANCE: payment queue, invoices
    program/…                 HEALTH_COACH: enrollments, plan editor, review queue
    passport/…                HEALTH_COACH/ADMIN_CRM: create, baseline, targets, readiness, entry reviews
    community/…               ADMIN_CRM/HEALTH_COACH: events, attendance
    admin/…                   SUPER_ADMIN_IT: hubs, staff, packages
```

### Tabs per role

| Role               | Tabs                                                 |
| ------------------ | ---------------------------------------------------- |
| MEMBER (candidate) | Home · Registration · Profile                        |
| MEMBER (active)    | Home · Paspor · Program · Komunitas · Profil         |
| ADMIN_CRM          | Action Center · Members · Leads · Komunitas · More   |
| DOKTER             | Action Center · Screening · Members · More           |
| HEALTH_COACH       | Action Center · Reviews · Members · Komunitas · More |
| FINANCE            | Action Center · Payments · Invoices · More           |
| SUPER_ADMIN_IT     | Action Center · Members · Admin · More               |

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
