# LongevityHub verification map

This directory holds the maintained recipes for proving LongevityHub's
user-facing behaviour. Read this index, then follow the matching feature file.

## Baseline preconditions

- `$LH doctor` prints `READY` for this checkout, as described in `../SKILL.md`.
- The dev seed has run: hubs `JKT01` and `DPS01`, one staff user per hub role,
  and the active packages `MEMBERSHIP`, `PROG-12M` and `ASSESSMENT`.
- Fixtures are in `$LH_RUN_DIR/fixtures`: a JPEG for the KTP and payment
  proof, and a file named `.mp4` for the motivation video. Fake GCS does not
  check the media bytes. Example:
  `sips -s format jpeg -Z 600 apps/mobile/assets/images/icon.png --out "$LH_RUN_DIR/fixtures/ktp.jpg"` and
  `head -c 200000 /dev/urandom > "$LH_RUN_DIR/fixtures/motivasi.mp4"`.

## Driving conventions

- Every recipe starts with a **new** member from `$LH member`. Never reuse a
  member from an earlier run.
- Copy IDs (`profileId`, `screeningId`, `invoiceId`) from the previous
  response. Don't guess them.
- Staff must belong to the member's hub. Use the `jkt01` accounts for
  `JKT01` members.
- Request bodies and enum values are Bahasa Indonesia (`PEREMPUAN`,
  `LAKI_LAKI`, `HIJAU`, `BULANAN`); copy them as written.

## Proof and skip reporting

- Proof is the actor's call plus a second read showing the new state, both in
  `http.log`.
- Mention the feature ID and the actor (`who`) in the report.
- When a step is unreachable, report the call that failed and the unmet
  precondition. Mobile-only behaviour (camera framing, upload progress UI) is
  out of reach of this harness: report it as not verified, never as passed.

## Feature entry contract

Each feature file starts with an H1 and a paragraph, followed by exactly these
four H2s in this order: `Sub-features`, `How to get to it (user POV)`,
`Driving it with lh.ts` and `Gotchas`.

## Features

- [Registration and verification](./registration-verification.md): sign-up, profile, KTP and motivation video, Admin Hub review, Member ID.
- [Rejection and re-apply](./reapply.md): rejection with a reason, optional surat dokter, re-submission.
- [Initial screening](./screening.md): the health form and the doctor's decision.
- [Membership activation](./membership-activation.md): passport data, agreements, invoice, payment proof, payment check, membership and Paspor number.
