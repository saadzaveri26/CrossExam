"""Agent team: Controller, Reader, ClaimExtractor, Skeptic, Replicator, Autopsy, Explainer.
Every agent action is emitted as an event, can be paused, and risky ones need approval."""
import re, json, os, threading, difflib, time, urllib.request
import db, runner

EMIT = lambda ev: None                 # set by main.py (WebSocket broadcast)
RUNNING = threading.Event(); RUNNING.set()   # cleared = paused
APPROVALS = {}
AUTO_APPROVE = os.environ.get("AUTO_APPROVE") == "1"
PLANS = {"ingest": ["Reader", "ClaimExtractor", "Skeptic"], "replicate": ["Replicator", "Autopsy"], "branch": ["Replicator", "Explainer"]}
NEG = re.compile(r"\b(fails? to|does not|do not|did not|unable|no improvement|worse|cannot|not reproduc|inconsistent|degrad)", re.I)
PCT = re.compile(r"(\d+(?:\.\d+)?)\s*%")

AGENT_BUDGETS = {"Reader": 30.0, "ClaimExtractor": 30.0, "Skeptic": 45.0, "Replicator": 120.0, "Autopsy": 30.0, "Explainer": 30.0, "Controller": 15.0}

def emit(ws, br, agent, action, status="done", detail="", approval_id=None, simulated=False):
    ev = db.log_event(ws, br, agent, action, status, detail, approval_id, simulated=simulated); EMIT(ev); return ev
def checkpoint(): RUNNING.wait()
def reward(agent, task, r, cost=0.0):
    db.run("INSERT INTO agent_scores(agent,task_type,reward,cost,created) VALUES(?,?,?,?,?)", (agent, task, r, cost, time.time()))

def ask_approval(ws, br, agent, action, detail):
    if AUTO_APPROVE: return True, None
    aid = db.uid("ap_"); ev = threading.Event(); APPROVALS[aid] = {"event": ev, "ok": False, "instruction": None}
    emit(ws, br, agent, action, "pending", detail, aid)
    ev.wait(900); res = APPROVALS.pop(aid, {})
    return res.get("ok", False), res.get("instruction")
def decide(aid, ok):
    a = APPROVALS.get(aid)
    if a: a["ok"] = ok; a["event"].set()
    return bool(a)
def redirect(aid, instruction):
    a = APPROVALS.get(aid)
    if a: a["ok"] = True; a["instruction"] = instruction; a["event"].set()
    return bool(a)

def budget():
    usage = {r["agent"]: r for r in db.rows("SELECT agent, COUNT(*) tasks, COALESCE(SUM(cost),0) used FROM agent_scores GROUP BY agent")}
    agents_out = []
    for ag in sorted(set(AGENT_BUDGETS) | set(usage)):
        b = AGENT_BUDGETS.get(ag, 60.0)
        u = float(usage.get(ag, {}).get("used", 0.0))
        t = int(usage.get(ag, {}).get("tasks", 0))
        agents_out.append({"agent": ag, "used_secs": round(u, 2), "budget_secs": b, "remaining_secs": round(max(0.0, b - u), 2), "tasks": t})
    return {"agents": agents_out, "total_used": round(sum(x["used_secs"] for x in agents_out), 2), "total_budget": round(sum(x["budget_secs"] for x in agents_out), 2)}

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
    """Optional free-tier Gemini or Groq call with fallback to deterministic cached text."""
    sim_cache = os.environ.get("ENABLE_SIMULATION_CACHE", "true").lower() in ("1", "true", "yes")
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if gemini_key:
        try:
            body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode()
            req = urllib.request.Request(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}",
                body, {"Content-Type": "application/json"})
            return json.load(urllib.request.urlopen(req, timeout=20))["candidates"][0]["content"]["parts"][0]["text"].strip()
        except Exception:
            if sim_cache:
                return fallback
    if groq_key:
        try:
            body = json.dumps({
                "model": "llama-3.1-8b-instant",
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 256,
            }).encode()
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                body, {"Content-Type": "application/json", "Authorization": f"Bearer {groq_key}"})
            return json.load(urllib.request.urlopen(req, timeout=20))["choices"][0]["message"]["content"].strip()
        except Exception:
            if sim_cache:
                return fallback
    return fallback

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
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    from sklearn.cluster import KMeans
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
def _norm(text):
    return re.sub(r"\s+", " ", re.sub(r"-\s*\n\s*", "", (text or "").lower())).strip()

