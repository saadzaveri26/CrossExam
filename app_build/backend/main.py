import asyncio, collections, hmac, json, os, re, threading, time, urllib.request, xml.etree.ElementTree as ET
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, UploadFile, File, Form, HTTPException, Request, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import db, agents, runner

clients, loop = set(), None
DEMO_MODE = os.environ.get("DEMO_MODE", "false").lower() in ("1", "true", "yes")
_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, collections.deque] = collections.defaultdict(collections.deque)
RATE_LIMIT_MAX = int(os.environ.get("RATE_LIMIT_MAX", "20"))
RATE_LIMIT_WINDOW = int(os.environ.get("RATE_LIMIT_WINDOW", "60"))

def _rate_limit(request: Request):
    ip = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip() or (request.client.host if request.client else "local")
    now = time.time()
    with _RATE_LOCK:
        q = _RATE_BUCKETS[ip]
        while q and now - q[0] > RATE_LIMIT_WINDOW:
            q.popleft()
        if len(q) >= RATE_LIMIT_MAX:
            raise HTTPException(429, "Rate limit exceeded. Please wait a minute before trying again.")
        q.append(now)

def seed_demo_if_empty():
    if db.one("SELECT 1 FROM workspaces LIMIT 1"):
        return None
    ws = db.create_workspace("CrossExam Demo")
    br_id = db.main_branch(ws)
    for t, x in DEMO:
        agents.ingest_pipeline(ws, br_id, t, x)
    return ws

def broadcast(ev):
    if loop: asyncio.run_coroutine_threadsafe(_send(ev), loop)
async def _send(ev):
    for c in list(clients):
        try: await c.send_json(ev)
        except Exception: clients.discard(c)

@asynccontextmanager
async def lifespan(app):
    global loop
    loop = asyncio.get_running_loop()
    agents.EMIT = broadcast
    if DEMO_MODE or not db.one("SELECT 1 FROM workspaces LIMIT 1"):
        seed_demo_if_empty()
    yield

app = FastAPI(title="CrossExam", lifespan=lifespan)

_cors_raw = os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bg = lambda fn, *a, **k: threading.Thread(target=fn, args=a, kwargs=k, daemon=True).start()
MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_PDF_TEXT = 20_000

class WS(BaseModel): name: str
class Paper(BaseModel): title: str = ""; text: str = ""; url: str = ""; branch: Optional[str] = None
class NodeIn(BaseModel): type: str = "note"; title: str; link: str = ""; preview: str = ""; tags: str = ""; note: str = ""; branch: Optional[str] = None
class EdgeIn(BaseModel): source: str; target: str; relation: str = "related"; reason: str = ""; branch: Optional[str] = None
class EdgePatch(BaseModel): status: Optional[str] = None; relation: Optional[str] = None
class Rep(BaseModel): claim_id: str; overrides: dict = {}; demo_fault: bool = True; branch: Optional[str] = None
class BranchIn(BaseModel): name: str; overrides: dict = {}; parent: Optional[str] = None; demo_fault: bool = False
class Override(BaseModel): confidence: Optional[float] = None
class Pos(BaseModel): x: float; y: float
class RedirectIn(BaseModel): instruction: str

def br(ws, b): return b or db.main_branch(ws)

@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept(); clients.add(ws)
    try:
        while True: await ws.receive_text()
    except WebSocketDisconnect: clients.discard(ws)

# ---- health & config ----
@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/api/config")
def app_config():
    return {
        "demo_mode": DEMO_MODE,
        "simulation_cache": os.environ.get("ENABLE_SIMULATION_CACHE", "true").lower() in ("1", "true", "yes"),
    }

# ---- workspaces ----
@app.get("/api/workspaces")
def list_ws(): return db.rows("SELECT * FROM workspaces ORDER BY created DESC")
@app.post("/api/workspaces")
def new_ws(b: WS): return {"id": db.create_workspace(b.name)}
@app.get("/api/workspaces/{ws}/graph")
def graph(ws: str, branch: Optional[str] = None):
    b = br(ws, branch); nodes = db.rows("SELECT * FROM nodes WHERE branch_id=?", (b,))
    for n in nodes:
        n["metadata"] = json.loads(n["metadata"] or "{}"); n["metadata"].pop("text", None); n["metadata"].pop("log", None)
    return {"nodes": nodes, "edges": db.rows("SELECT * FROM edges WHERE branch_id=?", (b,)),
            "branches": db.rows("SELECT id,name,parent_id,config,COALESCE(status,'active') status FROM branches WHERE workspace_id=? AND COALESCE(status,'active')!='discarded'", (ws,)), "branch": b}

