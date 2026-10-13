# Phase 2 — Skrining, Paket, Aktivasi (small steps)

Source: _SOP-MLCH-ADM-001 Registrasi Member Baru_ (steps 4–12), _SOP-MLCH-PROG-001 Skrining Kesehatan_, _SOP-MLCH-ADM-002 Hak dan Kewajiban Member_ and the _Paspor Sehat Member_ print layout. Phase 1 ended at verification + Member ID + the first screening opened.

Each step below is one small, shippable change: backend + app/dashboard + tests, then a manual demo.

## Decisions (13 Oct 2026)

| Topic                   | Decision                                                                                                                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screening result        | Doctor records **HIJAU / KUNING / MERAH + arahan** (SOP Skrining, Lampiran 1). Eligibility is derived: Hijau → Layak, Kuning → Layak bersyarat, Merah + tunda/tindak lanjut → Ditunda, Merah + rujuk → Dirujuk.       |
| Choosing a package      | The member picks package + period (monthly / yearly) in the app once eligible; before that the member can only browse packages.                                                                                       |
| Payment proof           | Member uploads a photo/PDF of the transfer; the admin verifies it in the dashboard. Paid status is never set without proof.                                                                                           |
| Admin work              | Every PIC-admin task moves to a **Next.js dashboard**; the app keeps member, doctor (screening) and coach (schedule) work. Pricing CRUD is for `SUPER_ADMIN_IT` (admin-dev) only, because packages apply to all hubs. |
| Agreements and consents | One append-only table `persetujuan_member` stores every acceptance (jenis, versi dokumen, butir yang disetujui, waktu). Step 7 (hak & kewajiban) and step 8 (privasi, program, komunitas) both write to it.           |
| Where it lives          | Still `member-service` (no new services until a split is needed).                                                                                                                                                     |

## Steps

| #    | SOP step                           | Change                                                                                                                                                                        | Where               |
| ---- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| A ✅ | 4–5 Skrining awal, kelayakan       | Member fills the initial health form (keluhan/tujuan, riwayat, obat/suplemen/alergi, keterbatasan aktivitas, tanda bahaya). Doctor fills the result form with H/K/M + arahan. | app, member-service |
| B ✅ | 2 Verifikasi identitas → dashboard | Next.js dashboard with staff sign-in (TOTP); verification queue moves there; Verifikasi tab removed from the app.                                                             | dashboard           |
| C    | 6 Pilih layanan (catalogue)        | Tables `paket` + `harga_paket` (BULANAN / TAHUNAN, harga, diskon). Dashboard CRUD for `SUPER_ADMIN_IT`; member browses packages in the app.                                   | dashboard, app      |
| D    | 7–8 Ketentuan & persetujuan        | Hak & kewajiban acknowledgement form (9 butir) and consents in the app → `persetujuan_member`.                                                                                | app                 |
| E    | 9 Verifikasi pembayaran            | Member picks package + period → `tagihan` (invoice); uploads proof; admin verifies or rejects in the dashboard.                                                               | app, dashboard      |
| F    | 10 Aktifkan profil + Paspor        | Admin activates (start/end date) and issues the **Paspor Sehat** (nomor paspor, periode, health coach, status keselamatan) with a printable view.                             | dashboard           |
| G    | 11 Jadwalkan baseline              | `jadwal` per member (baseline, week 6, week 12, onboarding) by coach/admin, SLA ≤ 3 hari kerja.                                                                               | app, dashboard      |
| H    | 12 Onboarding                      | Member onboarding screens after activation (coach, bantuan, tata tertib, tracking, jadwal, pengaduan) with completion recorded.                                               | app                 |

## Status

- **A — done (13 Oct 2026).** `PUT /v1/me/screening/health-info` (member) and the Form Hasil Skrining on `POST /v1/screenings/{id}/decision`; `409 HEALTH_INFO_REQUIRED` until the member has sent the health info.
- **B — done (13 Oct 2026).** `apps/dashboard` (Next.js 16, port 3000): sign-in with email + password + TOTP (tokens in httpOnly cookies, refreshed by `src/proxy.ts`), verification queue and detail at `/verifications` (Verifikasi / Tolak). Only `ADMIN_CRM`, `HUB_LEAD`, `SUPER_ADMIN_IT` may enter. Admin CRM no longer receives clinical notes (health info, examination, assessment, directive notes); it sees screening status, eligibility and whether the health info was sent.
- **C — done (13 Oct 2026).** Tables `paket` + `harga_paket` (BULANAN / TAHUNAN, harga rupiah, diskon persen). `GET /v1/packages` for every signed-in user; create / edit / delete for `SUPER_ADMIN_IT` only, in the dashboard (**Paket & harga**, `/packages`). Members browse packages in the app (**Paket** tab) and compare monthly vs yearly; choosing and paying comes in step E. `bun run seed` adds three DRAF packages (Membership, Program 12 Minggu, Assessment & Reassessment) with placeholder prices, since the SOP leaves prices `[ditetapkan Manajemen]`; codes that already exist are skipped.

Dashboard URLs, like API paths, are English (`/verifications`, `/packages`, `/packages/new`); only on-screen text is Indonesian.
