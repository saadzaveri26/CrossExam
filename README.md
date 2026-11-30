# CrossExam (prototype)
Run:
    cd app_build/backend && python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    fastapi run main.py          # or: uvicorn main:app --reload
Open http://127.0.0.1:8000  ->  New workspace -> "Load demo" -> select a claim -> "Replicate".
Optional env: AUTO_APPROVE=1 (skip approval prompts), GEMINI_API_KEY (LLM explanations), CROSSEXAM_DB (db path).
API docs: http://127.0.0.1:8000/docs
