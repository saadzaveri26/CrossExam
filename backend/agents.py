"""Agent team: Controller, Reader, ClaimExtractor, Skeptic, Replicator, Autopsy, Explainer.
Every agent action is emitted as an event, can be paused, and risky ones need approval."""
import re, json, os, threading, difflib, time, urllib.request
import numpy as np
import db, runner
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.cluster import KMeans

EMIT = lambda ev: None                 # set by main.py (WebSocket broadcast)
RUNNING = threading.Event(); RUNNING.set()   # cleared = paused
APPROVALS = {}
AUTO_APPROVE = os.environ.get("AUTO_APPROVE") == "1"
PLANS = {"ingest": ["Reader", "ClaimExtractor", "Skeptic"], "replicate": ["Replicator", "Autopsy"], "branch": ["Replicator", "Explainer"]}
NEG = re.compile(r"\b(fails? to|does not|do not|did not|unable|no improvement|worse|cannot|not reproduc|inconsistent|degrad)", re.I)
PCT = re.compile(r"(\d+(?:\.\d+)?)\s*%")

def emit(ws, br, agent, action, status="done", detail="", approval_id=None):
    ev = db.log_event(ws, br, agent, action, status, detail, approval_id); EMIT(ev); return ev
def checkpoint(): RUNNING.wait()
def reward(agent, task, r, cost=0.0):
    db.run("INSERT INTO agent_scores(agent,task_type,reward,cost,created) VALUES(?,?,?,?,?)", (agent, task, r, cost, time.time()))

def ask_approval(ws, br, agent, action, detail):
    if AUTO_APPROVE: return True
    aid = db.uid("ap_"); ev = threading.Event(); APPROVALS[aid] = {"event": ev, "ok": False}
    emit(ws, br, agent, action, "pending", detail, aid)
    ev.wait(900); ok = APPROVALS.pop(aid, {}).get("ok", False)
    return ok
def decide(aid, ok):
    a = APPROVALS.get(aid)
    if a: a["ok"] = ok; a["event"].set()
    return bool(a)

def leaderboard():
    out = []
    for r in db.rows("SELECT agent, COUNT(*) n, AVG(reward) avg, SUM(cost) cost FROM agent_scores GROUP BY agent ORDER BY avg DESC"):
        r["retired"] = r["n"] >= 5 and r["avg"] < 0.2
        out.append(r)
    return out
def controller(ws, br, task):
    """Pick agents for a task; skip retired specialists."""
    retired = {r["agent"] for r in leaderboard() if r["retired"]}
    plan = [a for a in PLANS[task] if a not in retired]
    emit(ws, br, "Controller", f"Plan for '{task}': " + " → ".join(plan), "done")
    return plan

# ---------------- helpers ----------------
def sentences(t): return [s.strip() for s in re.split(r"(?<=[.!?])\s+", t or "") if len(s.strip()) > 20]
def node_text(n): return (n["metadata"].get("text") or n["preview"] or n["title"] or "")
def llm(prompt, fallback):
    """Optional free-tier Gemini call with on-disk cache; falls back to deterministic text."""
    key = os.environ.get("GEMINI_API_KEY")
    if not key: return fallback
    try:
        body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode()
        req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={key}",
                                     body, {"Content-Type": "application/json"})
        return json.load(urllib.request.urlopen(req, timeout=20))["candidates"][0]["content"]["parts"][0]["text"].strip()
    except Exception: return fallback

# ---------------- Reader + organisation ----------------
def read_paper(ws, br, title, text, link=""):
    checkpoint(); emit(ws, br, "Reader", f"Parsing '{title}'", "running")
    summary = " ".join(sentences(text)[:2])[:400] or text[:300]
    nid = db.add_node(ws, br, "paper", title, link, summary, {"text": text, "words": len(text.split())})
    reward("Reader", "read", 1.0 if summary else 0.0)
    emit(ws, br, "Reader", f"Created paper node '{title}'"); cluster(ws, br); return nid

