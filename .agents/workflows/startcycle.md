---
name: startcycle
description: The build loop for CrossExam. Run at the start of every work session and after every completed task. Phases go from infra to demo.
---

# Start Cycle (CrossExam)

Run this loop every session. Do not skip the checks.

## Step 0: Orient (2 minutes)
1. Read `.agents/agents.md`, `Technical_Specification.md`, `tech_stack.md`, `PROGRESS_LOG.md`.
2. If `Technical_Specification.md` does not exist yet, create it from the CrossExam proposal in `docs/` (problem, solution, features, data model, API list, agent specs, phases below). Show it to the user and wait for approval before coding.
3. Find the first unchecked task in the current phase of `PROGRESS_LOG.md`. That is today's task. If the log is empty, start Phase 0.

## Step 1: Plan the task
- Read the matching skills from the routing table in `agents.md`.
- Write a 3 to 6 line plan in the chat: files to touch, tests to add, how it will be checked.
- If anything is unclear or needs a new dependency, ask ONE question now.

## Step 2: Build
- Follow `generate_code.md`. Small diffs. One feature at a time.
- Backend first, then API, then UI for that feature (vertical slice), so something works end to end every time.

## Step 3: Verify
- Run `pytest` from the repo root.
- Run the backend and frontend and click through the feature once (PowerShell commands are in `setup_infra.md`).
- For agent features, run once with real LLM and once with cached/simulated responses.

## Step 4: Audit (every task: quick, every phase end: full)
- Quick: skim your own diff against `audit_code.md` sections 1 to 3.
- Full: run all of `audit_code.md` and save the report to `production_artifacts/audit_<yyyy-mm-dd>.md`.

## Step 5: Log and commit
- Tick the task in `PROGRESS_LOG.md`, add: date, what changed, what is next, known issues.
- Commit with a clear message: `phase<N>: <what>`.

## Step 6: Next task or stop
- If time remains, go back to Step 0 and pick the next task.
- Before stopping, make sure the app still starts and `PROGRESS_LOG.md` says exactly where to resume.

---

# Phases and tasks

Mark `[ ]` / `[x]` in `PROGRESS_LOG.md`. Finish a phase's exit check before moving on.

## Phase 0: Infra and foundations
- [ ] Folder structure, git, `.gitignore`, `.env.example` (skill: `setup_infra.md`)
- [ ] Backend venv, install pinned requirements, `/health` endpoint
- [ ] Frontend scaffold with Vite 8, Tailwind 4, React Flow, blank canvas
- [ ] `scripts/check_versions.ps1` run once, exact versions noted in `tech_stack.md`
- [ ] Download embedding model once and confirm offline load
**Exit check:** backend `/health` OK, frontend shows an empty canvas, a clean install works from scratch.

## Phase 1: Core data and canvas
- [ ] SQLite models: workspace, node, edge, branch, event, run, scar, agent_score
- [ ] CRUD API for nodes and edges, workspace save and resume
- [ ] Canvas: typed nodes (paper, dataset, code, note, claim, experiment, scar), drag, group, connect
- [ ] Notes, tags, colour categories
- [ ] Search (semantic) that jumps to the node
**Exit check:** create, move, connect, tag and search nodes; reload keeps everything.

## Phase 2: Reader, clustering, organisation
- [ ] Paper ingest (arXiv link or PDF) with PyMuPDF, preview and metadata
- [ ] Embeddings and topic clustering, suggested links the user accepts, edits or rejects
- [ ] View modes: graph, focused topic, list or grid
**Exit check:** add 5 sources, get sensible clusters and suggestions.

## Phase 3: Skeptic (claims and evidence)
- [ ] Claim Extractor with quote validator (skill: `build_agents.md`)
- [ ] Skeptic: supports / contradicts edges with reasons
- [ ] Confidence and evidence-strength meters
- [ ] "Why?" panel with evidence chips (skill: `build_canvas.md`)
**Exit check:** every claim shows source quote, evidence edges and both meters; invalid quotes are rejected.

## Phase 4: Replication and Failure Autopsy
- [ ] Sandboxed experiment runner (skill: `build_replication_engine.md`)
- [ ] Error classifier and scar nodes
- [ ] Fix registry and auto re-run, success node linked to the scar
- [ ] Pre-run warnings from past scars; reproducibility score per paper
**Exit check:** the planned demo paper crashes, is diagnosed, auto-fixed and succeeds; confidence updates.

## Phase 5: Branch and Diff
- [ ] Fork the map for a "what if", re-run, split-screen diff, plain-language explanation
- [ ] Merge, keep or discard branch
- [ ] Replay timeline slider from the event log
**Exit check:** "learning rate x10" fork runs and the diff matches the stored numbers.

## Phase 6: Control, transparency, sharing
- [ ] Controller, agent leaderboard and compute budget panel
- [ ] Live agent feed (WebSocket) with pause, approve, reject, redirect
- [ ] Telegram bot for status and approvals (optional if time is short)
- [ ] Export to Markdown/PDF, workspace sharing
**Exit check:** an agent action can be paused and rejected from the UI; export opens correctly.

## Phase 7: Polish and optional wow
- [ ] Design pass (skill: `design_frontend.md`), empty/loading/error states
- [ ] Optional 3D Research City (only if Phases 1 to 6 are done and stable)
**Exit check:** the full demo runs without touching a terminal.

## Phase 8: Demo and submission
- [ ] Seed data and cached LLM responses (skill: `demo_prep.md`)
- [ ] Measured numbers (setup time with and without stored fixes)
- [ ] Comparison slide, PPT in the provided template, fallback video
- [ ] Two full rehearsals, one on a clean machine
**Exit check:** 3-minute demo runs end to end twice in a row.

---

## Stop-and-ask triggers
Stop and ask the user before continuing if:
- a new dependency or version change is needed
- a phase will clearly not fit in the remaining time (propose a smaller scope)
- a test keeps failing after 3 attempts
- anything would touch `.env` values or send private data to an outside service
