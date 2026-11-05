---
name: design-review
description: Check a dashboard or mobile UI change against the LongevityHub design system and prove it with screenshots. Use when building or reviewing a screen, form, table or component, or when UI looks generic or inconsistent. Not for marketing pages; use landing-page-design there.
---

# Design Review

The design system is already defined. Read it before judging or adding UI:

- Dashboard tokens: `@theme` in `apps/dashboard/src/app/globals.css`.
- Dashboard primitives: `packages/ui/src/web/index.ts` (`@repo/ui/web`).
- Mobile tokens: `packages/ui/src/tokens.ts`. Mobile primitives: `packages/ui/src/native/index.ts` and `apps/mobile/src/components`.
- Labels and status tones: `apps/dashboard/src/lib/labels.ts` and `apps/mobile/src/lib`.

## 1. Mechanical checks

Run these over the added lines of the diff, against the base branch. Each hit needs a reason or a fix.

```sh
BASE=${BASE:-origin/dev}
added() { git diff "$BASE" -- apps/dashboard/src apps/mobile/src packages/ui/src | grep -E '^\+[^+]'; }
added | grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\('          # raw colors, use tokens
added | grep -nE '\b[a-z-]+-\[[^]]+\]'                  # Tailwind arbitrary values, use @theme
added | grep -nE 'style=\{'                             # inline styles on web
added | grep -nE '<(button|input|select|textarea)\b'    # raw controls where @repo/ui/web has one
added | grep -nE 'fontSize: *[0-9]'                     # one-off native type, use `type` tokens
```

New files need `git add -N` to show up in the diff. `packages/ui/src/tokens.ts` and `globals.css` legitimately define raw values.

A token or primitive that is missing is a design-system change. Add it where it belongs rather than a one-off value in the screen.

## 2. Judgement checks

- **Hierarchy:** the eye lands on the page's main decision first. One primary `Button` per view or drawer; other actions step down in weight.
- **Restraint:** no gradients, decorative shadows or icons, cards nested in cards, or a `Card` around everything. Brand purple marks action and selection, not decoration.
- **Tone means status:** `Badge` and `Banner` tones come from the shared status maps, so one status has one color everywhere. Success, warning and danger are never decorative.
- **Real states:** loading, empty (`EmptyState`), error (`Banner`), disabled and pending-submit all exist and were looked at, as were long names and many rows.
- **Copy:** user-facing text is Bahasa Indonesia and comes from the shared labels where one exists. Use `writing-ux-copy` for new strings.
- **Accessibility:** every control has a label, icon-only buttons have an accessible name, focus is visible (`FOCUS`), drawers trap and return focus, and status is not conveyed by color alone.
- **Consistency:** the screen matches its nearest sibling. Open that screen and compare spacing, title placement and action placement.

## 3. Prove it renders

Tests and type checks say nothing about how it looks. Follow `verify-longevityhub` to get a stack, then capture the changed route with a role that can reach it:

```sh
export LH_RUN_DIR=.verify/$(date +%Y%m%d-%H%M%S)-<feature>
LH=.agents/skills/verify-longevityhub/scripts/lh.ts
$LH staff admincrm.jkt01@longevityhub.local
$LH shot admincrm.jkt01@longevityhub.local /verifications queue
$LH shot admincrm.jkt01@longevityhub.local /verifications queue-tablet 820,1180
```

Read each PNG and look for clipping, overflow, misalignment, weak hierarchy and text that wraps badly. The Next.js dev badge and a sidebar that stops at the viewport height are capture artifacts of `next dev` and full-page mode. Capture the empty or error state too when the change touches it. Compare with a screenshot of the nearest sibling screen, or the Figma frame when one exists.

Screenshots do not cover hover, focus, keyboard use or drawers opened by a click. Check those in a browser, or list them as not verified.

Mobile needs Metro and a simulator, which stay manual (see `longevityhub-demo`). When you did not run it, report the mobile UI as not verified, never as passed.

## Report

List findings by severity with `file:line`, the screenshot paths you read, and what was not verified. A human still judges whether the UX is right: say so when a decision is taste or product rather than a rule.
