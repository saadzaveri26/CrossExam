---
name: build_agents
description: Use when building or changing the CrossExam agent team: Controller, Reader, Claim Extractor, Skeptic, Replicator hooks, scoring, quote validator, simulation cache, agent ratings and budgets. Triggers on "agent", "Skeptic", "claim", "confidence", "validator", "controller", "reward".
---

# Build Agents

All agents share one interface and write events. All LLM calls go through `agents/llm.py`.

## Shared agent interface
```python
class Agent:
    name: str
    def plan(self, task) -> Plan          # what it intends to do (shown in the feed)
    def act(self, plan, ctx) -> Result    # does the work; may need approval
    def report(self, result) -> Event     # human-readable summary + evidence refs
```
Every `act` emits events: `started`, `needs_approval` (if risky), `finished` or `failed`, each with `simulated: true/false`.

## llm.py (the only LLM entry point)
- Key = hash(model + system + prompt). Check `LlmCache` first.
- Timeout 30s, 2 retries with backoff, clear error on failure.
- JSON mode: ask for strict JSON, strip code fences, parse, validate with Pydantic. On invalid JSON retry once with the error message, then fall back.
- `ENABLE_SIMULATION_CACHE=true` lets demos replay cached answers; mark those events `simulated: true`.

## Agents

### Reader
- Input: PDF/arXiv link. Output: paper node with title, authors, abstract, short summary, page-indexed text stored for validation.
- Extract text with PyMuPDF, keep text per page (needed for page-cited evidence).
- Summary is LLM, metadata is rule-based first.

### Claim Extractor
- Input: paper text. Output: up to N testable claims as JSON:
  `{ "claim": str, "quote": str, "page": int, "metric": str|null, "value": str|null, "dataset": str|null }`
- Prompt rules: only claims that are specific and checkable (numbers, comparisons), quote must be copied exactly.
- **Run the quote validator on every claim. Reject on fail.**

### Quote validator (`validators.py`), the trust feature
```
normalize(text): lowercase, collapse whitespace, unify quotes/dashes, strip hyphenation at line breaks
valid if normalize(quote) is a substring of normalize(page_text)
else fuzzy: difflib ratio >= 0.92 on the best window -> accept with "fuzzy" flag
else reject (log reason)
```
Also validate: page exists, quote length 12 to 300 chars. Unit-test with real PDF text and tricky cases (hyphenation, ligatures, curly quotes).

### Skeptic
- For each claim, compare against other claim/paper nodes in the workspace:
  1. Candidate retrieval: embeddings similarity (MiniLM) over claims and paper chunks, top K=5.
  2. LLM judgment per candidate: `supports | contradicts | unrelated` + one-line reason + evidence quote.
  3. Validate the evidence quote the same way.
  4. Create edges: `supports` (green) / `contradicts` (red) with `reason`, `confidence`, and evidence refs. Status `suggested` until the user accepts.
- Never create an edge without a validated quote.

### Replicator
- Hooks into `build_replication_engine.md`. It only plans and requests approval here; execution happens in the sandbox service.

### Controller
- Rule-based first (deterministic, demo-safe):
  - New paper -> Reader, then Claim Extractor, then Skeptic
  - New experiment request -> Replicator (needs approval)
  - Failed run -> Autopsy, then Replicator retry (max 2)
- Creates specialist agents by config (for example `skeptic_ml_metrics` with a narrower prompt) and retires agents whose reward stays low.
- Compute budget: each agent has a CPU-seconds budget per session. The Controller allocates budget to tasks with the best `expected_value / cost`. Show it in the budget panel.

## Scoring

### Claim confidence (0 to 1, tunable, show the formula in the Why panel)
```
start 0.50
+0.15 per independent supporting source (cap +0.30)
-0.20 per contradicting source (cap -0.40)
+0.25 successful replication within tolerance
-0.20 failed replication after fix attempts
clamp to [0.05, 0.95]
```

### Evidence strength (0 to 1), separate meter
```
strength = min(1, (independent_sources + 2*replication_runs) / 5)
```
Show both meters. A claim can be "likely true but thin evidence".

### Agent reward
`reward = useful_results / (compute_seconds + 1)`, where "useful" means accepted by the user, validated, or later confirmed by a successful run. Leaderboard shows reward, cost and accepted rate. Merge, clone or retire is a rule on the leaderboard (shown, not magic).

## Simulation policy
- Allowed where full automation is not feasible (brief says so). Always `simulated: true`, always shown in UI.
- Fixtures live in `production_artifacts/fixtures/` as JSON per (agent, input hash).

## Tests required
- `test_validators.py` (exact, fuzzy, reject, hyphenation)
- `test_scoring.py` (confidence, strength, reward)
- `test_skeptic.py` with recorded fixtures (edges created only with valid quotes)
- `test_controller.py` (routing rules)
