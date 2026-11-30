import subprocess, sys, json, tempfile, os, time, platform
from importlib import metadata
HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = ["digits", "iris"]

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

def run_experiment(cfg, timeout=60):
    """Isolated subprocess with timeout + memory cap. Returns dict(status, metrics, log, secs, env)."""
    t = time.time()
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "cfg.json"); json.dump(cfg, open(p, "w"))
        try:
            r = subprocess.run([sys.executable, os.path.join(HERE, "experiment.py"), p], capture_output=True,
                               text=True, timeout=timeout, cwd=d, preexec_fn=_limits if os.name == "posix" else None)
        except subprocess.TimeoutExpired:
            return dict(status="failed", metrics={}, log="TimeoutExpired: resource limit exceeded", secs=time.time() - t, env=env_info())
    log = (r.stdout + r.stderr)[-4000:]
    if r.returncode == 0:
        return dict(status="ok", metrics=json.loads(r.stdout.strip().splitlines()[-1]), log=log, secs=time.time() - t, env=env_info())
    return dict(status="failed", metrics={}, log=log, secs=time.time() - t, env=env_info())
