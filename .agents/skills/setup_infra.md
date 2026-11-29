---
name: setup_infra
description: Use when creating the CrossExam project skeleton, installing dependencies, configuring env vars, Docker, git or fixing install/version problems. Triggers on "setup", "install", "scaffold", "venv", "Vite", "docker", "requirements", "versions".
---

# Setup Infra (Windows / PowerShell)

Source of truth for versions: `tech_stack.md`. Do not deviate.

## 1. Check tools
```
python --version     # 3.13.x
node --version       # 24.x
git --version
```
If Python is not 3.13, install 3.13 and use `py -3.13` below.

## 2. Folder skeleton (if missing)
Create exactly the structure in `.agents/agents.md`: `app_build/backend`, `app_build/frontend`, `docs`, `production_artifacts`, `scripts`, `tests`.

## 3. Git and ignores
`.gitignore` must include:
```
.env
.venv/
__pycache__/
*.pyc
node_modules/
dist/
*.db
*.sqlite3
production_artifacts/model_cache/
production_artifacts/runs/
.pytest_cache/
```
Commit `.env.example`, never `.env`.

## 4. Backend
```
cd app_build\backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
pip freeze > requirements.lock.txt
```
If activation is blocked: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` for that window only.

Create `app/main.py` with a `/health` route, then run:
```
fastapi dev app\main.py
```
Check http://127.0.0.1:8000/health and http://127.0.0.1:8000/docs.

## 5. Download the embedding model once (offline safety)
Set a local cache so the demo works without Wi-Fi:
```
$env:HF_HOME = "$PWD\..\..\production_artifacts\model_cache"
python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"
```
Add `HF_HOME` to `.env.example` and load it in `config.py` before importing sentence-transformers.

## 6. Frontend
Use the exact commands in `tech_stack.md` section 3. Then:
- `vite.config.ts`: add the `@tailwindcss/vite` plugin and the React plugin. Proxy `/api` and `/ws` to `http://127.0.0.1:8000`.
- `src/index.css`: first line `@import "tailwindcss";` (Tailwind 4: no `tailwind.config.js`, no PostCSS file).
- Import React Flow styles once: `import '@xyflow/react/dist/style.css'`.
- Commit `package-lock.json`.
```
npm run dev
```
Open http://localhost:5173 and confirm an empty React Flow canvas renders.

## 7. `.env.example` (no real values)
```
# LLM (choose one provider)
LLM_PROVIDER=gemini
GEMINI_API_KEY=
GROQ_API_KEY=
# App
DATABASE_URL=sqlite:///./crossexam.db
HF_HOME=../../production_artifacts/model_cache
CORS_ORIGINS=http://localhost:5173
ENABLE_SIMULATION_CACHE=true
# Optional
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
```

## 8. docker-compose.yml (optional, keep simple)
Two services (backend, frontend) for the final "clean machine" test only. Local dev does NOT need Docker. Do not put the experiment sandbox in Docker unless it already works without it (Docker-in-Docker wastes time).

## 9. Common problems
| Symptom | Fix |
|---|---|
| Huge download when installing sentence-transformers | You skipped installing the CPU torch wheel first. Create a fresh venv and follow step 4 in order |
| `ModuleNotFoundError` after install | Venv not activated. Check the prompt shows `(.venv)` |
| Port in use | `netstat -ano | findstr :8000` then stop the process, or change the port in the dev command |
| npm peer dependency warning with linter + TypeScript | Keep TypeScript at ~5.9, adjust linter packages to match. Do not upgrade TypeScript |
| CORS error in browser | Check `CORS_ORIGINS` and that the Vite proxy is set |
| Long path errors | Keep the repo near the drive root, for example `C:\MajorProject\CrossExam` |

## 10. Done when
- `/health` returns OK, empty canvas renders, `pytest` runs (even with 1 trivial test)
- `scripts/check_versions.ps1` has been run once and exact versions are noted in `tech_stack.md`
- A teammate can clone and run following only `README.md`
