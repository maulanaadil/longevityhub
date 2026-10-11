# Delivery Roadmap: Phases

Build in **small, demoable phases** that follow the person's journey in SRS v2.0 (ILCH-CRM-SPEC-002). Each phase ends with a working, tested backend slice deployed to staging. The next phase builds on its data instead of rewriting it.

The PO's 8-week plan (12 Oct – 4 Dec 2026) runs workstreams in parallel. These phases are the backend order inside that plan, and later phases may start before earlier ones finish once their dependencies are stable.

| Phase | Outcome (journey step)                                                                                                                                | New services                                                            | SRS scope                                 | Target weeks | Exit gate                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| **1** | **Non-Member → Calon Member → Member Terverifikasi** (Member ID issued)                                                                               | platform packages, gateway, identity, member                            | M2-R01…R03, X-R01…R05, X-R07, NF-04/05    | W1–W2        | [phase-1-registration.md](./phase-1-registration.md)                                                |
| 2     | Screening & **Membership Aktif**: Doctor H/K/M, package/period, invoice, manual payment verified by Finance, activation gate; generic follow-up tasks | screening, membership, task (tindak lanjut), notification (in-app only) | M2-R04…R10, M2.3–M2.6, X-R04, A2 clinical | W2–W4        | registration → screening → membership chain traceable; Finance verifies; Merah never auto-activates |
| 3     | **Paspor Sehat** & program readiness: 8-domain baseline, 3 targets, program consent/commitment, Passport issuance, daily entries                      | passport                                                                | M1-R01…R12                                | W3–W5        | Passport issued only when ready; draft ≠ complete; double submit is idempotent                      |
| 4     | **Program 12 Minggu** & compliance: enrollment gate, versioned plan, task instances, evidence, weekly review, M3 E/C/O/V                              | program; passport (M3)                                                  | M5-R01…R12, M3-R01…R10                    | W4–W6        | P/R and E/C/O/V pass SRS samples; Berjalan gate enforced                                            |
| 5     | **Komunitas** & visibility: events, capacity, attendance, participation; Member 360°, dashboards, central audit view                                  | community, reporting                                                    | M4-R01…R10, M2-R11/R12, X-R08             | W5–W7        | H/A and consistency pass SRS samples; no cross-hub leaks                                            |
| 6     | Integration, **import**, hardening & UAT                                                                                                              | all                                                                     | X-R06, NF-01…NF-09, B4                    | W7–W8        | X-T01…X-T06 pass; backup/restore drill; UAT signed                                                  |

## Working agreements for every phase

1. **Contracts first**: Zod schemas, enums and events go into `@repo/contracts` before handlers are written.
2. **Indonesian data, English code** ([cross-cutting §7](../architecture/cross-cutting.md#7-language--naming-convention)). The glossary is updated in the same PR as each new table or column.
3. **SRS IDs in everything**: PR titles, test names and UAT rows reference `M2-R01`, `X-T01` and so on.
4. **No parameter guessing**: values the SRS marks "usulan" or "Keputusan Manajemen" go into versioned config/seed data labelled `DRAF`, never hard-coded.
5. **Phase done** = code merged, migrations applied on staging, SRS-mapped tests green, demo recorded, open decisions logged.
