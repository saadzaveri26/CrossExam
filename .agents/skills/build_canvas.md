---
name: build_canvas
description: Use when building the CrossExam React Flow canvas and its panels: node and edge types, Why panel, evidence chips, confidence and evidence meters, agent feed, approvals, views, branch diff UI, timeline, export, and the optional 3D Research City. Triggers on "canvas", "node", "edge", "React Flow", "panel", "Why", "feed", "diff UI", "3D".
---

# Build Canvas and Panels

Library: `@xyflow/react` v12 (NOT `reactflow`). Import styles once: `import '@xyflow/react/dist/style.css'`.

## Canvas basics
- `<ReactFlowProvider>` at the top; `<ReactFlow nodes edges nodeTypes edgeTypes ...>` with `<Background/> <MiniMap/> <Controls/>`.
- Define `nodeTypes` / `edgeTypes` objects outside the component.
- Use the `colorMode` prop for dark/light.
- Persist position changes (`onNodeDragStop`) to the API, debounced.
- Large graphs: `onlyRenderVisibleElements`, memoized node components.
- Groups: topic clusters as parent nodes or colored regions; user can drag nodes between groups.

## Node types (all show title, small preview, tag chips)
| Type | Extra on the node |
|---|---|
| paper | reproducibility score badge |
| dataset, code, note | source link, small preview |
| claim | claim text, ConfidenceMeter + EvidenceMeter, status badge (supported / disputed / untested / stale) |
| experiment | status (queued, awaiting approval, running, failed, passed), last metric |
| scar | cracked-style icon, root cause label, time lost |
| success | check icon, metric vs reported |

## Edge types
- `supports`: green, solid, check icon on label
- `contradicts`: red, dashed, cross icon on label
- `related`: grey thin
- `failed_because` / `fixed_by`: violet
- `suggested` edges (not yet accepted): dotted with Accept / Edit / Reject mini buttons. The researcher can always override.
Never rely on color alone: use line style + icon + label.

## Why panel (the explainability feature, must-have)
Opens when a claim node or an edge is clicked. Contents, in order:
1. One-line verdict ("Contested: 1 supporting source, 1 contradicting, 1 failed run").
2. **Evidence list**, each item labelled `Observed` (quoted from a source), `Inferred` (agent reasoning), or `Associated` (only similar), with an **EvidenceChip** like `[Paper A, p.4]` that jumps to the source node.
3. The exact quote (validated), highlighted.
4. Confidence meter and Evidence meter, plus the formula steps ("+0.15 supporting source, -0.20 contradiction").
5. Actions: Accept, Reject, Edit, Re-run Skeptic, Open in focused view.
Rule: nothing appears here without a validated quote or a stored run. Simulated items show the SimulatedTag.

## Agent feed (right side) and controls
- WebSocket `/ws/events` streams events. Reconnect with backoff; show "reconnecting".
- Each item: agent, plan in plain words, status, time, simulated tag, reward after finish.
- Approval cards for risky actions: show the exact command and requirements, buttons Approve / Reject / Redirect (text box to change instructions).
- Global Pause / Resume.
- Nodes appear on the canvas as events finish (animate in gently, 200ms).

## Panels
- **BudgetPanel:** CPU-seconds per agent, remaining, bar chart.
- **Leaderboard:** reward, cost, accepted rate, status (active / cloned / retired).
- **BranchDiff:** split screen, config table, metrics table with reported value column, explanation text, buttons Merge / Keep / Discard.
- **Timeline:** slider across events; scrubbing replays the map; branches shown as parallel lanes.
- **Search:** semantic search box; selecting a result centers and highlights the node (`fitView` / `setCenter`).

## Views
Toggle: Graph (default), Topic (focus on one cluster and its neighbors), List/Grid (accessible table). All read the same store.

## Export and share
- Export Markdown (and PDF if time): sources, claims with confidence, evidence links, experiments, scars, notes.
- Share: read-only link or exported file is enough for the hackathon. Be honest about it in the slide.

## Optional: 3D Research City (build LAST)
Only after Phases 1 to 6 are done and stable.
- Libraries: `three`, `@react-three/fiber` (v9, pairs with React 19), `@react-three/drei`. Lazy-load the view so it never slows the main canvas.
- Mapping: district = topic cluster, building = claim, height = confidence, glow green / red / grey = supported / contradicted / untested, cracked building = scar.
- Boxes and colors only. No imported models. Click a building opens the same Why panel.
- Reads the same store, no new backend work. Timebox: about 1 day. If it is not smooth on a laptop, cut it.

## Performance and polish checklist
- No re-render loops (check `nodeTypes` identity)
- Debounce persistence calls
- Skeleton or spinner for slow agent steps
- Keyboard: Esc closes panels, Ctrl+F focuses search
