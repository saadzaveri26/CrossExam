---
name: audit_code
description: Use to review CrossExam code before commits, at the end of each phase, and before the demo. Checks security, correctness, dependency drift, performance, UX states and demo readiness, then writes a short report. Triggers on "audit", "review", "check my code", "before commit", "is this ready".
---

# Audit Code

Run sections 1 to 3 on every task (quick). Run all sections at the end of a phase and write a report.

## 1. Security and safety
- [ ] No secrets in code, logs or git history; `.env` is ignored; `.env.example` has no values
- [ ] Sandbox: experiment code only runs via `sandbox.py`, after approval, with timeout, in its own folder and venv
- [ ] File uploads: size limit, extension allow-list, sanitized names, no path traversal (`..`)
- [ ] CORS limited to the frontend origin
- [ ] No `eval`/`exec` of user or LLM text; no shell strings built from user input (use argument lists)
- [ ] LLM outputs are parsed and validated, never executed directly

## 2. Correctness and trust
- [ ] Every claim and evidence edge passes the quote validator
- [ ] Simulated steps are tagged in events and UI
- [ ] Confidence and evidence formulas match `build_agents.md`; Why panel shows the same numbers as the database
- [ ] Autopsy only applies fixes from the registry; retries capped at 2
- [ ] Branch diff numbers equal stored run metrics

## 3. Tests and basics
- [ ] `pytest` passes offline
- [ ] New logic has tests (validators, scoring, autopsy, branching are mandatory)
- [ ] No unused imports/files; no dead feature flags
- [ ] Errors are shown to the user, not swallowed

## 4. Dependency check (end of phase)
```
cd app_build\backend ; .\.venv\Scripts\Activate.ps1 ; pip check ; pip list --outdated
cd ..\frontend ; npm ls --depth=0 ; npm audit
```
- [ ] Installed versions match `tech_stack.md` (no silent upgrades)
- [ ] `requirements.lock.txt` and `package-lock.json` are committed
- [ ] `npm audit` high/critical issues reviewed. Fix only if the fix stays inside the pinned ranges; otherwise ask the user

## 5. Performance (laptop CPU)
- [ ] Embedding model loaded once; encodes are batched
- [ ] Heavy work not on the event loop
- [ ] Canvas stays smooth with 100+ nodes (memoized nodes, stable `nodeTypes`)
- [ ] LLM calls cached; demo path works with zero network

## 6. UX and demo readiness
- [ ] Loading, empty and error states exist for each panel
- [ ] Pause, approve and reject work during a live run
- [ ] Demo path (see `demo_prep.md`) runs twice in a row without manual fixes
- [ ] Fresh clone setup works from `README.md` only

## Report format
Save to `production_artifacts/audit_<yyyy-mm-dd>.md`:
```
# Audit <date> (phase <n>)
## Blockers (fix now)
## Should fix
## Nice to have
## Passed checks
```
Each finding: file, what is wrong, suggested fix, severity.
