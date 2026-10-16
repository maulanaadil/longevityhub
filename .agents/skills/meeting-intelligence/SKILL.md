---
name: meeting-intelligence
description: Prepare evidence-backed agendas, demo plans, decision questions, and follow-ups for LongevityHub stakeholder meetings. Use before or after product-owner reviews and demos.
---

# Meeting Intelligence

Prepare the repository owner to run the meeting personally. Do not assume a
delivery team, Notion workspace, calendar integration, or attendee database.

## Before the meeting

1. Identify the meeting objective, attendee, timebox, and decisions needed.
2. Read the relevant roadmap, architecture, domain, issue, and current-code
   evidence. Distinguish implemented behavior from planned behavior.
3. Verify the demo environment and record the exact happy path.
4. Prepare no more than five decision questions, ordered by product impact.
5. Surface blockers, cost assumptions, privacy concerns, and unresolved scope.

For a product demo, structure the session as:

```text
Outcome and scope → live happy path → exception case → costs/risks → decisions
```

## Agenda output

Include:

- objective and desired decisions;
- concise current-state summary;
- timed agenda;
- demo data and fallback evidence;
- questions for the product owner;
- action-item table with Adil as default owner and unconfirmed dates marked TBD.

Use [reference/agenda-structure-guide.md](reference/agenda-structure-guide.md)
when a detailed agenda is requested.

## After the meeting

Use `knowledge-capture` to reconcile confirmed decisions into repository docs.
Offer to create GitHub Issues for approved work, but do not create or assign them
without explicit authorization.