# ---- ingestion ----
def fetch_arxiv(url):
    m = re.search(r"(\d{4}\.\d{4,5})", url)
    if not m: raise HTTPException(400, "Could not find an arXiv id in the URL")
    root = ET.fromstring(urllib.request.urlopen(f"http://export.arxiv.org/api/query?id_list={m.group(1)}", timeout=15).read())
    e = root.find("{http://www.w3.org/2005/Atom}entry")
    return " ".join(e.find("{http://www.w3.org/2005/Atom}title").text.split()), " ".join(e.find("{http://www.w3.org/2005/Atom}summary").text.split())

def extract_pdf_text(data, filename):
    import fitz
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Upload a PDF file")
    if len(data) > MAX_PDF_BYTES:
        raise HTTPException(413, "PDF must be 10 MB or smaller")
    if not data.startswith(b"%PDF-"):
        raise HTTPException(400, "The uploaded file is not a valid PDF")
    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except fitz.FileDataError as exc:
        raise HTTPException(400, "The uploaded PDF could not be opened") from exc
    try:
        text = " ".join(page.get_text() for page in doc)[:MAX_PDF_TEXT]
    finally:
        doc.close()
    if not text.strip():
        raise HTTPException(400, "No readable text found in the PDF")
    return text

@app.post("/api/workspaces/{ws}/papers")
def add_paper(ws: str, p: Paper, request: Request):
    _rate_limit(request)
    title, text = p.title, p.text
    if p.url and not text: title, text = fetch_arxiv(p.url)
    if not text: raise HTTPException(400, "Provide text or an arXiv url")
    bg(agents.ingest_pipeline, ws, br(ws, p.branch), title or "Untitled paper", text, p.url); return {"ok": True}
@app.post("/api/workspaces/{ws}/upload")
async def upload_pdf(ws: str, request: Request, file: UploadFile = File(...), branch: Optional[str] = Form(None)):
    _rate_limit(request)
    if not db.one("SELECT 1 FROM workspaces WHERE id=?", (ws,)):
        raise HTTPException(404, "Workspace not found")
    branch_id = br(ws, branch)
    if not db.one("SELECT 1 FROM branches WHERE id=? AND workspace_id=?", (branch_id, ws)):
        raise HTTPException(404, "Branch not found")
    raw_name = file.filename or ""
    if ".." in raw_name or "/" in raw_name or "\\" in raw_name:
        raw_name = os.path.basename(raw_name)
    filename = re.sub(r"[^A-Za-z0-9._-]", "_", raw_name)
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Upload a PDF file")
    data = await file.read(MAX_PDF_BYTES + 1)
    text = extract_pdf_text(data, filename)
    bg(agents.ingest_pipeline, ws, branch_id, filename, text)
    return {"ok": True}

# ---- nodes / edges ----
@app.post("/api/workspaces/{ws}/nodes")
def add_node(ws: str, n: NodeIn):
    b = br(ws, n.branch); nid = db.add_node(ws, b, n.type, n.title, n.link, n.preview, {"text": n.preview}, n.tags, n.note)
    bg(lambda: (agents.cluster(ws, b), [agents.skeptic(ws, b, c["id"]) for c in db.rows("SELECT id FROM nodes WHERE branch_id=? AND type='claim'", (b,))])); return {"id": nid}
@app.patch("/api/nodes/{nid}")
def patch_node(nid: str, body: dict):
    for k in ("title", "preview", "tags", "link", "note"):
        if k in body: db.run(f"UPDATE nodes SET {k}=? WHERE id=?", (body[k], nid))
    if "meta" in body: db.set_meta(nid, **body["meta"])
    return {"ok": True}
@app.patch("/api/nodes/{nid}/position")
def move_node(nid: str, p: Pos):
    if not db.one("SELECT 1 FROM nodes WHERE id=?", (nid,)): raise HTTPException(404, "Node not found")
    db.run("UPDATE nodes SET x=?, y=? WHERE id=?", (p.x, p.y, nid)); return {"ok": True, "id": nid, "x": p.x, "y": p.y}
@app.get("/api/nodes/{nid}/why")
def node_why(nid: str):
    res = agents.why(nid)
    if res is None: raise HTTPException(404, "Node not found")
    return res
@app.delete("/api/nodes/{nid}")
def del_node(nid: str):
    db.run("DELETE FROM edges WHERE source=? OR target=?", (nid, nid)); db.run("DELETE FROM nodes WHERE id=?", (nid,)); return {"ok": True}
