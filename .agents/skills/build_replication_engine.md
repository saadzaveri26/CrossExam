---
name: build_replication_engine
description: Use when building the experiment runner, sandbox, Failure Autopsy (error classification, scar nodes, fix registry, pre-run warnings), reproducibility score, or Branch and Diff (forking the map, re-running, diff view, explanation, timeline replay). Triggers on "experiment", "run", "sandbox", "failure", "scar", "autopsy", "branch", "diff", "what if", "replay".
---

# Build Replication Engine

Three parts: Sandbox runner, Failure Autopsy, Branch and Diff.

## 1. Sandbox runner (`services/sandbox.py`)
Goal: reproduce a small paper experiment safely on a laptop CPU.

- Each experiment gets its own folder: `production_artifacts/runs/<run_id>/` with `experiment.py`, `requirements.txt`, `config.json`, `run.log`.
- Own virtual environment per experiment: `python -m venv` then `pip install -r requirements.txt` (timeout 5 min).
- Execute with `subprocess.run([...], timeout=...)`, capture stdout/stderr to `run.log`. Default run timeout 120s.
- Limit work: small datasets (sklearn built-ins or tiny public sets), few epochs, CPU only.
- **Approval first:** emit a `needs_approval` event with the exact command and requirements. Run only after the user approves (agent rule 7).
- Windows-safe: no `resource` module, use `pathlib`, kill the process tree on timeout.
- Result: `Run(status, metrics_json, env_json, log_path)` where env_json = Python version and `pip freeze` output.

### Demo experiment (planned failure)
Pick a classic, tiny reproduction (example: a small sklearn or PyTorch model on a built-in dataset with a reported accuracy). Prepare TWO things in `production_artifacts/fixtures/demo_paper/`:
1. `requirements.txt` with a deliberately conflicting pin so the first run fails in a **real** way (dependency or API-change error).
2. A fix registry entry that repairs it.
The failure must be real and repeatable, not faked text. Test it three times before the demo.

## 2. Failure Autopsy (`agents/autopsy.py`)
Flow: crash -> classify -> scar node -> apply fix -> re-run -> success node.

### Classifier (rule-based first, LLM only as fallback)
| root_cause | Typical signals in the log |
|---|---|
| `dependency_conflict` | `ModuleNotFoundError`, `ImportError`, "compiled using NumPy 1.x", version conflict messages from pip |
| `api_change` | `unexpected keyword argument`, `has no attribute`, deprecation turned error |
| `data_missing` | `FileNotFoundError`, HTTP 404 on dataset download |
| `data_version` | shape mismatch, column not found, checksum differs |
| `config_error` | `KeyError` in config, invalid hyperparameter value |
| `seed_variance` | run succeeds but metric differs from the reported one beyond tolerance, differs across seeds |
| `resource_limit` | `MemoryError`, timeout, CUDA requested on CPU machine |

Return `{root_cause, evidence_lines, confidence}`. Show the evidence lines (the matching log lines) in the scar card.

### Fix registry (`production_artifacts/fixtures/fix_registry.json`)
```
{ "pattern": "<regex or signal id>", "root_cause": "dependency_conflict",
  "fix": {"type": "pin_package", "package": "numpy", "spec": "<2"},
  "explain": "Old library code is not compatible with NumPy 2.x; pin below 2." }
```
Fix types: `pin_package`, `set_seed`, `set_config_value`, `replace_data_path`, `reduce_batch_or_epochs`.
- Apply the fix to a COPY of the run folder, never mutate the original.
- Max 2 automatic retries. Each retry needs approval unless the user turned on "auto-approve known fixes".

### Scar node
`Scar(run_id, root_cause, fix_json, time_lost_sec)` plus a node of type `scar` linked with `failed_because` to the experiment, and a `success` node linked with `fixed_by` after a good run. Graph reads: crash, diagnosis, fix, success.

### Memory reuse
- Before any new run, search past scars by (library names, error signature, paper embedding). If a match exists, show a warning card: "Earlier runs failed here because of X. Pre-applying fix Y" and offer to apply.
- **Reproducibility score** per paper: `successful_runs_within_tolerance / total_runs`, shown on the paper node.
- Track measured time lost vs saved for the impact slide (log timestamps).

## 3. Branch and Diff (`services/branching.py`)
"What if learning rate x10?" creates a fork of the research map.

### Fork
- Create `Branch(parent_id)`. Copy only the relevant subgraph (the experiment node, its config, linked claim nodes) with `branch_id` set. Do not copy the whole workspace.
- Apply the user's change to the copied experiment config.
- Run the experiment on the branch through the sandbox (needs approval as usual).

### Diff (`GET /api/branches/{id}/diff`)
Return a structured diff:
```
{ "config": [{"key": "lr", "main": 0.01, "branch": 0.1}],
  "metrics": [{"name": "accuracy", "main": 0.91, "branch": 0.84, "reported": 0.91}],
  "nodes_added": [...], "edges_added": [...] }
```
- UI shows main vs branch side by side, deltas colored and labeled (not color only).
- **Explanation agent:** short plain-language reason ("higher learning rate overshoots, accuracy drops 7 points"). Grounded only in the diff numbers and run logs; reject explanations that mention numbers not in the diff.

### Merge / keep / discard
- Merge: copy accepted branch nodes/edges into the parent with a new event.
- Discard: soft-delete branch (keep events for replay).

## 4. Timeline replay
The `Event` log is append-only. The replay slider re-applies events in order up to time T to show how the map grew. Include `branch_id` so forks appear as branching timelines.

## Tests required
- `test_autopsy.py`: each signal row classifies correctly from real log samples
- `test_fix_registry.py`: a fix applies to a copied folder and changes only the intended file
- `test_branching.py`: fork copies only the subgraph, diff numbers match stored metrics
- `test_sandbox.py`: timeout kills the process; failing script yields a failed Run with log
