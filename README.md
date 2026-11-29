# CrossExam

Other tools summarize papers. CrossExam cross-examines them.

NavUtkarsh x Leo Hackathon 2026, Problem Statement 03 (ResearchGraph).

## Quick start (Windows, PowerShell)
See `.agents/skills/setup_infra.md` for the full steps and `tech_stack.md` for pinned versions.

```
# backend
cd app_build\backend
py -3.13 -m venv .venv ; .\.venv\Scripts\Activate.ps1
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
fastapi dev app\main.py

# frontend (new terminal)
cd app_build\frontend
npm install
npm run dev
```

Backend: http://127.0.0.1:8000  |  Frontend: http://localhost:5173
