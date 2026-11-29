---
name: generate_code
description: Use whenever writing or changing backend (FastAPI/Python) or frontend (React/TypeScript) code for CrossExam. Defines folder layout, coding standards, data model and the order to build features. Triggers on "implement", "write code", "add endpoint", "create component", "fix bug".
---

# Generate Code

## Principles
1. Vertical slices: DB model, API, UI for one feature, then test it, then move on.
2. Small files, clear names, type hints everywhere (Python type hints, TypeScript types).
3. Deterministic first, LLM second: use rules and code where possible, the LLM only for judgment, and always validate its output.
4. Every LLM call goes through `agents/llm.py` (cache + retry + timeout). No direct SDK calls elsewhere.
5. Every agent action writes an event row (powers the live feed, the timeline and the replay).

## Backend layout (`app_build/backend/`)
```
app/
  main.py            FastAPI app, CORS, routers, startup
  config.py          settings from .env (pydantic-settings or dotenv)
  db.py              SQLAlchemy 2.0 engine + session
  models.py          Workspace, Node, Edge, Branch, Event, Run, Scar, AgentScore, LlmCache
  schemas.py         Pydantic v2 request/response models
  api/               workspaces.py nodes.py edges.py agents.py runs.py branches.py export.py
  ws.py              WebSocket event feed
  agents/            llm.py controller.py reader.py claim_extractor.py skeptic.py
                     replicator.py autopsy.py scoring.py validators.py
  services/          embeddings.py clustering.py graph.py sandbox.py branching.py export.py
tests/ (repo root)   test_validators.py test_scoring.py test_autopsy.py test_branching.py ...
```

## Data model essentials
- `Node(id, workspace_id, branch_id, type, title, link, preview, metadata_json, x, y, group_id, tags_json, created_at)`
  - types: `paper | dataset | code | note | claim | experiment | scar | success`
- `Edge(id, workspace_id, branch_id, source, target, relation, reason, confidence, status)`
  - relation: `related | supports | contradicts | derived_from | failed_because | fixed_by`
  - status: `suggested | accepted | rejected` (user can always override)
- `Event(id, workspace_id, branch_id, agent, action, detail_json, status, simulated, created_at)`
- `Run(id, node_id, config_json, env_json, status, metrics_json, log_path, started_at, ended_at)`
- `Scar(id, run_id, root_cause, fix_json, time_lost_sec)`
- `Branch(id, workspace_id, parent_id, name, created_from_event)`
- `AgentScore(agent, task_type, reward, cost, runs)`
- `LlmCache(key_hash, prompt_hash, response, created_at)`

## Backend standards
- Pydantic v2 for all inputs and outputs. Return explicit error messages with HTTP status codes.
- Use SQLAlchemy 2.0 style (`select()`, `Mapped[...]`). No raw string SQL with user input.
- Async endpoints only when truly async. CPU work (embeddings, clustering) runs in a thread pool, never blocking the event loop.
- Load the embedding model once at startup, batch encodes.
- Uploads: limit size, accept only `.pdf`/`.txt`/`.md`, sanitize file names, store under `production_artifacts/uploads/`.
- Never `eval`/`exec` user text. Experiment code runs only via the sandbox service.

## Frontend layout (`app_build/frontend/src/`)
```
main.tsx  App.tsx  index.css
api/        client.ts  ws.ts
store/      useWorkspace.ts  useAgents.ts   (zustand)
canvas/     Canvas.tsx  nodeTypes.ts  edgeTypes.ts
            nodes/ PaperNode ClaimNode ExperimentNode ScarNode SuccessNode NoteNode DatasetNode CodeNode
            edges/ EvidenceEdge
panels/     WhyPanel AgentFeed ControlBar BranchDiff Timeline Leaderboard BudgetPanel
views/      GraphView TopicView ListView CityView(optional, lazy)
components/ ConfidenceMeter EvidenceChip SimulatedTag EmptyState Spinner
```

## Frontend standards
- TypeScript, functional components, hooks. No class components.
- Server state through `api/client.ts`; UI state in zustand. Do not duplicate server data in many places.
- Register `nodeTypes` and `edgeTypes` OUTSIDE components (or memoize) to avoid React Flow re-render loops.
- Every async UI has loading, empty and error states.
- No `any` unless commented with the reason.

## Order of building a feature
1. Write the model/schema and a failing test.
2. Implement service and route, make the test pass.
3. Add the frontend client function and store action.
4. Build the UI piece.
5. Click through it once. Log it in `PROGRESS_LOG.md`.

## Testing
- Backend: pytest. Unit-test validators, scoring, autopsy classifier, branching and diff; these carry the demo.
- LLM-dependent code: test with recorded fixtures from `production_artifacts/fixtures/`. Tests must pass offline.
- Frontend: a smoke test is enough (renders, nodes appear). Do not spend time on exhaustive UI tests.

## Do not
- Add dependencies not in `tech_stack.md`
- Hide a failure with a silent try/except. Log it and surface it
- Leave TODOs that break the demo path
