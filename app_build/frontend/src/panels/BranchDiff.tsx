import { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, GitMerge, Trash2, X } from 'lucide-react';
import { api, type DiffItem } from '../api/client';
import { useWorkspace } from '../store/useWorkspace';

export function BranchDiff() {
  const diffOpen = useWorkspace((s) => s.diffOpen);
  const setDiffOpen = useWorkspace((s) => s.setDiffOpen);
  const activeWorkspaceId = useWorkspace((s) => s.activeWorkspaceId);
  const branches = useWorkspace((s) => s.branches);
  const activeBranchId = useWorkspace((s) => s.activeBranchId);
  const mergeBranch = useWorkspace((s) => s.mergeBranch);
  const discardBranch = useWorkspace((s) => s.discardBranch);

  const mainBranch = branches.find((b) => b.parent_id === null) ?? branches[0];
  const otherBranches = branches.filter((b) => mainBranch && b.id !== mainBranch.id);
  const [compareId, setCompareId] = useState<string>('');
  const [items, setItems] = useState<DiffItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetBranchId =
    otherBranches.find((b) => b.id === compareId)?.id ??
    otherBranches.find((b) => b.id === activeBranchId)?.id ??
    otherBranches[otherBranches.length - 1]?.id ??
    '';

  const loadDiff = useCallback(async () => {
    if (!diffOpen || !activeWorkspaceId || !mainBranch || !targetBranchId) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setItems(await api.getDiff(activeWorkspaceId, mainBranch.id, targetBranchId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load diff');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, diffOpen, mainBranch, targetBranchId]);

  useEffect(() => {
    void loadDiff();
  }, [loadDiff]);

  useEffect(() => {
    if (!diffOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDiffOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [diffOpen, setDiffOpen]);

  if (!diffOpen) return null;

  const targetBranch = otherBranches.find((b) => b.id === targetBranchId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-6">
      <div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border border-[var(--line)] bg-[var(--panel)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#e8a33d]">
              Branch &amp; Diff
            </h2>
            {otherBranches.length > 0 && (
              <select
                aria-label="Compare branch"
                value={targetBranchId}
                onChange={(e) => setCompareId(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs"
              >
                {otherBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {mainBranch?.name ?? 'main'} vs {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            {targetBranch && (
              <>
                <button
                  type="button"
                  onClick={() => void mergeBranch(targetBranch.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#5fbf8a] px-3 py-1 text-xs font-semibold text-[#111] hover:opacity-90"
                >
                  <GitMerge className="h-3.5 w-3.5" />
                  Merge
                </button>
                <button
                  type="button"
                  onClick={() => setDiffOpen(false)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs hover:border-[#e8a33d]"
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Discard branch '${targetBranch.name}'? Events are kept for replay.`)) {
                      void discardBranch(targetBranch.id);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e5645c] px-3 py-1 text-xs text-[#e5645c] hover:bg-[#e5645c]/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Discard
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setDiffOpen(false)}
              title="Close (Esc)"
              className="rounded p-1 text-[var(--mut)] hover:bg-[var(--surface)] hover:text-[var(--tx)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-sm">
          {!targetBranch && (
            <p className="py-8 text-center text-[var(--mut)]">
              No forked branches yet. Use &ldquo;Fork branch &amp; re-run&rdquo; in the sidebar first.
            </p>
          )}
          {targetBranch && loading && (
            <p className="py-8 text-center text-[var(--mut)]">Computing branch diff...</p>
          )}
          {targetBranch && error && (
            <div className="rounded-lg border border-[#e5645c] bg-[#2a1717] p-3 text-xs">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadDiff()}
                className="mt-2 rounded border border-[#e5645c] px-2 py-0.5"
              >
                Retry
              </button>
            </div>
          )}
          {targetBranch && !loading && !error && items.length === 0 && (
            <p className="py-8 text-center text-[var(--mut)]">
              Waiting for branch experiment runs to finish...
            </p>
          )}
          {targetBranch && !loading && !error && items.length > 0 && (
            <div className="space-y-4">
              {items.map((item, idx) => {
                const base = item.run ?? item.a;
                const branch = item.branch ?? item.b;
                const rep = item.reported_value ?? item.reported;
                const delta = branch.accuracy - base.accuracy;
                const up = delta >= 0;

                return (
                  <div key={idx} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium text-[var(--tx)]">{item.claim}</h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs ${
                          up
                            ? 'border-[#5fbf8a] text-[#5fbf8a]'
                            : 'border-[#e5645c] text-[#e5645c]'
                        }`}
                      >
                        {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {up ? '+' : ''}
                        {delta.toFixed(1)} pts
                      </span>
                    </div>

                    <table className="mt-3 w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--line)] text-left text-[10px] uppercase text-[var(--mut)]">
                          <th className="py-1.5">Metric / Config</th>
                          <th className="py-1.5">Reported</th>
                          <th className="py-1.5">{mainBranch?.name ?? 'main'}</th>
                          <th className="py-1.5">{targetBranch.name}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[var(--line)]/60">
                          <td className="py-2 font-medium">Accuracy</td>
                          <td className="py-2 font-mono">{rep != null ? `${rep}%` : 'n/a'}</td>
                          <td className="py-2 font-mono">
                            {base.accuracy.toFixed(1)}%
                            {base.gap != null && (
                              <span className="ml-1 text-[10px] text-[var(--mut)]">
                                (gap {base.gap.toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td className="py-2 font-mono">
                            {branch.accuracy.toFixed(1)}%
                            {branch.gap != null && (
                              <span className="ml-1 text-[10px] text-[var(--mut)]">
                                (gap {branch.gap.toFixed(1)})
                              </span>
                            )}
                          </td>
                        </tr>
                        {Object.entries(item.changed).map(([k, [v1, v2]]) => (
                          <tr key={k} className="border-b border-[var(--line)]/60">
                            <td className="py-1.5 font-mono text-[var(--mut)]">{k}</td>
                            <td className="py-1.5 text-[var(--mut)]">—</td>
                            <td className="py-1.5 font-mono">{JSON.stringify(v1)}</td>
                            <td className="py-1.5 font-mono text-[#e8a33d]">{JSON.stringify(v2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <p className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-2.5 text-xs text-[var(--tx)]">
                      {item.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
