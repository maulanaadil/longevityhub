# Domain docs

How the engineering skills consume this repo's domain documentation. Layout: **single-context** (one domain, ILCH membership, across all services and apps).

## Before exploring, read these

- **`docs/architecture/glossary.md`**: the glossary. It plays the role of `CONTEXT.md` for this repo: Indonesian data terms (tables, columns, statuses) mapped to English code names.
- **`docs/architecture/README.md`**: system overview, service catalog and the ADR table (ADR-001…).
- **`docs/adr/`**: ADRs written after the initial blueprint. Read the ones that touch the area you are about to work in.
- **`docs/roadmap/`**: phase scope and the SOP step each feature implements.

If `docs/adr/` does not exist yet, proceed silently; `/domain-modeling` creates it when a decision is recorded.

## Where new material goes

- New or sharpened terms: add a row to `docs/architecture/glossary.md` (no separate `CONTEXT.md`).
- New decisions: one file per ADR in `docs/adr/`, numbered after the last ADR in `docs/architecture/README.md` (`0002-<slug>.md`, …).

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor proposal, a test name), use the glossary term: Calon Member, Member ID, skrining awal, kelayakan, tagihan, Paspor Sehat. Data values stay Indonesian, code names English.

If the concept is not in the glossary yet, either you are inventing language the project does not use (reconsider) or there is a real gap (add it with `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-001 (in-house auth), but worth reopening because…_
