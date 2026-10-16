---
name: knowledge-capture
description: Turn meeting notes, conversations, and decisions into concise repository documentation and GitHub action items. Use after stakeholder discussions, demos, or architecture decisions.
---

# Knowledge Capture

Preserve only information that will change product or engineering work. This is a
single-owner workflow: the repository owner is the default owner unless the user
names someone else.

## Workflow

1. Extract confirmed facts, decisions, open questions, risks, and action items.
2. Separate decisions from suggestions and unresolved discussion.
3. Route durable product/domain facts to the relevant file under `docs/`.
4. Route architectural decisions to `docs/adr/` when an ADR is warranted.
5. Offer GitHub Issues for actionable work; never create them without explicit
   authorization.
6. Include source context, date, acceptance criteria, and next review point.

## Output

Use this compact structure:

```markdown
# <topic and date>

## Decisions
- <decision and rationale>

## Open questions
- <question and decision owner>

## Action items
- [ ] <action> — owner: Adil — target: <date or TBD>

## Risks
- <risk, impact, mitigation>
```

Do not invent owners, deadlines, approvals, costs, or requirements. Prefer an
existing domain or roadmap document over creating another source of truth.
