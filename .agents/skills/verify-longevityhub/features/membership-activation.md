# Membership activation

An eligible member fills in the Paspor Sehat data (address, communication
preference, emergency contact) and accepts every agreement. They then choose a
package and billing period, which creates an invoice, and upload a transfer
proof. The hub checks the payment, and the membership becomes active with a
Paspor Sehat number. An unpaid invoice never activates anything.

## Sub-features

- `act-passport-data`: the member saves the address, communication preference and emergency contact.
- `act-agreements`: the member accepts every agreement type at its current version.
- `act-invoice`: the member creates an invoice for an active package and period, with the price snapshotted.
- `act-proof`: the member uploads a payment proof, and the invoice waits for verification.
- `act-verify`: the Hub Lead or Admin CRM marks it paid (`LUNAS`), which activates the membership (`AKTIF`) and issues the `PS-<HUB>-<YYMM>-<seq>` Paspor number.

## How to get to it (user POV)

- Mobile app, member: home → "Data paspor" → "Persetujuan" (agreements step by step) → "Pilih paket" → invoice → "Unggah bukti transfer".
- Mobile app, staff, or dashboard `/invoices`: invoice detail → "Tandai lunas" or "Tolak bukti".

## Driving it with lh.ts

Preconditions:

- `$LH doctor` prints `READY`, and a member has finished [screening](./screening.md) as `LAYAK`. Use the same `<who>`.
- `$LH_RUN_DIR/agreements.json` was generated with the helper in `../SKILL.md`.

- **Passport data.** Run `$LH call <who> PUT /v1/me/passport-data '{"address":"Jl. Kemang Raya No. 1, Jakarta Selatan","communicationPreference":"WHATSAPP","emergencyContactName":"Budi Santoso","emergencyContactRelationship":"Suami","emergencyContactPhone":"0813 1111 2222"}'`. Expect `200`.
- **Agreements.** Run `$LH call <who> POST /v1/me/agreements @$LH_RUN_DIR/agreements.json`. Expect `201`.
- **Pick a package.** Run `$LH call <who> GET /v1/packages` and copy the `packageId` of `MEMBERSHIP`.
- **Invoice.** Run `$LH call <who> POST /v1/me/invoices '{"packageId":"<packageId>","period":"BULANAN"}'`. Expect `201` and copy the `invoiceId`.
- **Proof.** Run `$LH upload <who> /v1/me/invoices/<invoiceId>/proofs/upload-url $LH_RUN_DIR/fixtures/ktp.jpg`. The confirm returns `200` and the invoice status is `MENUNGGU_VERIFIKASI`.
- **Mark paid.** Run `$LH staff hublead.jkt01@longevityhub.local` and `$LH call hublead.jkt01@longevityhub.local POST /v1/invoices/<invoiceId>/verify`. Expect `200` and `status: LUNAS`.
- **Proof (second read).** Run `$LH call <who> GET /v1/me/registration`. It shows `invoice.status: LUNAS`, `membership.status: AKTIF`, and `passport.passportNumber` matching `PS-JKT01-\d{4}-\d{5}`.

## Gotchas

- Seeded packages are drafts (`… (DRAF)` names). Their prices are placeholders, so don't assert on amounts across runs.
- Creating an invoice before the screening or agreements are complete fails, which is the intended rule. Report the failure and do not skip ahead.
- Calling verify before a proof is confirmed returns an error. Upload the proof first.
- The Paspor is issued here but becomes active only after the Phase 3 baseline and targets. That flow is not mapped yet (Phase 3 step A is pending merge).