@app.post("/api/workspaces/{ws}/edges")
def add_edge(ws: str, e: EdgeIn): return {"id": db.add_edge(ws, br(ws, e.branch), e.source, e.target, e.relation, e.reason)}
@app.patch("/api/edges/{eid}")
def patch_edge(eid: str, p: EdgePatch):
    if p.status: db.run("UPDATE edges SET status=? WHERE id=?", (p.status, eid))
    if p.relation: db.run("UPDATE edges SET relation=? WHERE id=?", (p.relation, eid))
    e = db.one("SELECT * FROM edges WHERE id=?", (eid,))
    for t in (e["target"], e["source"]):
        n = db.get_node(t)
        if n and n["type"] == "claim": agents.recompute(e["workspace_id"], e["branch_id"], t)
    return {"ok": True}
@app.post("/api/nodes/{nid}/override")
def override(nid: str, o: Override):
    if o.confidence is None:
        n = db.get_node(nid); n["metadata"].pop("override", None); db.run("UPDATE nodes SET metadata=? WHERE id=?", (json.dumps(n["metadata"]), nid))
        agents.recompute(n["workspace_id"], n["branch_id"], nid)
    else: db.set_meta(nid, override=o.confidence, confidence=o.confidence)
    return {"ok": True}

# ---- experiments, branches, diff ----
@app.post("/api/workspaces/{ws}/replicate")
def replicate(ws: str, r: Rep, request: Request):
    _rate_limit(request)
    try:
        clean_overrides = runner.validate_overrides(r.overrides)
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc))
    bg(agents.replicate, ws, br(ws, r.branch), r.claim_id, clean_overrides, r.demo_fault)
    return {"ok": True}
@app.post("/api/workspaces/{ws}/branches")
def branch(ws: str, b: BranchIn, request: Request):
    _rate_limit(request)
    try:
        clean_overrides = runner.validate_overrides(b.overrides)
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc))
    bg(agents.branch_rerun, ws, b.parent or db.main_branch(ws), b.name, clean_overrides, b.demo_fault)
    return {"ok": True}
@app.get("/api/workspaces/{ws}/diff")
def diff(ws: str, a: str, b: str): return agents.diff(ws, a, b)
@app.post("/api/branches/{bid}/merge")
def merge_branch(bid: str):
    res = agents.merge_branch(bid)
    if res is None: raise HTTPException(404, "Branch not found")
    if "error" in res: raise HTTPException(400, res["error"])
    return res
@app.post("/api/branches/{bid}/discard")
def discard_branch(bid: str):
    res = agents.discard_branch(bid)
    if res is None: raise HTTPException(404, "Branch not found")
    if "error" in res: raise HTTPException(400, res["error"])
    return res

# ---- control panel ----
@app.get("/api/events")
def query_events(workspace: str, branch: Optional[str] = None, limit: int = 200):
    sql = "SELECT * FROM events WHERE workspace_id=?" + (" AND branch_id=?" if branch else "") + " ORDER BY id DESC LIMIT ?"
    args = (workspace, branch, limit) if branch else (workspace, limit)
    out = db.rows(sql, args)[::-1]
    for e in out: e["simulated"] = bool(e.get("simulated"))
    return out
@app.get("/api/workspaces/{ws}/events")
def events(ws: str, limit: int = 200):
    out = db.rows("SELECT * FROM events WHERE workspace_id=? ORDER BY id DESC LIMIT ?", (ws, limit))[::-1]
    for e in out: e["simulated"] = bool(e.get("simulated"))
    return out
@app.post("/api/approvals/{aid}/redirect")
def redirect_approval(aid: str, r: RedirectIn):
    if not agents.redirect(aid, r.instruction): raise HTTPException(404, "Approval not found")
    return {"ok": True, "instruction": r.instruction}
@app.post("/api/approvals/{aid}/{decision}")
def approve(aid: str, decision: str): return {"ok": agents.decide(aid, decision == "approve")}
@app.get("/api/agents/budget")
def agents_budget(): return agents.budget()
@app.post("/api/pause")
def pause(): agents.RUNNING.clear(); return {"paused": True}
@app.post("/api/resume")
def resume(): agents.RUNNING.set(); return {"paused": False}
@app.get("/api/status")
def status():
    return {"paused": not agents.RUNNING.is_set(), "pending": len(agents.APPROVALS), "agents": agents.leaderboard(),
            "scars": db.one("SELECT COUNT(*) n FROM scars")["n"], "memory_hits": db.one("SELECT COUNT(*) n FROM events WHERE action LIKE 'Memory hit%'")["n"]}
