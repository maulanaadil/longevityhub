# Phase 3 — Paspor Sehat digital (small steps)

Source: _CRM ILCH SRS v2.0_ module M1 (M1.2 identitas, baseline dan target; M1.3 form harian; M1.6 status dan koreksi) and the _Paspor Sehat Member_ print layout (baseline pp. 6–10, target p. 11, catatan harian pp. 13–19, evaluasi mingguan p. 20). Phase 2 ended with the membership active, the Paspor Sehat number issued, a Health Coach assigned and the baseline visit scheduled.

Each step below is one small, shippable change: backend + app/dashboard + tests, then a manual demo.

## Decisions (26 Oct 2026)

| Topic               | Decision                                                                                                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passport issuance   | Follows the SRS order (M1.2 _Urutan penerbitan_): the number stays issued at payment (Phase 2 step F), the Paspor starts as `DRAF` and becomes `AKTIF` for the program only after the 8-domain baseline, 1–3 targets and the member's confirmation. Daily notes need an `AKTIF` Paspor. |
| Baseline validator  | The **Health Coach** of the member validates the baseline (Doctor or Coach may fill it in). Missing data is recorded with a reason, never estimated.                                                                                                                                    |
| Daily note time     | Dates and deadlines use **hub local time**. A note is _tepat waktu_ when first complete by 23:59 hub time on its date, otherwise _retrospektif_ (M1-R06).                                                                                                                               |
| Editing a sent note | The member may edit a sent note until **23:59 hub time the day after** its date, unless the coach has already reviewed it. After that, changes go through a correction request (M1-R09).                                                                                                |
| Maquira             | The Maquira section (Tab, Gel, Shake, Kolostrum + jam) is part of the daily note for **every package**. Not recommended → N/A with a reason, not counted as non-compliant.                                                                                                              |
| Empty fields        | (2 Nov 2026) Every daily-note field the member does not fill in is optional and stays blank (stored `NULL`); the member is never asked to write N/A.                                                                                                                                    |
| Where it lives      | Still `member-service`, next to the existing `paspor_sehat` table (no new service until a split is needed).                                                                                                                                                                             |

## Steps

| #   | Paspor page / SRS                     | Change                                                                                                                                                                                                                                                                                                                                    | Where          |
| --- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| A   | Baseline pp. 6–10 · M1-R02            | 8 domains (indeks tubuh, aktivitas harian, exercise & kemampuan fisik, tidur, pola makan, nutrisi khusus, status psikologis, social engagement). Per domain: temuan awal, tanggal, sumber/metode, status data (tersedia / belum diukur / N/A + alasan), pengisi, validator (Health Coach). Versioned, never overwritten. Member reads it. | app, dashboard |
| B   | Target p. 11 · M1-R01, M1-R03         | Three priority targets: target, indikator berhasil, strategi/aktivitas, review M4/M8/M12. Versions keep the old target with reason and approver. Member confirms baseline + targets → Paspor `AKTIF`.                                                                                                                                     | app, dashboard |
| C   | Catatan harian pp. 13–19 · M1-R04…R07 | "Paspor Hari Ini": makan & minum, Maquira + jam, aktivitas fisik (jenis, menit), tidur (jam, kualitas 1–5), energi 1–5, keluhan/perubahan/pencapaian. Draft and send, one note per date, double send returns the same note, `first_complete_at`, tepat waktu vs retrospektif, staff-assisted entry with reason.                           | app            |
| D   | Evaluasi mingguan p. 20 · M1-R08, R09 | Health Coach weekly review: per area Baik / Perlu dukungan, hari terisi x/7, pencapaian, fokus, keputusan Lanjut / Sesuaikan / Konsultasi. Reviewed notes are locked; changes through a correction request with old/new value and approval.                                                                                               | app, dashboard |

Later (Phase 4 and after): the progress dashboard per week (pp. 21–22), final evaluation per domain (M1-R10) and the M3 compliance score.

## Status

Not started. Issues: A #13, B #14, C #15, D #16.
