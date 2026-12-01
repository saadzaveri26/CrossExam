# CrossExam (prototype)
Run locally:
    cd app_build/backend && python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    fastapi run main.py          # or: uvicorn main:app --reload
Open http://127.0.0.1:8000  ->  New workspace -> "Load demo" -> select a claim -> "Replicate".
Optional env: `AUTO_APPROVE=1`, `GEMINI_API_KEY` or `GROQ_API_KEY`, `DEMO_MODE=true`, `DEMO_ADMIN_TOKEN`, `CORS_ORIGINS`, `DATABASE_URL` / `CROSSEXAM_DB`, `ENABLE_SIMULATION_CACHE=true`, `PORT=10000`.
API docs: http://127.0.0.1:8000/docs

Deploy on AWS Lightsail with Docker Compose + Caddy (automatic HTTPS): see `DEPLOY.md`, `Dockerfile`, `docker-compose.yml`, and `Caddyfile`.
