---
name: research-documentation
description: Research technical or product questions and produce source-backed Markdown decision records. Use for technology evaluation, cost comparison, competitor research, and current factual verification.
---

# Research Documentation

## Workflow

1. State the decision, scope, constraints, and freshness requirement.
2. Prefer repository evidence for current implementation and primary external
   sources for changing facts.
3. Separate sourced facts, repository observations, and inference.
4. Compare viable options using the criteria that matter to the decision.
5. Record uncertainty and a review date for time-sensitive conclusions.

## Output

```markdown
# Research: <topic>

## Decision to support
<question and constraints>

## Findings
<evidence-backed findings with nearby citations>

## Options
| Option | Benefits | Risks | Cost | Fit |
|---|---|---|---|---|

## Recommendation
<recommendation, confidence, and rationale>

## Open questions
<remaining uncertainty>

## Sources
<direct links and access dates>
```

Do not invent pricing, dates, compliance status, metrics, or stakeholder
approval. Store durable output in the most relevant existing file under `docs/`;
use `.context/` for disposable working notes.

Read [reference/format-guide.md](reference/format-guide.md) when a full research
report is requested.
