---
name: design_frontend
description: Use for any CrossExam UI look-and-feel decision: layout, colors, typography, spacing, motion, accessibility, empty states and demo readability. Triggers on "design", "style", "theme", "colors", "layout", "make it look better", "UI".
---

# Design Frontend

## Order of authority
1. If the Taste Skill (tasteskill.dev) is installed in `.agents/skills/`, apply it first for general visual taste, then apply the CrossExam rules below on top. If the two conflict on meaning (colors for evidence, labels, accessibility), the CrossExam rules win.
2. Never produce a generic "AI dashboard" look. This is a research canvas: calm, dense where useful, spacious around the canvas.

## Layout
- Left narrow rail: workspaces, view toggle (Graph / Topic / List), search.
- Center: canvas (the hero, at least 60% of the width).
- Right: tabbed panel (Why / Agent feed / Budget / Leaderboard). Branch diff opens as a full-width overlay.
- Bottom: timeline slider (collapsible).
- Top bar: workspace name, branch switcher, Pause/Resume, Export.

## Color meaning (semantic, consistent everywhere)
| Meaning | Color role | Also use |
|---|---|---|
| Supports / passed | green | check icon, solid line |
| Contradicts / failed | red | cross icon, dashed line |
| Untested / unknown | grey | dot icon |
| Stale / needs re-check | amber | clock icon |
| Scar / failure memory | violet | crack icon |
| Simulated | neutral outlined tag "simulated" | tooltip explaining it |
Define colors as CSS variables (Tailwind 4 `@theme`) with light and dark values. Default to dark mode for the demo screen, but keep light mode working.

## Typography and spacing
- One sans font for UI, one monospace for quotes and logs. System fonts are fine; do not add heavy font downloads (offline demo).
- Minimum body size 14px, node titles 14 to 16px, panel headings 16 to 18px. Judges view on projectors: if it is tiny in a screenshot, it is too small.
- 4px spacing grid. Rounded corners 8 to 12px. Subtle shadows, no glow overload.

## Motion
- Nodes fade/scale in over about 200ms when an agent finishes a step. Edge draw animation only for newly created evidence edges.
- Respect `prefers-reduced-motion`.
- No decorative animation loops on the canvas.

## Accessibility (also helps judges)
- Never color alone: icon + label + line style.
- Contrast ratio at least 4.5:1 for text.
- All buttons have focus rings and labels. Esc closes panels.
- List/Grid view is the accessible alternative to the canvas.

## States every component needs
Loading (skeleton or spinner), empty (explain what to do next with one button), error (what failed, retry), offline/reconnecting (feed).

## Demo readability checklist
- Hide the dev tools; full-screen browser; zoom 100 to 110%
- Seed data gives a rich-looking canvas, but not cluttered (about 10 to 14 nodes visible)
- Primary buttons: Approve, Reject, Pause are large and obvious
- Every claim card shows both meters without hovering
