---
name: solo-delivery
description: Run a LongevityHub change from issue or stakeholder request through planning, implementation, verification, demo, and PR as one standalone owner. Use for end-to-end delivery coordination without a team.
---

# Solo Delivery

This repository is operated by one owner. Treat product, architecture, backend,
mobile, dashboard, QA, DevOps, and documentation as sequential hats worn by the
same person. Do not create team assignments or assume parallel capacity.

## Delivery loop

1. Clarify the outcome, user, acceptance criteria, non-goals, and decision owner.
2. Check roadmap, domain glossary, ADRs, related GitHub Issues, and current code.
3. Choose the smallest vertical slice that can be demonstrated end to end.
4. Implement one logical change at a time and preserve existing user work.
5. Verify focused behavior first, then run repository quality gates.
6. In Claude Code, run the matching reviewer agent (see `.claude/rules/workflow.md`).
7. Perform the manual happy path and one material failure path.
8. Update durable docs when behavior, contracts, schema, or operations change.
9. Commit and open a PR to `dev` only when requested or clearly part of the task.
10. Prepare a concise demo: outcome, live flow, limitation, cost/risk, decision.

## Project invariants

- `main` is production and is never the target of agent work.
- Branches and PRs start from and target `dev` as defined in `AGENTS.md`.
- Extend existing workspaces before creating packages or services.
- User-facing text and data are Bahasa Indonesia; code and logs are English.
- Use GitHub Issues for tracked work and repository Markdown for durable context.
- Do not require Notion, a team directory, an agent team, or Tezy assets.

## Completion evidence

Report changed files, tests run, manual flow verified, known limitations, and the
next decision. If the change is not fully verified, state exactly what remains.
