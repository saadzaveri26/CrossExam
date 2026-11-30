# CrossExam: Agent Rules

## Project in one line
CrossExam is a visual research workspace (React Flow canvas) where a small team of transparent AI agents cross-examines papers (Skeptic), learns from failed experiments (Failure Autopsy) and branches research like code (Branch and Diff). Built for NavUtkarsh x Leo Hackathon 2026, Problem Statement 03: ResearchGraph.

## Read these first, in this order, every session
1. `.agents/agents.md` (this file)
2. `Technical_Specification.md` (what to build)
3. `tech_stack.md` (pinned versions, the only allowed versions)
4. `PROGRESS_LOG.md` (what is done, what is next)

## Folder map
```
CrossExam/
  .agents/            skills/, workflows/startcycle.md, agents.md
  app_build/          ALL application code
    backend/          FastAPI, agents, services, SQLite
    frontend/         React + Vite + React Flow
    frontend_legacy/  Vanilla HTML/SVG prototype UI
    README.md
  docs/               proposal, comparison table, slide text, diagrams
  production_artifacts/  fixtures, cached LLM responses, audit reports, demo video notes
  scripts/            check_versions.ps1, seed_demo.py, helper scripts
  tests/              pytest tests (backend) and smoke tests
  .env  .gitignore  docker-compose.yml
  PROGRESS_LOG.md  README.md  tech_stack.md  Technical_Specification.md
```

## Skill routing
| If the task is about... | Read this skill first |
|---|---|
| Project background, judge Q&A, "explain this project" | `ask_crossexam_persona.md` |
| Creating folders, installing, env, Docker, versions | `setup_infra.md` |
| Writing any backend or frontend code | `generate_code.md` |
| Skeptic, Reader, Claim Extractor, Controller, scoring, validators | `build_agents.md` |
| Running experiments, Failure Autopsy, Branch and Diff | `build_replication_engine.md` |
| Canvas, nodes, Why panel, agent feed, views, optional 3D | `build_canvas.md` |
| Look and feel, colors, spacing, accessibility | `design_frontend.md` |
| Reviewing code before a commit or milestone | `audit_code.md` |
| Seed data, fallback video, slides, rehearsal | `demo_prep.md` |

Several can apply to one task. Read all that apply before writing code.

## Hard rules
1. **Versions:** use only versions in `tech_stack.md`. Never upgrade, downgrade or add a dependency without asking the user.
2. **Secrets:** never print, log, commit or paste `.env` values. Only edit `.env.example`.
3. **Location:** all app code goes in `app_build/`. Generated artifacts (fixtures, reports, notes) go in `production_artifacts/`.
4. **Small steps:** one task at a time, small diffs, run the tests before saying "done".
5. **Truth over shine:** every claim the Skeptic or Reader shows must pass the quote validator (the quote must exist in the source text). No validator pass means no claim node.
6. **Honest simulation:** if an agent step is simulated or replayed from cache, mark it `simulated: true` in the event log and show a small "simulated" tag in the UI. The brief allows simulation, hiding it is not allowed.
7. **Researcher stays in control:** any action that runs code or installs a package needs approval by default. Pause, approve, reject and redirect must always work.
8. **Windows first:** the user works in PowerShell on Windows. Give PowerShell commands, avoid Linux-only modules (for example `resource`), and use `pathlib` for paths.
9. **Ask when blocked:** if a decision changes scope, cost or versions, stop and ask one clear question instead of guessing.
10. **Log it:** after every finished task, add a short entry to `PROGRESS_LOG.md`.

## Definition of done (for any task)
- Code runs locally with the pinned versions
- Tests for the new logic pass (`pytest` from repo root)
- No hard-coded secrets, no unused dependencies
- UI has loading, empty and error states
- `PROGRESS_LOG.md` updated with what changed and what is next
