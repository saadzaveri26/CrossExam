# CrossExam Progress Log

Update after every finished task. Newest entry on top. Tick the phase tasks in `.agents/workflows/startcycle.md` by copying them here when you start the phase.

## Current phase: 0 (Infra and foundations)
Next task: create folder skeleton and run `scripts/check_versions.ps1`.

## Log
| Date | Phase | What changed | Next | Known issues |
|---|---|---|---|---|
| 2026-11-30 | 3 | Added `WhyPanel`, `ConfidenceMeter`, `EvidenceMeter`, `EvidenceChip`, `SimulatedTag`, and claim status badges (`supported`/`disputed`/`untested`/`stale`) in `app_build/frontend/`; `tsc -b && vite build` passes | Add AgentFeed, BudgetPanel, Leaderboard, BranchDiff, Timeline, TopicView, and ListView to React frontend | `node_modules/`, `dist/`, and `.venv/` are untracked (`.gitignore` not yet created) |
| 2026-11-30 | 1 | Built React Flow canvas in `app_build/frontend/` with 8 custom node types, custom `EvidenceEdge` (icons/labels/line styles + Accept/Edit/Reject), debounced position persistence, and Sidebar (ingestion, PDF upload, demo loader, manual node creation); `tsc -b && vite build` passes | Add WhyPanel, AgentFeed, Diff, Budget, Topic, and List views to React frontend | `node_modules/`, `dist/`, and `.venv/` are untracked (`.gitignore` not yet created) |
| 2026-11-30 | 0 | Scaffolded `app_build/frontend/` (Vite 8 + React 19 + TS ~5.9 + Tailwind 4 + React Flow 12 + Zustand 5), Vite `/api` and `/ws` proxy, `api/client.ts`, `api/ws.ts`, `store/useWorkspace.ts`, workspace/branch switchers, and empty canvas; `tsc -b && vite build` passes | Port custom nodes/edges and panels to React Flow | `node_modules/`, `dist/`, and `.venv/` are untracked (`.gitignore` not yet created) |
| 2026-11-30 | 3-6 | Updated `app_build/frontend_legacy/index.html`: Why panel, dual meters, simulated tags, edge icons/labels, Topic view + position persistence, Diff merge/keep/discard + reported column, approval command + Redirect, Budget tab, loading/empty/error states, reconnecting badge, Esc close | Scaffold React + Vite + React Flow in `app_build/frontend/` | `app_build/backend/.venv` is untracked (`.gitignore` not yet created) |
| 2026-11-30 | 3-6 | Added `/api/nodes/{id}/why`, `evidence_strength`, `reported_value` + diff fields, branch merge/discard, approval redirect, `/api/agents/budget`, `/api/events`, node position/note persistence, and `tests/test_api_endpoints.py` (12/12 pytest passing) | Scaffold React + Vite + React Flow in `app_build/frontend/` | `app_build/backend/.venv` is untracked (`.gitignore` not yet created) |
| 2026-11-30 | 0 | Moved `backend/` to `app_build/backend/` and `frontend/` to `app_build/frontend_legacy/` via `git mv`; updated static mount, `README.md`, and `.agents/agents.md` | Scaffold React + Vite + React Flow in `app_build/frontend/` | `app_build/backend/.venv` is untracked (`.gitignore` not yet created) |
| 2026-11-29 | 0 | Skills, workflow, tech_stack.md created | Run setup_infra steps | none |
| 2026-11-30 | 0 | backend and basic frontend created | Improve Backend and Add React Flow | There are still significant differences from the proposal: the current UI is a single HTML/JavaScript page with an SVG graph rather than a React Flow canvas; search uses TF-IDF rather than MiniLM embeddings; and features such as compute budgets, agent redirection, and branch merge/discard are not covered by these changes. |