def cluster(ws, br):
    ns = [db.get_node(n["id"]) for n in db.rows("SELECT id FROM nodes WHERE branch_id=? AND type IN ('paper','note','dataset','code')", (br,))]
    if len(ns) < 2: return
    X = TfidfVectorizer(stop_words="english").fit_transform([node_text(n) for n in ns]); S = cosine_similarity(X)
    if len(ns) >= 4:
        lab = KMeans(n_clusters=min(3, len(ns) // 2), n_init=5, random_state=0).fit_predict(X)
        for n, l in zip(ns, lab): db.set_meta(n["id"], cluster=int(l))
    for i in range(len(ns)):
        for j in range(i + 1, len(ns)):
            if S[i, j] > 0.12 and not db.edge_exists(br, ns[i]["id"], ns[j]["id"]):
                db.add_edge(ws, br, ns[i]["id"], ns[j]["id"], "related", f"Similarity {S[i, j]:.2f}", float(S[i, j]), "suggested")
    emit(ws, br, "Reader", f"Clustered {len(ns)} nodes, suggested links added")

# ---------------- Claim extractor ----------------
def extract_claims(ws, br, paper_id):
    checkpoint(); p = db.get_node(paper_id); emit(ws, br, "ClaimExtractor", f"Extracting claims from '{p['title']}'", "running")
    text = node_text(p); ds = next((d for d in runner.DATASETS if d in text.lower()), "digits"); made = []
    for s in sentences(text):
        m = PCT.search(s)
        if m or re.search(r"\b(outperform|achiev|reach|state-of-the-art)", s, re.I):
            if db.one("SELECT 1 x FROM nodes WHERE branch_id=? AND type='claim' AND title=?", (br, s[:140])): continue
            cid = db.add_node(ws, br, "claim", s[:140], preview=s, meta={"text": s, "reported": float(m.group(1)) if m else None,
                              "metric": "accuracy", "dataset": ds, "source": paper_id, "confidence": 0.5})
            db.add_edge(ws, br, cid, paper_id, "derived-from", "Extracted from paper"); made.append(cid)
            if len(made) >= 5: break
    reward("ClaimExtractor", "extract", min(1.0, len(made) / 2)); emit(ws, br, "ClaimExtractor", f"Created {len(made)} claim node(s)"); return made

# ---------------- Skeptic ----------------
def recompute(ws, br, claim_id):
    c = db.get_node(claim_id)
    if not c: return
    if "override" in c["metadata"]: return db.set_meta(claim_id, confidence=c["metadata"]["override"])
    e = db.rows("SELECT relation FROM edges WHERE target=? AND status!='rejected' AND relation IN ('supports','contradicts')", (claim_id,))
    conf = 0.5 + 0.1 * min(3, sum(x["relation"] == "supports" for x in e)) - 0.15 * min(3, sum(x["relation"] == "contradicts" for x in e))
    r = db.one("SELECT * FROM runs WHERE claim_id=? AND branch_id=? ORDER BY created DESC LIMIT 1", (claim_id, br))
    if r:
        if r["status"] == "ok":
            gap = abs(json.loads(r["metrics"])["accuracy"] * 100 - (c["metadata"].get("reported") or 0))
            conf += 0.3 if gap <= 5 else -0.05
        else: conf -= 0.1
    db.set_meta(claim_id, confidence=round(max(0.02, min(0.98, conf)), 2))

def skeptic(ws, br, claim_id):
    checkpoint(); c = db.get_node(claim_id); emit(ws, br, "Skeptic", f"Cross-examining: {c['title'][:60]}", "running")
    cands = [db.get_node(n["id"]) for n in db.rows("SELECT id FROM nodes WHERE branch_id=? AND type IN ('paper','note','dataset','code') AND id!=?", (br, c["metadata"].get("source")))]
    cands = [n for n in cands if len(node_text(n)) > 20]; found = 0
    if cands:
        vec = TfidfVectorizer(stop_words="english").fit([node_text(c)] + [node_text(n) for n in cands])
        sims = cosine_similarity(vec.transform([node_text(c)]), vec.transform([node_text(n) for n in cands]))[0]
        for i in np.argsort(-sims)[:3]:
            if sims[i] < 0.1 or db.edge_exists(br, cands[i]["id"], claim_id): continue
            sents = sentences(node_text(cands[i])) or [node_text(cands[i])]
            ss = cosine_similarity(vec.transform([node_text(c)]), vec.transform(sents))[0]; best = sents[int(np.argmax(ss))]
            a, b = PCT.search(c["metadata"]["text"]), PCT.search(best)
            if a and b and abs(float(a.group(1)) - float(b.group(1))) > 3:
                rel, why = "contradicts", f"Source reports {b.group(1)}% vs claim {a.group(1)}%"
            elif NEG.search(best): rel, why = "contradicts", "Source states a negative result: " + best[:90]
            else: rel, why = "supports", "Consistent evidence: " + best[:90]
            db.add_edge(ws, br, cands[i]["id"], claim_id, rel, why, float(sims[i]), "suggested"); found += 1
    recompute(ws, br, claim_id); reward("Skeptic", "verify", 1.0 if found else 0.3)
    emit(ws, br, "Skeptic", f"Added {found} evidence edge(s); confidence {db.get_node(claim_id)['metadata']['confidence']}")

def ingest_pipeline(ws, br, title, text, link=""):
    controller(ws, br, "ingest")
    pid = read_paper(ws, br, title, text, link); extract_claims(ws, br, pid)
    for c in db.rows("SELECT id FROM nodes WHERE branch_id=? AND type='claim'", (br,)): skeptic(ws, br, c["id"])

# ---------------- Replicator + Failure Autopsy ----------------
def classify(log):
    """Rule-based root-cause taxonomy -> (cause, patch|None, explanation)."""
    if re.search(r"ModuleNotFoundError|ImportError|numpy.*(ABI|2\.)|binary incompatibility", log):
        return "dependency conflict", None, "Pin conflicting library (e.g. numpy<2) in the venv"
    m = re.search(r"KeyError: '([^']+)'", log)
    if m:
        bad = m.group(1); good = (difflib.get_close_matches(bad, runner.DATASETS, 1, 0.5) or [runner.DATASETS[0]])[0]
        return "config error", {"dataset": {"from": bad, "to": good}}, f"Dataset name '{bad}' is invalid; use '{good}'"
    if re.search(r"FileNotFoundError|No such file", log): return "data version mismatch", None, "Fix data path / dataset version"
    if re.search(r"MemoryError|Timeout|resource limit", log): return "resource limit", {"epochs": {"from": None, "to": 5}}, "Reduce epochs to fit CPU budget"
    if re.search(r"seed|random_state", log): return "seed variance", {"seed": {"from": None, "to": 42}}, "Fix the random seed"
    return "config error", None, "Unclassified failure; inspect the log"

def apply_patch(cfg, patch):
    for k, v in patch.items(): cfg[k] = v["to"]
def memory_precheck(ws, br, cfg):
    for s in db.rows("SELECT * FROM scars WHERE workspace_id=?", (ws,)):
        fix = json.loads(s["fix"] or "{}")
        if fix and all(cfg.get(k) == v["from"] for k, v in fix.items() if v["from"] is not None):
            apply_patch(cfg, fix)
            emit(ws, br, "Autopsy", f"Memory hit: earlier '{s['root_cause']}' scar matches. Pre-applying known fix {json.dumps({k: v['to'] for k, v in fix.items()})}", "done")
            reward("Autopsy", "prevent", 1.0); return True
    return False

def replicate(ws, br, claim_id, overrides=None, demo_fault=True):
    controller(ws, br, "replicate"); c = db.get_node(claim_id)
    bconf = json.loads(db.one("SELECT config FROM branches WHERE id=?", (br,))["config"] or "{}")
    cfg = {"dataset": c["metadata"].get("dataset", "digits"), "lr": 0.01, "epochs": 20, "seed": 42}
    if demo_fault: cfg["dataset"] = cfg["dataset"][:-1]       # deliberate typo so the first run really crashes
    cfg.update(bconf); cfg.update(overrides or {})
    memory_precheck(ws, br, cfg)
    if not ask_approval(ws, br, "Replicator", "Run experiment (executes code)", json.dumps(cfg)):
        emit(ws, br, "Replicator", "Run rejected by researcher", "rejected"); reward("Replicator", "run", 0.0); return
    checkpoint()
    exp = db.add_node(ws, br, "experiment", f"Replicate: {c['title'][:45]}", preview=json.dumps(cfg), meta={"config": dict(cfg), "claim": claim_id})
    db.add_edge(ws, br, exp, claim_id, "derived-from", "Reproduction attempt"); last_scar = None; lost = 0.0
    for attempt in range(1, 4):
        emit(ws, br, "Replicator", f"Run #{attempt} config={json.dumps(cfg)}", "running")
        r = runner.run_experiment(cfg); rid = db.uid("r_")
        db.run("INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", (rid, ws, br, claim_id, exp, json.dumps(cfg), json.dumps(r["env"]), r["status"], json.dumps(r["metrics"]), r["log"], r["secs"], time.time()))
        if r["status"] == "ok":
            acc = r["metrics"]["accuracy"] * 100; rep = c["metadata"].get("reported"); gap = abs(acc - rep) if rep else None
            sid = db.add_node(ws, br, "success", f"Reproduced: {acc:.1f}%" + (f" (paper {rep}%)" if rep else ""), preview=json.dumps(r["metrics"]), meta={"run": rid, "metrics": r["metrics"], "gap": gap})
            db.add_edge(ws, br, sid, last_scar or exp, "derived-from", "Fixed and re-ran")
            recompute(ws, br, claim_id); reward("Replicator", "run", 1.0 if (gap is None or gap <= 5) else 0.6, r["secs"])
            emit(ws, br, "Replicator", f"Success: accuracy {acc:.1f}%, gap {gap if gap is None else round(gap, 1)} pts"); return rid
        # ---- Failure Autopsy ----
        cause, patch, why = classify(r["log"]); lost += r["secs"] + 30
        emit(ws, br, "Autopsy", f"Run failed. Root cause: {cause}. {why}", "done")
        scar = db.add_node(ws, br, "scar", f"Scar: {cause}", preview=why, meta={"cause": cause, "fix": patch, "log": r["log"][-600:], "env": r["env"], "time_lost": lost})
        db.run("INSERT INTO scars VALUES(?,?,?,?,?,?,?,?)", (db.uid("s_"), ws, rid, scar, cause, json.dumps(patch or {}), lost, time.time()))
        db.add_edge(ws, br, exp, scar, "failed-because", cause); last_scar = scar; reward("Autopsy", "diagnose", 1.0 if patch else 0.3)
        if not patch: recompute(ws, br, claim_id); emit(ws, br, "Autopsy", "No automatic fix available; needs researcher", "failed"); return
        apply_patch(cfg, patch)
    recompute(ws, br, claim_id)

# ---------------- Branch & Diff ----------------
def create_branch(ws, parent, name, overrides):
    bid = db.uid("b_"); db.run("INSERT INTO branches VALUES(?,?,?,?,?,?)", (bid, ws, name, parent, json.dumps(overrides or {}), time.time()))
    m = {}
    for n in db.rows("SELECT * FROM nodes WHERE branch_id=?", (parent,)):
        meta = json.loads(n["metadata"] or "{}"); meta["origin"] = meta.get("origin", n["id"])
        m[n["id"]] = db.add_node(ws, bid, n["type"], n["title"], n["link"], n["preview"], meta, n["tags"])
    for n in db.rows("SELECT id,metadata FROM nodes WHERE branch_id=?", (bid,)):
        meta = json.loads(n["metadata"]);
        if meta.get("source") in m: db.set_meta(n["id"], source=m[meta["source"]])
        if meta.get("claim") in m: db.set_meta(n["id"], claim=m[meta["claim"]])
    for e in db.rows("SELECT * FROM edges WHERE branch_id=?", (parent,)):
        if e["source"] in m and e["target"] in m: db.add_edge(ws, bid, m[e["source"]], m[e["target"]], e["relation"], e["reason"], e["confidence"], e["status"])
    emit(ws, bid, "Controller", f"Forked branch '{name}' with overrides {json.dumps(overrides)}"); return bid

def latest_run(claim_id):
    r = db.one("SELECT * FROM runs WHERE claim_id=? ORDER BY (status='ok') DESC, created DESC LIMIT 1", (claim_id,))
    if r: r["config"] = json.loads(r["config"]); r["metrics"] = json.loads(r["metrics"] or "{}")
    return r
def diff(ws, a, b):
    out = []
    for ca in db.rows("SELECT id,title,metadata FROM nodes WHERE branch_id=? AND type='claim'", (a,)):
        meta = json.loads(ca["metadata"]); cb = next((x for x in db.rows("SELECT id,metadata FROM nodes WHERE branch_id=? AND type='claim'", (b,))
                                                  if json.loads(x["metadata"]).get("origin") == ca["id"] or x["id"] == ca["id"]), None)
        ra, rb = latest_run(ca["id"]), latest_run(cb["id"]) if cb else None
        if not (ra and rb): continue
        rep = meta.get("reported"); acc = lambda r: r["metrics"].get("accuracy", 0) * 100
        changed = {k: [ra["config"].get(k), rb["config"].get(k)] for k in set(ra["config"]) | set(rb["config"]) if ra["config"].get(k) != rb["config"].get(k)}
        fb = f"Config changed {json.dumps(changed)}; accuracy moved from {acc(ra):.1f}% to {acc(rb):.1f}%. "
        fb += "A higher learning rate with the same epochs usually converges faster but can overshoot or become unstable." if (changed.get("lr") and (changed["lr"][1] or 0) > (changed["lr"][0] or 0)) else "The new setting shifts convergence behaviour."
        out.append({"claim": ca["title"], "reported": rep, "a": {"config": ra["config"], "accuracy": acc(ra), "gap": None if rep is None else abs(acc(ra) - rep)},
                    "b": {"config": rb["config"], "accuracy": acc(rb), "gap": None if rep is None else abs(acc(rb) - rep)}, "changed": changed,
                    "explanation": llm("Explain briefly why this ML result changed: " + fb, fb)})
    return out

def branch_rerun(ws, parent, name, overrides, demo_fault=False):
    controller(ws, parent, "branch"); bid = create_branch(ws, parent, name, overrides)
    origs = {json.loads(n["metadata"]).get("origin"): n["id"] for n in db.rows("SELECT id,metadata FROM nodes WHERE branch_id=? AND type='claim'", (bid,))}
    for cid, new in origs.items():
        if cid and db.one("SELECT 1 x FROM runs WHERE claim_id=? AND status='ok'", (cid,)): replicate(ws, bid, new, overrides, demo_fault)
    emit(ws, bid, "Explainer", "Branch re-run finished; open the Diff view"); return bid
