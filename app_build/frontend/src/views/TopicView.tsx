import { useMemo, useState } from 'react';
import { Canvas } from '../canvas/Canvas';
import { useWorkspace } from '../store/useWorkspace';

export function TopicView() {
  const nodes = useWorkspace((s) => s.nodes);
  const edges = useWorkspace((s) => s.edges);
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const selectNode = useWorkspace((s) => s.selectNode);

  const clusters = useMemo(() => {
    const set = new Set<number>();
    for (const n of nodes) {
      const c = n.metadata?.cluster;
      if (typeof c === 'number') set.add(c);
    }
    return [...set].sort((a, b) => a - b);
  }, [nodes]);

  const [activeCluster, setActiveCluster] = useState<number | null>(null);
  const chosenCluster = activeCluster !== null && clusters.includes(activeCluster) ? activeCluster : clusters[0] ?? null;

  const focusNodeIds = useMemo(() => {
    const ids = new Set<string>();
    if (selectedNodeId && nodes.some((n) => n.id === selectedNodeId)) {
      ids.add(selectedNodeId);
      for (const e of edges) {
        if (e.source === selectedNodeId) ids.add(e.target);
        if (e.target === selectedNodeId) ids.add(e.source);
      }
      return ids;
    }
    if (chosenCluster !== null) {
      for (const n of nodes) {
        if (n.metadata?.cluster === chosenCluster) {
          ids.add(n.id);
          for (const e of edges) {
            if (e.source === n.id) ids.add(e.target);
            if (e.target === n.id) ids.add(e.source);
          }
        }
      }
    }
    return ids;
  }, [chosenCluster, edges, nodes, selectedNodeId]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-xs">
        <span className="text-[var(--mut)]">Topic focus:</span>
        {clusters.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              selectNode(null);
              setActiveCluster(c);
            }}
            className={`rounded-lg border px-2.5 py-1 ${
              chosenCluster === c && !selectedNodeId
                ? 'border-[#e8a33d] bg-[#2a2412] text-[#e8a33d]'
                : 'border-[var(--line)] bg-[var(--bg)] hover:border-[#e8a33d]'
            }`}
          >
            Cluster {c}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-[var(--mut)]">
          {selectedNodeId ? 'Neighborhood of selected node' : `Showing ${focusNodeIds.size} node(s)`}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {focusNodeIds.size === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--mut)]">
            Select any node on the canvas or add 4+ papers to auto-cluster into topics.
          </div>
        ) : (
          <Canvas filterNodeIds={focusNodeIds} />
        )}
      </div>
    </div>
  );
}
