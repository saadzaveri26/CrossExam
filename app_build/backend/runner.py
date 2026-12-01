import subprocess, sys, json, tempfile, os, time, platform, threading
from importlib import metadata
HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = ["digits", "iris"]
ALLOWED_FAULT_DATASETS = {"digits", "iris", "digit", "iri"}
_RUN_SEM = threading.Semaphore(1)
HARD_TIMEOUT_SECS = 60

def validate_overrides(overrides: dict | None, allow_fault_dataset: bool = False) -> dict:
    """Validate dataset name and numeric experiment parameters within safe ranges."""
    if not overrides:
        return {}
    clean = {}
    if "dataset" in overrides and overrides["dataset"] is not None:
        ds = str(overrides["dataset"]).strip()
        allowed = ALLOWED_FAULT_DATASETS if allow_fault_dataset else set(DATASETS)
        if ds not in allowed:
            raise ValueError(f"Dataset '{ds}' is not allowed. Choose from: {', '.join(DATASETS)}")
        clean["dataset"] = ds
    if "lr" in overrides and overrides["lr"] is not None:
        lr = float(overrides["lr"])
        if not (1e-5 <= lr <= 10.0):
            raise ValueError("Learning rate 'lr' must be between 1e-5 and 10.0")
        clean["lr"] = lr
    if "epochs" in overrides and overrides["epochs"] is not None:
        epochs = int(overrides["epochs"])
        if not (1 <= epochs <= 100):
            raise ValueError("Epochs must be between 1 and 100")
        clean["epochs"] = epochs
    if "seed" in overrides and overrides["seed"] is not None:
        seed = int(overrides["seed"])
        if not (0 <= seed <= 100_000):
            raise ValueError("Seed must be between 0 and 100000")
        clean["seed"] = seed
    return clean

def env_info():
    v = {"python": platform.python_version()}
    for p in ("numpy", "scikit-learn"):
        try: v[p] = metadata.version(p)
        except Exception: v[p] = "missing"
    return v

def _limits():
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (2 * 1024**3, 2 * 1024**3))
    except Exception: pass

def run_experiment(cfg, timeout=HARD_TIMEOUT_SECS):
    """Isolated subprocess with timeout, safe param validation, and max 1 concurrent run."""
    t = time.time()
    try:
        safe_cfg = validate_overrides(cfg, allow_fault_dataset=True)
    except (ValueError, TypeError) as exc:
        return dict(status="failed", metrics={}, log=f"ValidationError: {exc}", secs=0.0, env=env_info())
    merged_cfg = {"dataset": "digits", "lr": 0.01, "epochs": 20, "seed": 42, **safe_cfg}
    effective_timeout = min(int(timeout), HARD_TIMEOUT_SECS)
    with _RUN_SEM:
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "cfg.json")
            with open(p, "w") as f:
                json.dump(merged_cfg, f)
            try:
                r = subprocess.run([sys.executable, os.path.join(HERE, "experiment.py"), p], capture_output=True,
                                   text=True, timeout=effective_timeout, cwd=d, preexec_fn=_limits if os.name == "posix" else None)
            except subprocess.TimeoutExpired:
                return dict(status="failed", metrics={}, log="TimeoutExpired: resource limit exceeded", secs=time.time() - t, env=env_info())
    log = (r.stdout + r.stderr)[-4000:]
    if r.returncode == 0:
        return dict(status="ok", metrics=json.loads(r.stdout.strip().splitlines()[-1]), log=log, secs=time.time() - t, env=env_info())
    return dict(status="failed", metrics={}, log=log, secs=time.time() - t, env=env_info())
