import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Focus, Pencil, RefreshCw, X } from 'lucide-react';
import { api, type WhyResponse } from '../api/client';
import { ConfidenceMeter } from '../components/ConfidenceMeter';
import { EvidenceChip } from '../components/EvidenceChip';
import { EvidenceMeter } from '../components/EvidenceMeter';
import { SimulatedTag } from '../components/SimulatedTag';
import { useWorkspace } from '../store/useWorkspace';

const EDGE_RELATIONS = ['supports', 'contradicts', 'related', 'failed_because', 'fixed_by'] as const;

export function WhyPanel() {
  const nodes = useWorkspace((s) => s.nodes);
  const edges = useWorkspace((s) => s.edges);
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspace((s) => s.selectedEdgeId);
  const selectNode = useWorkspace((s) => s.selectNode);
  const selectEdge = useWorkspace((s) => s.selectEdge);
  const focusNode = useWorkspace((s) => s.focusNode);
  const patchEdge = useWorkspace((s) => s.patchEdge);
  const refreshGraph = useWorkspace((s) => s.refreshGraph);

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const targetNodeId = useMemo(() => {
    if (selectedNode?.type === 'claim') return selectedNode.id;
    if (selectedEdge) {
      const targetClaim = nodes.find((n) => n.id === selectedEdge.target && n.type === 'claim');
      return targetClaim?.id ?? selectedEdge.target;
    }
    return null;
  }, [nodes, selectedEdge, selectedNode]);

  const [why, setWhy] = useState<WhyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingEdge, setEditingEdge] = useState(false);

  const loadWhy = useCallback(async () => {
    if (!targetNodeId) {
      setWhy(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.getWhy(targetNodeId);
      setWhy(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Why details');
    } finally {
      setLoading(false);
    }
  }, [targetNodeId]);

  useEffect(() => {
    void loadWhy();
  }, [loadWhy]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        selectNode(null);
        selectEdge(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectEdge, selectNode]);

  if (!targetNodeId) return null;

  const activeEdge =
    selectedEdge ??
    edges.find((e) => e.target === targetNodeId && ['supports', 'contradicts'].includes(e.relation)) ??
    null;

  const labelStyle = (lbl: string) => {
    if (lbl === 'observed') return 'border-[#5fbf8a] text-[#5fbf8a]';
    if (lbl === 'inferred') return 'border-[#e8a33d] text-[#e8a33d]';
    return 'border-[#6aa7e8] text-[#6aa7e8]';
  };

  return (
    <div className="flex flex-col p-3.5 text-sm">
      <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#e8a33d]">
          Why? Explainability
        </h2>
        <button
          type="button"
          onClick={() => {
            selectNode(null);
            selectEdge(null);
          }}
          title="Close (Esc)"
          className="rounded p-1 text-[var(--mut)] hover:bg-[var(--surface)] hover:text-[var(--tx)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {loading && <p className="mt-4 text-xs text-[var(--mut)]">Loading evidence &amp; formula...</p>}

      {error && (
        <div className="mt-3 rounded-lg border border-[#e5645c] bg-[#2a1717] p-2.5 text-xs">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadWhy()}
            className="mt-2 rounded border border-[#e5645c] px-2 py-0.5 hover:bg-[#e5645c]/20"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && why && (
        <div className="mt-3 space-y-4">
          {/* 1. One-line verdict */}
          <div className="rounded-lg border border-[#e8a33d]/50 bg-[var(--bg)] p-2.5 text-xs font-medium text-[var(--tx)]">
            {why.verdict}
          </div>

          {/* 2 & 3. Evidence list with Observed/Inferred/Associated + EvidenceChip + Highlighted quote */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)]">
              Evidence ({why.evidence.length})
            </h3>
            {why.evidence.length === 0 ? (
              <p className="text-xs text-[var(--mut)]">No validated quotes or stored runs yet.</p>
            ) : (
              why.evidence.map((ev, idx) => {
                const src = nodes.find((n) => n.id === ev.source_node_id);
                const chipName = src ? src.title.slice(0, 22) : ev.source_node_id;
                return (
                  <div
                    key={`${ev.edge_id ?? ev.source_node_id}-${idx}`}
                    className="space-y-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${labelStyle(
                          ev.label,
                        )}`}
                      >
                        {ev.label}
                      </span>
                      {ev.simulated && <SimulatedTag />}
                      <EvidenceChip
                        nodeId={ev.source_node_id}
                        label={chipName}
                        page={ev.page}
                        onJump={(id) => focusNode(id)}
                      />
                    </div>
                    {ev.quote && (
                      <blockquote className="rounded border-l-2 border-[#e8a33d] bg-[var(--panel)] px-2 py-1.5 font-mono text-[11px] leading-relaxed text-[var(--tx)]">
                        <mark className="bg-[#e8a33d]/20 px-0.5 text-[var(--tx)]">{ev.quote}</mark>
                      </blockquote>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {/* 4. Confidence & Evidence meters + formula steps */}
          <section className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
            <ConfidenceMeter value={why.confidence} />
            <EvidenceMeter value={why.evidence_strength} />
            <div className="mt-2 space-y-1 border-t border-[var(--line)] pt-2">
              {why.formula_steps.map((step, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--mut)]">{step.label}</span>
                  <span className="font-mono font-medium">
                    {step.delta >= 0 ? `+${step.delta.toFixed(2)}` : step.delta.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Actions: Accept, Reject, Edit, Re-run Skeptic, Open in focused view */}
          <section className="space-y-2 border-t border-[var(--line)] pt-3">
            {activeEdge && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void patchEdge(activeEdge.id, { status: 'accepted' }).then(loadWhy)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#5fbf8a] px-2.5 py-1 text-xs font-semibold text-[#111] hover:opacity-90"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => void patchEdge(activeEdge.id, { status: 'rejected' }).then(loadWhy)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e5645c] px-2.5 py-1 text-xs text-[#e5645c] hover:bg-[#e5645c]/15"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => setEditingEdge((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs hover:border-[#e8a33d]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
            )}

            {editingEdge && activeEdge && (
              <select
                aria-label="Edit edge relation"
                value={activeEdge.relation}
                onChange={(e) => {
                  setEditingEdge(false);
                  void patchEdge(activeEdge.id, { relation: e.target.value, status: 'accepted' }).then(
                    loadWhy,
                  );
                }}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
              >
                {EDGE_RELATIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void refreshGraph().then(loadWhy)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs hover:border-[#e8a33d]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-run Skeptic
              </button>
              <button
                type="button"
                onClick={() => focusNode(targetNodeId)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs hover:border-[#e8a33d]"
              >
                <Focus className="h-3.5 w-3.5" />
                Open in focused view
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
