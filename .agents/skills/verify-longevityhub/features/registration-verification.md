# Registration and verification

A prospect signs up with a phone number and fills in a profile for a hub,
then uploads a KTP photo and a motivation video. The hub's Admin CRM checks
the identity against the KTP and records the full NIK and a motivation note.
The member then receives a Member ID and is queued for screening. The member
only ever sees a masked NIK.

## Sub-features

- `reg-signup`: phone + password sign-up becomes a Calon Member account.
- `reg-profile`: profile creation for a hub sets the status to `MENUNGGU_VERIFIKASI`.
- `reg-documents`: KTP and `VIDEO_MOTIVASI` uploads are required before verification.
- `reg-verify`: an Admin CRM verifies with the NIK, an identity match and a motivation note, which issues the `LH-<HUB>-<YYMM>-<seq>` Member ID.
- `reg-nik-mask`: the member sees a masked NIK (`3174********1234`), and the Admin Hub sees the full NIK.

## How to get to it (user POV)

- Mobile app, member: "Daftar" → profile form → "Dokumen" (camera with KTP frame, video recorder) → waiting screen.
- Mobile app, staff (Admin CRM): Registrasi queue → registration detail → "Verifikasi".
- Dashboard: `/registrations` → detail → verification form.

## Driving it with lh.ts

Preconditions:

- `$LH doctor` prints `READY`, and the fixtures `ktp.jpg` and `motivasi.mp4` exist.

- **Sign up.** Run `$LH member JKT01`. The output has `who`, `nik` and `hubId`.
- **Create profile.** Run `$LH call <who> POST /v1/me/registration '{"fullName":"Verifikasi Agen","birthDate":"1980-01-15","sex":"PEREMPUAN","hubId":"<hubId>"}'`. Expect `201`, `status: MENUNGGU_VERIFIKASI`, `memberNumber: null`, and a `+62…` phone.
- **Verify too early.** Run `$LH staff admincrm.jkt01@longevityhub.local`, then `LH_ALLOW_ERROR=1 $LH call admincrm.jkt01@longevityhub.local POST /v1/registrations/<profileId>/verify '{"motivationNote":"Ingin menjaga kebugaran bersama komunitas Hub.","nik":"<nik>","identityMatches":true}'`. The response code is `DOCUMENTS_REQUIRED`.
- **Upload documents.** Run `$LH upload <who> /v1/me/registration/documents/upload-url $LH_RUN_DIR/fixtures/ktp.jpg '{"type":"KTP"}'` and the same with `motivasi.mp4` and `'{"type":"VIDEO_MOTIVASI"}'`. Each confirm returns `200`.
- **Verify.** Repeat the verify call. Expect `200`, `status: TERVERIFIKASI`, a `memberNumber` matching `LH-JKT01-\d{4}-\d{5}`, and `screening.status: MENUNGGU_SKRINING`.
- **Proof (second read).** Run `$LH call <who> GET /v1/me`. `registration.data` shows `TERVERIFIKASI`, the same `memberNumber`, and `nik` masked as the first 4 digits, `********`, then the last 4 digits of `<nik>`.

## Gotchas

- `upload` fails with `storage unreachable at http://<ip>:4443` when `STORAGE_PUBLIC_EMULATOR_HOST` in `services/member-service/.env` holds an old LAN IP. `doctor` flags this. Fix the IP, or use `localhost` when no phone is involved, then cycle the stack. member-service reads `.env` only at start.
- A NIK can belong to only one member (`409 NIK_ALREADY_REGISTERED`). Always use the `nik` printed by `$LH member`.
- The phone is normalised to `+62…`. Assert on the normalised form.
- The admin must belong to the member's hub. `admincrm.dps01` gets `404` for a `JKT01` profile.
- The camera KTP frame and the upload progress UI are mobile-only and cannot be verified here.
