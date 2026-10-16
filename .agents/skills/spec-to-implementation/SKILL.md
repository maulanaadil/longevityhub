---
name: spec-to-implementation
description: Convert product or technical specifications into a single-owner implementation plan aligned with LongevityHub architecture, roadmap, tests, and GitHub Issues.
---

# Spec to Implementation

Adil is the default and only delivery owner. Roles such as backend, mobile,
dashboard, QA, and product describe work modes, not separate people.

## Workflow

1. Extract requirements, acceptance criteria, explicit exclusions, and unresolved
   decisions from the specification.
2. Reconcile terminology with `docs/architecture/glossary.md`, ADRs, roadmap
   phases, and shared contracts before proposing new concepts.
3. Inspect the current code and tests before deciding what must change.
4. Split work into independently verifiable vertical slices. Each slice should
   include contract, service, UI, migration, documentation, and test work only
   when applicable.
5. Order slices by dependencies and presentation value. Identify the smallest
   end-to-end milestone that produces observable user value.
6. Assign every task to Adil by default. Estimate elapsed solo effort, not
   parallel team capacity.
7. Produce a Markdown plan. Offer GitHub Issues only after the plan is approved;
   never create them without explicit authorization.

## Required plan fields

- current state and evidence;
- requirements and non-goals;
- assumptions and open decisions;
- ordered implementation slices;
- files/workspaces likely affected;
- acceptance criteria and test strategy;
- data migration, privacy, security, and rollback considerations;
- demo checkpoint and definition of done.

Follow [reference/task-breakdown-guide.md](reference/task-breakdown-guide.md)
for complex initiatives. Do not invent dates or commitments; mark them `TBD`.
