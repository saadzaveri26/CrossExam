import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, type AgentScore } from '../api/client';

export function Leaderboard() {
  const [rows, setRows] = useState<AgentScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await api.getLeaderboard());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load leaderboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className="p-4 text-xs text-[var(--mut)]">Loading leaderboard...</p>;
  if (error) {
    return (
      <div className="m-3 rounded-lg border border-[#e5645c] bg-[#2a1717] p-3 text-xs">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 rounded border border-[#e5645c] px-2 py-0.5"
        >
          Retry
        </button>
      </div>
    );
  }
  if (rows.length === 0) {
    return <p className="p-4 text-xs text-[var(--mut)]">No agent scores recorded yet.</p>;
  }

  return (
    <div className="space-y-2 overflow-y-auto p-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[var(--mut)]">Agent performance</span>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded border border-[var(--line)] bg-[var(--surface)] p-1 hover:border-[#e8a33d]"
          title="Refresh leaderboard"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-[var(--line)] text-left text-[10px] uppercase text-[var(--mut)]">
            <th className="py-1.5">Agent</th>
            <th className="py-1.5">Tasks</th>
            <th className="py-1.5">Avg reward</th>
            <th className="py-1.5">CPU s</th>
            <th className="py-1.5">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.agent} className="border-b border-[var(--line)]/60">
              <td className="py-2 font-medium">{r.agent}</td>
              <td className="py-2 font-mono">{r.n}</td>
              <td className="py-2 font-mono">{r.avg.toFixed(2)}</td>
              <td className="py-2 font-mono">{(r.cost ?? 0).toFixed(1)}</td>
              <td className="py-2">
                <span
                  className={`rounded-full border px-1.5 py-0.5 text-[10px] ${
                    r.retired
                      ? 'border-[#e5645c] text-[#e5645c]'
                      : 'border-[#5fbf8a] text-[#5fbf8a]'
                  }`}
                >
                  {r.retired ? 'retired' : 'active'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
