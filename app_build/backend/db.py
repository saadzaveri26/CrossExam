import sqlite3, json, os, threading, time, uuid

def _resolve_db_path():
    if os.environ.get("CROSSEXAM_DB"):
        return os.environ["CROSSEXAM_DB"]
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url:
        if db_url.startswith("sqlite:///"):
            return db_url[len("sqlite:///"):]
        if db_url.startswith("sqlite://"):
            return db_url[len("sqlite://"):]
        return db_url
    if os.path.isdir("/data"):
        return "/data/crossexam.db"
    return "crossexam.db"

DB = _resolve_db_path()
if os.path.dirname(DB):
    os.makedirs(os.path.dirname(DB), exist_ok=True)
_lock = threading.RLock()
_c = sqlite3.connect(DB, check_same_thread=False)
_c.row_factory = sqlite3.Row
_c.executescript("""
CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,name TEXT,created REAL);
CREATE TABLE IF NOT EXISTS branches(id TEXT PRIMARY KEY,workspace_id TEXT,name TEXT,parent_id TEXT,config TEXT DEFAULT '{}',status TEXT DEFAULT 'active',created REAL);
CREATE TABLE IF NOT EXISTS nodes(id TEXT PRIMARY KEY,workspace_id TEXT,branch_id TEXT,type TEXT,title TEXT,link TEXT,preview TEXT,metadata TEXT DEFAULT '{}',tags TEXT DEFAULT '',note TEXT DEFAULT '',x REAL,y REAL,created REAL);
CREATE TABLE IF NOT EXISTS edges(id TEXT PRIMARY KEY,workspace_id TEXT,branch_id TEXT,source TEXT,target TEXT,relation TEXT,reason TEXT,confidence REAL,status TEXT DEFAULT 'accepted',created REAL);
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,workspace_id TEXT,branch_id TEXT,claim_id TEXT,experiment_id TEXT,config TEXT,env TEXT,status TEXT,metrics TEXT,log TEXT,secs REAL,created REAL);
CREATE TABLE IF NOT EXISTS scars(id TEXT PRIMARY KEY,workspace_id TEXT,run_id TEXT,node_id TEXT,root_cause TEXT,fix TEXT,time_lost REAL,created REAL);
CREATE TABLE IF NOT EXISTS agent_scores(id INTEGER PRIMARY KEY AUTOINCREMENT,agent TEXT,task_type TEXT,reward REAL,cost REAL,created REAL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,workspace_id TEXT,branch_id TEXT,agent TEXT,action TEXT,status TEXT,detail TEXT,approval_id TEXT,simulated INTEGER DEFAULT 0,ts REAL);
""")

def _migrate():
    alters = [
        ("branches", "status", "TEXT DEFAULT 'active'"),
        ("nodes", "note", "TEXT DEFAULT ''"),
        ("nodes", "x", "REAL"),
        ("nodes", "y", "REAL"),
        ("events", "simulated", "INTEGER DEFAULT 0"),
    ]
    for tbl, col, decl in alters:
        cols = {r["name"] for r in _c.execute(f"PRAGMA table_info({tbl})").fetchall()}
        if col not in cols:
            _c.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} {decl}")
    _c.commit()

    # --- Data repair: fix rows written with positional INSERT mismatch ---
    # Nodes: if `created` is empty string and `y` looks like a unix timestamp,
    # the columns were shifted.  Move y -> created, clear x and y.
    _c.execute("""
        UPDATE nodes
        SET created = y, x = NULL, y = NULL, note = COALESCE(note, '')
        WHERE (created IS NULL OR created = '' OR typeof(created) = 'text')
          AND y IS NOT NULL AND typeof(y) = 'real' AND y > 1700000000
    """)
    # Branches: if `created` holds the status string and `status` holds the
    # timestamp, swap them back.
    _c.execute("""
        UPDATE branches
        SET created = CAST(status AS REAL), status = created
        WHERE typeof(status) = 'text' AND status GLOB '[0-9]*'
          AND typeof(created) = 'text' AND created IN ('active','merged','discarded')
    """)
    _c.commit()

_migrate()

def uid(p=""): return p + uuid.uuid4().hex[:8]
def run(sql, a=()):
    with _lock:
        cur = _c.execute(sql, a); _c.commit(); return cur
def rows(sql, a=()):
    with _lock: return [dict(r) for r in _c.execute(sql, a).fetchall()]
def one(sql, a=()):
    r = rows(sql, a); return r[0] if r else None

def main_branch(ws): return f"{ws}-main"
def create_workspace(name):
    ws = uid("ws_"); run("INSERT INTO workspaces(id,name,created) VALUES(?,?,?)", (ws, name, time.time()))
    run("INSERT INTO branches(id,workspace_id,name,parent_id,config,status,created) VALUES(?,?,?,?,?,?,?)", (main_branch(ws), ws, "main", None, "{}", "active", time.time()))
    return ws

def add_node(ws, br, type, title, link="", preview="", meta=None, tags="", note="", x=None, y=None):
    nid = uid("n_")
    run("INSERT INTO nodes(id,workspace_id,branch_id,type,title,link,preview,metadata,tags,note,x,y,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (nid, ws, br, type, title, link, preview, json.dumps(meta or {}), tags, note, x, y, time.time()))
    return nid
def get_node(nid):
    n = one("SELECT * FROM nodes WHERE id=?", (nid,))
    if n: n["metadata"] = json.loads(n["metadata"] or "{}")
    return n
def set_meta(nid, **kw):
    n = get_node(nid); n["metadata"].update(kw)
    run("UPDATE nodes SET metadata=? WHERE id=?", (json.dumps(n["metadata"]), nid))
def add_edge(ws, br, s, t, rel, reason="", conf=1.0, status="accepted"):
    eid = uid("e_")
    run("INSERT INTO edges(id,workspace_id,branch_id,source,target,relation,reason,confidence,status,created) VALUES(?,?,?,?,?,?,?,?,?,?)",
        (eid, ws, br, s, t, rel, reason, conf, status, time.time()))
    return eid
def edge_exists(br, a, b):
    return bool(one("SELECT 1 x FROM edges WHERE branch_id=? AND ((source=? AND target=?) OR (source=? AND target=?))", (br, a, b, b, a)))
def log_event(ws, br, agent, action, status="done", detail="", approval_id=None, simulated=False):
    cur = run("INSERT INTO events(workspace_id,branch_id,agent,action,status,detail,approval_id,simulated,ts) VALUES(?,?,?,?,?,?,?,?,?)",
              (ws, br, agent, action, status, detail, approval_id, int(bool(simulated)), time.time()))
    ev = one("SELECT * FROM events WHERE id=?", (cur.lastrowid,))
    if ev is not None: ev["simulated"] = bool(ev.get("simulated"))
    return ev

def clear_all():
    with _lock:
        for tbl in ("events", "agent_scores", "scars", "runs", "edges", "nodes", "branches", "workspaces"):
            _c.execute(f"DELETE FROM {tbl}")
        _c.commit()