@app.get("/api/leaderboard")
def lb(): return agents.leaderboard()

# ---- search + export + demo ----
@app.get("/api/workspaces/{ws}/search")
def search(ws: str, q: str, branch: Optional[str] = None):
    ns = db.rows("SELECT id,title,preview,tags,metadata FROM nodes WHERE branch_id=?", (br(ws, branch),))
    if not ns or not q.strip(): return []
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    docs = [f"{n['title']} {n['preview']} {n['tags']}" for n in ns]
    vec = TfidfVectorizer(stop_words="english").fit(docs + [q]); s = cosine_similarity(vec.transform([q]), vec.transform(docs))[0]
    return [{"id": n["id"], "title": n["title"], "score": float(x)} for n, x in sorted(zip(ns, s), key=lambda t: -t[1]) if x > 0.02 or q.lower() in n["title"].lower()][:8]

@app.get("/api/workspaces/{ws}/export.md", response_class=PlainTextResponse)
def export(ws: str, branch: Optional[str] = None):
    b = br(ws, branch); g = graph(ws, b); name = db.one("SELECT name FROM workspaces WHERE id=?", (ws,))["name"]
    T = {n["id"]: n for n in g["nodes"]}; md = [f"# Literature map: {name}\n"]
    for t, h in (("paper", "Papers"), ("claim", "Claims and evidence"), ("scar", "Failure scars"), ("success", "Successful runs"), ("note", "Notes")):
        items = [n for n in g["nodes"] if n["type"] == t]
        if not items: continue
        md.append(f"\n## {h}\n")
        for n in items:
            md.append(f"- **{n['title']}**" + (f" (confidence {n['metadata'].get('confidence')})" if t == "claim" else "") + (f": {n['preview'][:200]}" if t != "claim" else ""))
            if t == "claim":
                for e in g["edges"]:
                    if e["target"] == n["id"] and e["relation"] in ("supports", "contradicts") and e["status"] != "rejected":
                        md.append(f"  - {e['relation']} ← {T[e['source']]['title']}: {e['reason']}")
    return "\n".join(md)

DEMO = [("Fast Digit Classifier", "We study linear classifiers on the digits dataset. Our SGD logistic regression achieves 96% accuracy on digits with learning rate 0.01. The method is cheap and trains in seconds on a CPU. We argue small linear models are strong baselines."),
        ("Baseline Study of Small Models", "A replication study of linear models on the digits dataset. We find SGD logistic regression reaches only 88% accuracy on digits under the same settings. Results vary strongly with the random seed.")]
@app.post("/api/workspaces/{ws}/demo")
def demo(ws: str):
    def go():
        for t, x in DEMO: agents.ingest_pipeline(ws, db.main_branch(ws), t, x)
    bg(go); return {"ok": True}

@app.post("/api/demo/reset")
def reset_demo(x_demo_admin_token: Optional[str] = Header(default=None)):
    expected = os.environ.get("DEMO_ADMIN_TOKEN", "").strip()
    if not expected:
        raise HTTPException(403, "Demo reset is disabled (DEMO_ADMIN_TOKEN is not configured)")
    if not x_demo_admin_token or not hmac.compare_digest(x_demo_admin_token.strip(), expected):
        raise HTTPException(403, "Invalid DEMO_ADMIN_TOKEN")
    db.clear_all()
    ws = seed_demo_if_empty()
    return {"ok": True, "workspace_id": ws}

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_LEGACY_DIR = os.path.join(_BASE_DIR, "..", "frontend_legacy")
if os.path.isdir(_LEGACY_DIR):
    app.mount("/legacy", StaticFiles(directory=_LEGACY_DIR, html=True), name="legacy_ui")

_STATIC_DIR = os.environ.get("STATIC_DIR") or (
    "/app/static" if os.path.isdir("/app/static") else os.path.join(_BASE_DIR, "..", "frontend", "dist")
)
if os.path.isdir(_STATIC_DIR):
    _ASSETS_DIR = os.path.join(_STATIC_DIR, "assets")
    if os.path.isdir(_ASSETS_DIR):
        app.mount("/assets", StaticFiles(directory=_ASSETS_DIR), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        if full_path.startswith(("api/", "ws", "health", "docs", "openapi.json", "redoc")) or full_path == "api":
            raise HTTPException(404, "Not found")
        candidate = os.path.realpath(os.path.join(_STATIC_DIR, full_path))
        root_real = os.path.realpath(_STATIC_DIR)
        if full_path and candidate.startswith(root_real + os.sep) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_STATIC_DIR, "index.html"))
