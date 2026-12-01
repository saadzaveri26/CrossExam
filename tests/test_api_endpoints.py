import importlib
import json
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

import pytest
from fastapi import HTTPException

BACKEND_DIR = str(Path(__file__).resolve().parents[1] / "app_build" / "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


@pytest.fixture()
def app_mods(tmp_path, monkeypatch):
    db_path = str(tmp_path / "test_crossexam.db")
    monkeypatch.setenv("CROSSEXAM_DB", db_path)
    monkeypatch.setenv("AUTO_APPROVE", "1")
    for name in ("db", "runner", "agents", "main"):
        if name in sys.modules:
            del sys.modules[name]
    db = importlib.import_module("db")
    agents = importlib.import_module("agents")
    main = importlib.import_module("main")
    return db, agents, main


def test_why_and_evidence_strength(app_mods):
    db, agents, main = app_mods
    ws = db.create_workspace("WhyTest")
    br = db.main_branch(ws)

    paper_text = "Our linear classifier achieves 96% accuracy on the digits dataset with low CPU cost."
    paper_id = db.add_node(ws, br, "paper", "Paper A", preview=paper_text, meta={"text": paper_text, "page": 2})
    claim_id = db.add_node(ws, br, "claim", "96% accuracy on digits", preview="Our linear classifier achieves 96% accuracy on the digits dataset",
                           meta={"text": "Our linear classifier achieves 96% accuracy on the digits dataset", "reported": 96.0, "dataset": "digits", "source": paper_id, "confidence": 0.5})
    other_id = db.add_node(ws, br, "paper", "Paper B", preview="Unrelated text", meta={"text": "Completely different text without that quote."})

    # Quoted supporting edge -> observed
    e_obs = db.add_edge(ws, br, paper_id, claim_id, "supports", "Consistent evidence: Our linear classifier achieves 96% accuracy on the digits dataset", 0.9, "accepted")
    # Unquoted contradicting edge -> inferred
    e_inf = db.add_edge(ws, br, other_id, claim_id, "contradicts", "Inferred mismatch without matching quote", 0.6, "accepted")
    # Related edge -> associated
    note_id = db.add_node(ws, br, "note", "Side note", preview="Something else")
    e_rel = db.add_edge(ws, br, note_id, claim_id, "related", "Topic similarity", 0.3, "accepted")

    # Add 1 stored run
    exp_id = db.add_node(ws, br, "experiment", "Exp 1", meta={"config": {"dataset": "digits"}, "reported_value": 96.0})
    db.run("INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
           ("r_1", ws, br, claim_id, exp_id, '{"dataset":"digits"}', '{}', "ok", '{"accuracy": 0.95}', "ok", 0.4, time.time()))

    agents.recompute(ws, br, claim_id)
    claim = db.get_node(claim_id)
    # 2 independent sources (paper_id, other_id) + 2*1 run = 4 -> 4/5 = 0.8
    assert claim["metadata"]["evidence_strength"] == 0.8

    res = main.node_why(claim_id)
    assert res["verdict"].startswith("Disputed:")
    assert res["confidence"] == claim["metadata"]["confidence"]
    assert res["evidence_strength"] == 0.8
    assert len(res["formula_steps"]) >= 3

    by_edge = {ev["edge_id"]: ev for ev in res["evidence"] if ev["edge_id"]}
    assert by_edge[e_obs]["label"] == "observed"
    assert by_edge[e_obs]["page"] == 2
    assert by_edge[e_inf]["label"] == "inferred"
    assert by_edge[e_rel]["label"] == "associated"
    assert any(ev["label"] == "observed" and ev["source_node_id"] == exp_id for ev in res["evidence"])

    with pytest.raises(HTTPException) as exc:
        main.node_why("n_missing")
    assert exc.value.status_code == 404


def test_experiment_reported_value_and_diff(app_mods):
    db, agents, main = app_mods
    ws = db.create_workspace("DiffTest")
    br = db.main_branch(ws)
    cid = db.add_node(ws, br, "claim", "Claim 96%", meta={"text": "96% on digits", "reported": 96.0, "dataset": "digits", "confidence": 0.5})

    agents.replicate(ws, br, cid, demo_fault=False)
    exps = db.rows("SELECT * FROM nodes WHERE branch_id=? AND type='experiment'", (br,))
    assert len(exps) == 1
    assert json.loads(exps[0]["metadata"])["reported_value"] == 96.0

    bid = agents.branch_rerun(ws, br, "lr=0.2", {"lr": 0.2}, demo_fault=False)
    d = main.diff(ws, br, bid)
    assert len(d) == 1
    item = d[0]
    assert item["reported_value"] == 96.0
    assert "run" in item and "branch" in item
    assert item["run"]["config"]["lr"] == 0.01
    assert item["branch"]["config"]["lr"] == 0.2


def test_branch_merge_and_discard(app_mods):
    db, agents, main = app_mods
    ws = db.create_workspace("BranchTest")
    br = db.main_branch(ws)
    cid = db.add_node(ws, br, "claim", "Base claim", meta={"text": "Base claim"})

    # Fork branch 1 and merge
    b1 = agents.create_branch(ws, br, "feat-1", {"lr": 0.05})
    new_n = db.add_node(ws, b1, "note", "Branch insight", preview="Found something")
    b1_claim = db.one("SELECT id FROM nodes WHERE branch_id=? AND type='claim'", (b1,))["id"]
    db.add_edge(ws, b1, new_n, b1_claim, "supports", "New insight", 0.8, "accepted")

    mres = main.merge_branch(b1)
    assert mres["ok"] is True
    assert mres["nodes_merged"] == 1
    assert mres["edges_merged"] == 1
    assert db.one("SELECT 1 FROM nodes WHERE branch_id=? AND title='Branch insight'", (br,))

    # Fork branch 2 and discard (soft delete, events kept)
    b2 = agents.create_branch(ws, br, "feat-2", {"lr": 0.5})
    dres = main.discard_branch(b2)
    assert dres["status"] == "discarded"
    assert db.one("SELECT status FROM branches WHERE id=?", (b2,))["status"] == "discarded"
    # Excluded from active graph branches
    g = main.graph(ws)
    assert all(b["id"] != b2 for b in g["branches"])
    # Events preserved for replay
    evs = main.query_events(ws, branch=b2)
    assert len(evs) >= 2

    with pytest.raises(HTTPException) as exc:
        main.discard_branch(br)
    assert exc.value.status_code == 400


def test_approval_redirect_replans_replicate(app_mods, monkeypatch):
    db, agents, main = app_mods
    monkeypatch.setattr(agents, "AUTO_APPROVE", False)
    ws = db.create_workspace("RedirectTest")
    br = db.main_branch(ws)
    cid = db.add_node(ws, br, "claim", "Claim", meta={"text": "96% on digits", "reported": 96.0, "dataset": "digits", "confidence": 0.5})

    t = threading.Thread(target=agents.replicate, args=(ws, br, cid, None, False), daemon=True)
    t.start()

    # Wait for pending approval
    aid = None
    for _ in range(50):
        if agents.APPROVALS:
            aid = next(iter(agents.APPROVALS))
            break
        time.sleep(0.05)
    assert aid is not None

    rres = main.redirect_approval(aid, main.RedirectIn(instruction="Use lr=0.05 epochs=10"))
    assert rres["ok"] is True
    t.join(timeout=60)

    run_row = db.one("SELECT * FROM runs WHERE claim_id=? ORDER BY created DESC LIMIT 1", (cid,))
    assert run_row is not None
    cfg = json.loads(run_row["config"])
    assert cfg["lr"] == 0.05
    assert cfg["epochs"] == 10


def test_agents_budget(app_mods):
    db, agents, main = app_mods
    agents.reward("Replicator", "run", 1.0, 2.5)
    b = main.agents_budget()
    rep = next(x for x in b["agents"] if x["agent"] == "Replicator")
    assert rep["used_secs"] == 2.5
    assert rep["remaining_secs"] == rep["budget_secs"] - 2.5
    assert b["total_used"] >= 2.5


def test_events_query_includes_branch_and_simulated(app_mods):
    db, agents, main = app_mods
    ws = db.create_workspace("EventsTest")
    br = db.main_branch(ws)
    b1 = agents.create_branch(ws, br, "alt", {})
    agents.emit(ws, br, "Reader", "Read paper", "done", simulated=False)
    agents.emit(ws, b1, "Skeptic", "Simulated check", "done", simulated=True)

    all_evs = main.query_events(ws)
    assert any(e["branch_id"] == br and e["simulated"] is False for e in all_evs)
    assert any(e["branch_id"] == b1 and e["simulated"] is True for e in all_evs)

    b1_evs = main.query_events(ws, branch=b1)
    assert all(e["branch_id"] == b1 for e in b1_evs)


def test_node_position_tags_and_note(app_mods):
    db, agents, main = app_mods
    ws = db.create_workspace("NodeMetaTest")
    created = main.add_node(ws, main.NodeIn(type="note", title="My node", preview="Body", tags="ml,baseline", note="Initial note"))
    nid = created["id"]

    pos_res = main.move_node(nid, main.Pos(x=123.5, y=456.0))
    assert pos_res == {"ok": True, "id": nid, "x": 123.5, "y": 456.0}

    main.patch_node(nid, {"tags": "ml,verified", "note": "Updated researcher note"})
    g = main.graph(ws)
    node = next(n for n in g["nodes"] if n["id"] == nid)
    assert node["x"] == 123.5
    assert node["y"] == 456.0
    assert node["tags"] == "ml,verified"
    assert node["note"] == "Updated researcher note"

    with pytest.raises(HTTPException) as exc:
        main.move_node("n_missing", main.Pos(x=0, y=0))
    assert exc.value.status_code == 404
