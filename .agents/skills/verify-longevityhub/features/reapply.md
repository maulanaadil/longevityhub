# Rejection and re-apply

An Admin CRM can reject a registration and give a reason. The member sees the
reason and can re-apply at any time, optionally attaching a surat dokter or
other health document. The re-application goes back to the verification
queue, ordered by when it was re-submitted, and is marked as a re-application.

## Sub-features

- `reapply-reject`: the admin rejects with a reason of at least 5 characters, and the status becomes `DITOLAK`.
- `reapply-health-doc`: while `DITOLAK`, the member can upload a `DOKUMEN_KESEHATAN`.
- `reapply-submit`: the re-application moves the status back to `MENUNGGU_VERIFIKASI` and sets `reappliedAt`.
- `reapply-admin-view`: the admin detail shows `reappliedAt` and the health document with a `downloadUrl`.

## How to get to it (user POV)

- Mobile app, member: home "Pendaftaran ditolak" card → "Ajukan ulang" → optional surat dokter upload → submit.
- Mobile app or dashboard, Admin CRM: registration detail → "Tolak", then later a "Pengajuan ulang" badge and card.

## Driving it with lh.ts

Preconditions:

- `$LH doctor` prints `READY`, `ktp.jpg` exists, and `admincrm.jkt01@longevityhub.local` is signed in.

- **Register.** Run `$LH member JKT01` and `$LH call <who> POST /v1/me/registration '{"fullName":"Uji Ajukan Ulang","birthDate":"1978-03-02","sex":"LAKI_LAKI","hubId":"<hubId>"}'`. Note the `profileId`.
- **Reject.** Run `$LH call admincrm.jkt01@longevityhub.local POST /v1/registrations/<profileId>/reject '{"reason":"Foto KTP tidak terbaca"}'`. Expect `200` and `status: DITOLAK`.
- **Attach a surat dokter.** Run `$LH upload <who> /v1/me/registration/documents/upload-url $LH_RUN_DIR/fixtures/ktp.jpg '{"type":"DOKUMEN_KESEHATAN"}'`. The confirm returns `200`, and the status is still `DITOLAK`.
- **Re-apply.** Run `$LH call <who> POST /v1/me/registration/reapply`. Expect `200`, `status: MENUNGGU_VERIFIKASI` and a `reappliedAt` timestamp.
- **Proof (second read).** Run `$LH call admincrm.jkt01@longevityhub.local GET /v1/registrations/<profileId>`. It shows `reappliedAt` and a `DOKUMEN_KESEHATAN` document with a `downloadUrl`.

## Gotchas

- There is no time limit on re-applying, so don't wait for or assert a cooldown.
- The health document is optional: re-applying without one must also succeed.
- A rejection reason shorter than 5 characters returns `400`.
