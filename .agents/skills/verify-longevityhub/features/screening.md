# Initial screening

Once verified, a member fills in a health form: complaints and goals, history,
medications and allergies, limits, and red flags. The hub doctor examines the
member and saves a decision with a health status (`HIJAU`, `KUNING` or
`MERAH`) and a directive. From those the member's eligibility is derived.
Only a doctor can save a decision.

## Sub-features

- `screen-health-info`: the member submits the health form.
- `screen-queue`: the doctor sees the member in `GET /v1/screenings`.
- `screen-decision`: the doctor saves the examination, assessment, status and directive, and the screening becomes `SELESAI` with an eligibility.

## How to get to it (user POV)

- Mobile app, member: home → "Informasi kesehatan" form.
- Mobile app, staff (Dokter): Skrining queue → member → decision form.

## Driving it with lh.ts

Preconditions:

- `$LH doctor` prints `READY`, and a member has been verified through [registration-verification](./registration-verification.md). Use the same `<who>` and `profileId`.

- **Health form.** Run `$LH call <who> PUT /v1/me/screening/health-info '{"complaintsGoals":"Ingin bugar","medicalHistory":"-","medicationsAllergies":"-","activityLimitations":"-","redFlags":[]}'`. Expect `200`.
- **Doctor queue.** Run `$LH staff dokter.jkt01@longevityhub.local` and `$LH call dokter.jkt01@longevityhub.local GET /v1/screenings`. Find the item with your `profileId` and copy its `screeningId`.
- **Decide.** Run `$LH call dokter.jkt01@longevityhub.local POST /v1/screenings/<screeningId>/decision '{"examination":"TD 120/80 mmHg","clinicalAssessment":"Tidak ada hambatan","healthStatus":"HIJAU","directive":"LANJUT_ASESMEN"}'`. Expect `200`, `status: SELESAI`, `healthStatus: HIJAU` and `eligibility: LAYAK`.
- **Proof (second read).** Run `$LH call <who> GET /v1/me/registration`. `screening` shows `SELESAI`, `HIJAU` and `LAYAK`.

## Gotchas

- The screening flow is still awaiting product clarification. If a recipe step no longer matches the app, report it and update this file through `maintain-verification-skill`.
- The queue holds every member of the hub left over from earlier runs. Match on `profileId`, never take `items[0]`.
- Any status other than `HIJAU` needs `directiveNotes`, for example `"directive":"LANJUT_DENGAN_MONITORING","directiveNotes":"Pantau mingguan"`.
- An Admin CRM or Health Coach token must not be able to decide. Expect `403`.
