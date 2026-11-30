import { Focus } from 'lucide-react';
import { useWorkspace } from '../store/useWorkspace';

export function ListView() {
  const nodes = useWorkspace((s) => s.nodes);
  const timelineCutoff = useWorkspace((s) => s.timelineCutoff);
  const selectNode = useWorkspace((s) => s.selectNode);
  const focusNode = useWorkspace((s) => s.focusNode);
  const setViewMode = useWorkspace((s) => s.setViewMode);

  const visible =
    timelineCutoff === null ? nodes : nodes.filter((n) => n.created <= timelineCutoff);

  if (visible.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-[var(--mut)]">
        No nodes in this workspace yet.
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto p-4 text-xs">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-[var(--line)] text-left text-[11px] uppercase text-[var(--mut)]">
            <th className="py-2 pr-3">Type</th>
            <th className="py-2 pr-3">Title</th>
            <th className="py-2 pr-3">Tags</th>
            <th className="py-2 pr-3">Confidence / Evidence</th>
            <th className="py-2 pr-3">Note / Preview</th>
            <th className="py-2 text-right">Canvas</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((n) => {
            const conf = typeof n.metadata?.confidence === 'number' ? n.metadata.confidence : null;
            const ev =
              typeof n.metadata?.evidence_strength === 'number'
                ? n.metadata.evidence_strength
                : null;
            return (
              <tr
                key={n.id}
                onClick={() => selectNode(n.id)}
                className="cursor-pointer border-b border-[var(--line)]/60 hover:bg-[var(--panel)]"
              >
                <td className="py-2 pr-3">
                  <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[10px] uppercase text-[#e8a33d]">
                    {n.type}
                  </span>
                </td>
                <td className="py-2 pr-3 font-medium">{n.title}</td>
                <td className="py-2 pr-3 text-[var(--mut)]">{n.tags || '—'}</td>
                <td className="py-2 pr-3 font-mono">
                  {conf !== null ? `${conf.toFixed(2)} / ${ev !== null ? ev.toFixed(2) : 'n/a'}` : '—'}
                </td>
                <td className="py-2 pr-3 text-[var(--mut)]">
                  {(n.note || n.preview).slice(0, 90) || '—'}
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewMode('graph');
                      focusNode(n.id);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-0.5 text-[11px] hover:border-[#e8a33d]"
                  >
                    <Focus className="h-3 w-3" />
                    Focus
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
