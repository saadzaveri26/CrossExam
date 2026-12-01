import os
import sys
import tempfile

# Ensure app_build/backend is importable and uses a temporary SQLite DB
_BACKEND = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app_build", "backend"))
sys.path.insert(0, _BACKEND)
_TMP_DB = os.path.join(tempfile.gettempdir(), "crossexam_deploy_test.db")
if os.path.exists(_TMP_DB):
    os.remove(_TMP_DB)
os.environ["CROSSEXAM_DB"] = _TMP_DB
os.environ["DEMO_MODE"] = "true"
os.environ["DEMO_ADMIN_TOKEN"] = "secret-test-token"
os.environ["AUTO_APPROVE"] = "1"

from fastapi.testclient import TestClient
import main
import runner


def test_health_and_config():
    with TestClient(main.app) as client:
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json() == {"status": "ok"}

        cfg = client.get("/api/config")
        assert cfg.status_code == 200
        assert cfg.json()["demo_mode"] is True

        # Startup demo seed populated at least one workspace
        ws = client.get("/api/workspaces")
        assert ws.status_code == 200
        assert len(ws.json()) >= 1


def test_experiment_param_whitelist_and_bounds():
    try:
        runner.validate_overrides({"dataset": "evil_dataset"})
        assert False, "Expected ValueError for non-whitelisted dataset"
    except ValueError:
        pass

    try:
        runner.validate_overrides({"lr": 999.0})
        assert False, "Expected ValueError for out-of-range lr"
    except ValueError:
        pass

    try:
        runner.validate_overrides({"epochs": 500})
        assert False, "Expected ValueError for out-of-range epochs"
    except ValueError:
        pass

    clean = runner.validate_overrides({"dataset": "iris", "lr": 0.05, "epochs": 10, "seed": 7})
    assert clean == {"dataset": "iris", "lr": 0.05, "epochs": 10, "seed": 7}


def test_demo_reset_requires_admin_token():
    with TestClient(main.app) as client:
        r_bad = client.post("/api/demo/reset", headers={"X-Demo-Admin-Token": "wrong"})
        assert r_bad.status_code == 403

        r_ok = client.post("/api/demo/reset", headers={"X-Demo-Admin-Token": "secret-test-token"})
        assert r_ok.status_code == 200
        assert r_ok.json()["ok"] is True
        assert r_ok.json()["workspace_id"] is not None
