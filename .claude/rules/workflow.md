# Claude Code workflow

`solo-delivery` stays the coordinator for end-to-end work. Pick the skill by task; do not run a second process for a step one of these already owns.

| Task                  | Use                                                  |
| --------------------- | ---------------------------------------------------- |
| New feature from spec | `spec-to-implementation`, then `tdd`                 |
| Bug                   | `mattpocock-skills:diagnosing-bugs`, then `tdd`      |
| Refactor              | `code-refactor`, with tests green before and after   |
| UI change             | `design-review`, with `writing-ux-copy` for new text |
| Proof in the real app | `verify-longevityhub`                                |
| Auth, PII, uploads    | `secure-coding`, then the `security-reviewer` agent  |

## Independent review

Whoever wrote the change does not approve it. Before reporting a non-trivial change as done, start the matching read-only agent in fresh context, give it the base ref, and do not tell it what you think is correct:

| Changed paths                                                                          | Agent                |
| -------------------------------------------------------------------------------------- | -------------------- |
| `services/**`, `apps/gateway/**`, `packages/{contracts,service-kit,events,storage}/**` | `backend-reviewer`   |
| `apps/dashboard/**`, `packages/ui/src/web/**`                                          | `dashboard-reviewer` |
| `apps/mobile/**`, `packages/ui/src/native/**`                                          | `mobile-reviewer`    |
| Auth, roles, PII, uploads, `/internal/*`                                               | `security-reviewer`  |

Fix critical and high findings, or report why not. Relay the rest.

## pstack

pstack skills are user-invoked: Claude cannot start them, so suggest the command when it fits instead of imitating it. `/pstack:architect` before a design with real trade-offs, `/pstack:blast-radius` before a risky change, `/pstack:interrogate` for an adversarial multi-model pass, `/pstack:unslop` on a finished diff.
