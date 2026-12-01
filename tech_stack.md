# CrossExam: Tech Stack (pinned versions)

**Last checked:** 2026-11-29
**Rule for every agent and teammate:** only use the versions in this file. Do not run `npm update`, `npm install <pkg>@latest` or `pip install -U` on anything listed here. If a change is needed, ask first and update this file in the same commit.

Status column:
- **Verified**: version confirmed from the project's own release page or registry on the check date.
- **Range**: safe major/minor line, but the exact patch was not confirmed. Run `scripts/check_versions.ps1` once, then pin the exact result in the lockfile.

---

## 1. Runtimes

| Tool | Version | Status | Why |
|---|---|---|---|
| Python | 3.13.x (latest patch) | Range | Best wheel coverage for PyTorch, scikit-learn and PyMuPDF on Windows. 3.14 exists but ML wheels can lag, so avoid it for the hackathon |
| Node.js | 24.x LTS (latest patch) | Range | Current LTS line; Vite 8 and React 19 work cleanly on it |
| SQLite | bundled with Python | Verified | Zero setup |

## 2. Backend (Python)

| Package | Pin | Status | Notes |
|---|---|---|---|
| fastapi[standard] | `>=0.163.0,<0.164` | Verified (0.163.0, 2026-11-14) | FastAPI is 0.x, so minor versions can contain breaking changes. Hold the minor. `[standard]` already brings uvicorn, fastapi-cli and pydantic v2, so do not pin those separately |
| sqlalchemy | `>=2.0,<2.1` | Range | Use 2.0-style (`Mapped`, `select()`) only |
| sentence-transformers | `>=6.3.0,<7` | Verified (6.3.0, 2026-11-11) | Needs Python 3.10+, PyTorch 2.2+ and transformers 5+. Let pip resolve transformers |
| torch (CPU build) | latest CPU wheel from the PyTorch CPU index | Range | Install BEFORE sentence-transformers to avoid a huge CUDA download |
| scikit-learn | `>=1.8.0,<1.9` | Verified (1.8.0) | Clustering and simple scoring |
| numpy | `>=2.0,<3` | Range | Let the resolver choose inside this range |
| networkx | `>=3.4,<4` | Range | Graph analysis for gap finding |
| pymupdf | `>=1.26,<2` | Range | PDF text and page extraction. Confirm exact latest with the check script |
| python-telegram-bot | `>=22,<23` | Range | Optional monitoring bot. Confirm major with the check script before installing |
| httpx | `>=0.28,<1` | Range | arXiv and LLM HTTP calls |
| python-dotenv | `>=1.0,<2` | Range | Load `.env` |
| pytest | `>=8` | Range | Tests |
| LLM SDK | `google-genai` (Gemini) OR `groq` | Decide | Pick ONE provider, then pin its exact version |

`app_build/backend/requirements.txt`:

```
fastapi[standard]>=0.163.0,<0.164
sqlalchemy>=2.0,<2.1
sentence-transformers>=6.3.0,<7
scikit-learn>=1.8.0,<1.9
numpy>=2.0,<3
networkx>=3.4,<4
pymupdf>=1.26,<2
httpx>=0.28,<1
python-dotenv>=1.0,<2
pytest>=8
# python-telegram-bot>=22,<23   # enable when building the Telegram step
# google-genai   or   groq       # pick one, then pin
```

## 3. Frontend (Node)

| Package | Pin | Status | Notes |
|---|---|---|---|
| react, react-dom | `^19.2` | Range | React 19 line. Required by React Three Fiber v9 if you add the 3D view |
| vite | `^8.2.6` | Verified (8.2.6 seen, patched for a dev-server security advisory) | Vite 8 uses the Rolldown bundler. Do not use 7 or older for new work |
| @vitejs/plugin-react | `^6.2.1` | Range | Must match Vite 8 |
| @xyflow/react | `^12.11` | Verified (12.11+ seen) | Package name is `@xyflow/react`, NOT `reactflow` (old v11). Import CSS from `@xyflow/react/dist/style.css` |
| tailwindcss + @tailwindcss/vite | `^4.3` | Verified (4.3) | v4 is CSS-first: `@import "tailwindcss";` in the CSS file. No `tailwind.config.js`, no PostCSS config needed with the Vite plugin |
| zustand | `^5` | Range | Small global state for the canvas |
| typescript | `~5.9` | Range | Deliberate choice: TypeScript 7 (native compiler) is brand new and may not match every plugin and linter yet. Revisit after the hackathon |
| lucide-react | latest major at install | Range | Icons. Lock via package-lock.json |
| three, @react-three/fiber, @react-three/drei | `three` `0.187.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9` (plus `@types/three` `0.187.0`) | Verified (2026-11-30) | OPTIONAL, only for the 3D Research City. R3F 9.x pairs with React 19. Installed after Phases 1–7 |

Install commands (PowerShell, from `app_build`):

```
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install react@^19.2 react-dom@^19.2 @xyflow/react@^12.11 zustand@^5 lucide-react
npm install -D vite@^8.2.6 @vitejs/plugin-react@^6.2.1 tailwindcss@^4.3 @tailwindcss/vite@^4.3 typescript@~5.9
```

If npm prints peer-dependency warnings about the linter and TypeScript, align the linter packages to the TypeScript 5.9 line instead of upgrading TypeScript.

## 4. Services and free tiers

| Item | Choice | Notes |
|---|---|---|
| LLM | Gemini or Groq free tier | Cache every response in SQLite so demos work offline |
| Embedding model | `sentence-transformers/all-MiniLM-L6-v2` | Small and CPU-friendly. Download once before the demo (see `setup_infra.md`) |
| Hosting | Local laptop or AWS Lightsail VM | `Dockerfile` + `docker-compose.yml` + `Caddyfile` (2 GB Lightsail Ubuntu 24.04 + automatic HTTPS; see `DEPLOY.md`) |

## 5. Version-change policy

1. Dependency versions are frozen once Phase 1 starts.
2. A security fix is the only reason to bump during the build, and it must be logged in `PROGRESS_LOG.md`.
3. Lockfiles (`package-lock.json`, and `pip freeze > requirements.lock.txt`) are committed.
4. Before the final demo, do a clean install on a second machine or a fresh folder to prove it works.