def _quote_valid(quote, source_text):
    nq, ns = _norm(quote), _norm(source_text)
    if len(nq) < 12 or not ns: return False
    if nq in ns: return True
    w = len(nq)
    if len(ns) <= w: return difflib.SequenceMatcher(None, nq, ns).ratio() >= 0.92
    step = max(1, w // 4)
    for i in range(0, len(ns) - w + 1, step):
        if difflib.SequenceMatcher(None, nq, ns[i:i + w]).ratio() >= 0.92:
            return True
    return False

def recompute(ws, br, claim_id):
    c = db.get_node(claim_id)
    if not c: return
    e = db.rows("SELECT source,relation FROM edges WHERE target=? AND status!='rejected' AND relation IN ('supports','contradicts')", (claim_id,))
    ind_sources = len({x["source"] for x in e})
    run_count = db.one("SELECT COUNT(*) n FROM runs WHERE claim_id=? AND branch_id=?", (claim_id, br))["n"]
    strength = round(min(1.0, (ind_sources + 2 * run_count) / 5.0), 2)
    if "override" in c["metadata"]:
        return db.set_meta(claim_id, confidence=c["metadata"]["override"], evidence_strength=strength)
    conf = 0.5 + 0.1 * min(3, sum(x["relation"] == "supports" for x in e)) - 0.15 * min(3, sum(x["relation"] == "contradicts" for x in e))
    r = db.one("SELECT * FROM runs WHERE claim_id=? AND branch_id=? ORDER BY created DESC LIMIT 1", (claim_id, br))
    if r:
        if r["status"] == "ok":
            gap = abs(json.loads(r["metrics"])["accuracy"] * 100 - (c["metadata"].get("reported") or 0))
            conf += 0.3 if gap <= 5 else -0.05
        else: conf -= 0.1
    db.set_meta(claim_id, confidence=round(max(0.02, min(0.98, conf)), 2), evidence_strength=strength)

def why(nid):
    n = db.get_node(nid)
    if not n: return None
    br, m = n["branch_id"], n["metadata"]
    edges = db.rows("SELECT * FROM edges WHERE (target=? OR source=?) AND branch_id=? AND status!='rejected'", (nid, nid, br))
    steps, evidence = [{"label": "Base prior", "delta": 0.5}], []
    sup_edges = [e for e in edges if e["target"] == nid and e["relation"] == "supports"]
    con_edges = [e for e in edges if e["target"] == nid and e["relation"] == "contradicts"]
    if n["type"] == "claim":
        if sup_edges: steps.append({"label": f"{min(3, len(sup_edges))} supporting source(s)", "delta": round(0.1 * min(3, len(sup_edges)), 2)})
        if con_edges: steps.append({"label": f"{min(3, len(con_edges))} contradicting source(s)", "delta": round(-0.15 * min(3, len(con_edges)), 2)})
    for e in edges:
        other_id = e["source"] if e["target"] == nid else e["target"]
        src = db.get_node(other_id)
        if not src: continue
        quote = (e["reason"] or "").split(": ", 1)[-1].strip()
        if e["relation"] == "related":
            lbl = "associated"
        elif _quote_valid(quote, node_text(src)) or (n["type"] == "claim" and e["relation"] == "derived-from" and _quote_valid(node_text(n), node_text(src))):
            lbl = "observed"
            if e["relation"] == "derived-from": quote = node_text(n)[:240]
        else:
            lbl = "inferred"
        evidence.append({"label": lbl, "source_node_id": src["id"], "page": src["metadata"].get("page"),
                         "quote": quote or e["reason"], "edge_id": e["id"], "simulated": False})
    runs = db.rows("SELECT * FROM runs WHERE (claim_id=? OR experiment_id=?) AND branch_id=? ORDER BY created DESC", (nid, nid, br))
    ok_runs = sum(1 for r in runs if r["status"] == "ok")
    fail_runs = sum(1 for r in runs if r["status"] != "ok")
    if runs:
        latest = runs[0]
        if n["type"] == "claim":
            if latest["status"] == "ok":
                gap = abs(json.loads(latest["metrics"]).get("accuracy", 0) * 100 - (m.get("reported") or 0))
                steps.append({"label": "Replication within tolerance" if gap <= 5 else "Replication outside tolerance", "delta": 0.3 if gap <= 5 else -0.05})
            else:
                steps.append({"label": "Failed replication run", "delta": -0.1})
        for r in runs:
            evidence.append({"label": "observed", "source_node_id": r["experiment_id"], "page": None,
                             "quote": f"Run {r['id']} ({r['status']}): {r['metrics'] or r['log'][-160:]}", "edge_id": None, "simulated": False})
    if "override" in m:
        steps.append({"label": "Manual researcher override", "delta": round(m["override"] - 0.5, 2)})
    if n["type"] == "claim":
        status_lbl = "Disputed" if (sup_edges and con_edges) else ("Contradicted" if con_edges else ("Supported" if (sup_edges or ok_runs) else "Untested"))
        verdict = f"{status_lbl}: {len(sup_edges)} supporting, {len(con_edges)} contradicting, {ok_runs} passed / {fail_runs} failed run(s)"
    else:
        verdict = f"{n['type'].capitalize()} node with {len(evidence)} linked evidence item(s)"
    return {"node_id": nid, "verdict": verdict, "confidence": m.get("confidence"),
            "evidence_strength": m.get("evidence_strength"), "formula_steps": steps, "evidence": evidence}

def skeptic(ws, br, claim_id):
    checkpoint(); c = db.get_node(claim_id); emit(ws, br, "Skeptic", f"Cross-examining: {c['title'][:60]}", "running")
    cands = [db.get_node(n["id"]) for n in db.rows("SELECT id FROM nodes WHERE branch_id=? AND type IN ('paper','note','dataset','code') AND id!=?", (br, c["metadata"].get("source")))]
    cands = [n for n in cands if len(node_text(n)) > 20]; found = 0
    if cands:
        import numpy as np
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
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

def _apply_instruction(cfg, instruction):
    if not instruction: return
    for k, pat, cast in (("lr", r"\blr\s*[=:]\s*([0-9.]+)", float),
                         ("epochs", r"\bepochs?\s*[=:]\s*(\d+)", int),
                         ("seed", r"\bseed\s*[=:]\s*(\d+)", int),
                         ("dataset", r"\bdataset\s*[=:]\s*([a-zA-Z0-9_]+)", str)):
        m = re.search(pat, instruction, re.I)
        if m:
            try: cfg[k] = cast(m.group(1))
            except ValueError: pass

def replicate(ws, br, claim_id, overrides=None, demo_fault=True):
    controller(ws, br, "replicate"); c = db.get_node(claim_id)
    bconf = json.loads(db.one("SELECT config FROM branches WHERE id=?", (br,))["config"] or "{}")
    cfg = {"dataset": c["metadata"].get("dataset", "digits"), "lr": 0.01, "epochs": 20, "seed": 42}
    if demo_fault: cfg["dataset"] = cfg["dataset"][:-1]       # deliberate typo so the first run really crashes
    cfg.update(bconf); cfg.update(overrides or {})
    memory_precheck(ws, br, cfg)
    ok, instruction = ask_approval(ws, br, "Replicator", "Run experiment (executes code)", json.dumps(cfg))
    if not ok:
        emit(ws, br, "Replicator", "Run rejected by researcher", "rejected"); reward("Replicator", "run", 0.0); return
    if instruction:
        _apply_instruction(cfg, instruction)
        emit(ws, br, "Controller", f"Re-planned with researcher instruction: {instruction}", "done", json.dumps(cfg))
    checkpoint()
    rep = c["metadata"].get("reported")
    exp = db.add_node(ws, br, "experiment", f"Replicate: {c['title'][:45]}", preview=json.dumps(cfg),
                      meta={"config": dict(cfg), "claim": claim_id, "reported_value": rep})
    db.add_edge(ws, br, exp, claim_id, "derived-from", "Reproduction attempt"); last_scar = None; lost = 0.0
    for attempt in range(1, 4):
        emit(ws, br, "Replicator", f"Run #{attempt} config={json.dumps(cfg)}", "running")
        r = runner.run_experiment(cfg); rid = db.uid("r_")
        db.run("INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", (rid, ws, br, claim_id, exp, json.dumps(cfg), json.dumps(r["env"]), r["status"], json.dumps(r["metrics"]), r["log"], r["secs"], time.time()))
        if r["status"] == "ok":
            acc = r["metrics"]["accuracy"] * 100; gap = abs(acc - rep) if rep else None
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
    bid = db.uid("b_")
    db.run(
        "INSERT INTO branches(id,workspace_id,name,parent_id,config,status,created) VALUES(?,?,?,?,?,?,?)",
        (bid, ws, name, parent, json.dumps(overrides or {}), "active", time.time()),
    )
    m = {}
    for n in db.rows("SELECT * FROM nodes WHERE branch_id=?", (parent,)):
        meta = json.loads(n["metadata"] or "{}"); meta["origin"] = meta.get("origin", n["id"])
        m[n["id"]] = db.add_node(ws, bid, n["type"], n["title"], n["link"], n["preview"], meta, n["tags"], n.get("note", ""), n.get("x"), n.get("y"))
    for n in db.rows("SELECT id,metadata FROM nodes WHERE branch_id=?", (bid,)):
        meta = json.loads(n["metadata"]);
        if meta.get("source") in m: db.set_meta(n["id"], source=m[meta["source"]])
        if meta.get("claim") in m: db.set_meta(n["id"], claim=m[meta["claim"]])
    for e in db.rows("SELECT * FROM edges WHERE branch_id=?", (parent,)):
        if e["source"] in m and e["target"] in m: db.add_edge(ws, bid, m[e["source"]], m[e["target"]], e["relation"], e["reason"], e["confidence"], e["status"])
    emit(ws, bid, "Controller", f"Forked branch '{name}' with overrides {json.dumps(overrides)}"); return bid

def merge_branch(bid):
    b = db.one("SELECT * FROM branches WHERE id=?", (bid,))
    if not b: return None
    parent = b["parent_id"]
    if not parent: return {"error": "Cannot merge main branch"}
    ws = b["workspace_id"]
    parent_nodes = {n["id"]: n for n in db.rows("SELECT * FROM nodes WHERE branch_id=?", (parent,))}
    id_map = {}
    for pn in parent_nodes.values():
        id_map[pn["id"]] = pn["id"]
    nodes_merged = 0
    for n in db.rows("SELECT * FROM nodes WHERE branch_id=?", (bid,)):
        meta = json.loads(n["metadata"] or "{}")
        orig = meta.get("origin")
        if orig and orig in parent_nodes:
            id_map[n["id"]] = orig
        else:
            new_id = db.add_node(ws, parent, n["type"], n["title"], n["link"], n["preview"], meta, n["tags"], n.get("note", ""), n.get("x"), n.get("y"))
            id_map[n["id"]] = new_id; nodes_merged += 1
    edges_merged = 0
    for e in db.rows("SELECT * FROM edges WHERE branch_id=? AND status!='rejected'", (bid,)):
        s, t = id_map.get(e["source"]), id_map.get(e["target"])
        if s and t and not db.edge_exists(parent, s, t):
            db.add_edge(ws, parent, s, t, e["relation"], e["reason"], e["confidence"], e["status"]); edges_merged += 1
    db.run("UPDATE branches SET status='merged' WHERE id=?", (bid,))
    emit(ws, parent, "Controller", f"Merged branch '{b['name']}' into parent ({nodes_merged} node(s), {edges_merged} edge(s))", "done")
    return {"ok": True, "branch_id": bid, "parent_id": parent, "nodes_merged": nodes_merged, "edges_merged": edges_merged}

def discard_branch(bid):
    b = db.one("SELECT * FROM branches WHERE id=?", (bid,))
    if not b: return None
    if not b["parent_id"]: return {"error": "Cannot discard main branch"}
    db.run("UPDATE branches SET status='discarded' WHERE id=?", (bid,))
    emit(b["workspace_id"], bid, "Controller", f"Discarded branch '{b['name']}'", "done")
    return {"ok": True, "branch_id": bid, "status": "discarded"}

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
        run_info = {"config": ra["config"], "accuracy": acc(ra), "gap": None if rep is None else abs(acc(ra) - rep)}
        branch_info = {"config": rb["config"], "accuracy": acc(rb), "gap": None if rep is None else abs(acc(rb) - rep)}
        out.append({"claim": ca["title"], "reported": rep, "reported_value": rep,
                    "a": run_info, "b": branch_info, "run": run_info, "branch": branch_info, "changed": changed,
                    "explanation": llm("Explain briefly why this ML result changed: " + fb, fb)})
    return out

def branch_rerun(ws, parent, name, overrides, demo_fault=False):
    controller(ws, parent, "branch"); bid = create_branch(ws, parent, name, overrides)
    origs = {json.loads(n["metadata"]).get("origin"): n["id"] for n in db.rows("SELECT id,metadata FROM nodes WHERE branch_id=? AND type='claim'", (bid,))}
    for cid, new in origs.items():
        if cid and db.one("SELECT 1 x FROM runs WHERE claim_id=? AND status='ok'", (cid,)): replicate(ws, bid, new, overrides, demo_fault)
    emit(ws, bid, "Explainer", "Branch re-run finished; open the Diff view"); return bid
