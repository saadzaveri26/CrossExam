import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, type BudgetResponse } from '../api/client';

export function BudgetPanel() {
  const [data, setData] = useState<BudgetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.getBudget());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load budget');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className="p-4 text-xs text-[var(--mut)]">Loading agent budgets...</p>;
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
  if (!data || data.agents.length === 0) {
    return <p className="p-4 text-xs text-[var(--mut)]">No budget data available.</p>;
  }

  return (
    <div className="space-y-3 overflow-y-auto p-3 text-xs">
      <div className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
        <div>
          <span className="text-[var(--mut)]">Session CPU</span>
          <p className="font-mono text-sm font-semibold">
            {data.total_used}s / {data.total_budget}s
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded border border-[var(--line)] bg-[var(--surface)] p-1.5 hover:border-[#e8a33d]"
          title="Refresh budget"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2">
        {data.agents.map((a) => {
          const pct = a.budget_secs > 0 ? Math.min(100, (a.used_secs / a.budget_secs) * 100) : 0;
          return (
            <div key={a.agent} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
              <div className="flex items-center justify-between">
                <b className="text-[var(--tx)]">{a.agent}</b>
                <span className="font-mono text-[var(--mut)]">
                  {a.used_secs}s / {a.budget_secs}s ({a.remaining_secs}s left)
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-[var(--panel)]">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: pct > 80 ? '#e5645c' : '#5fbf8a',
                  }}
                />
              </div>
              <div className="mt-1 text-[10px] text-[var(--mut)]">{a.tasks} task(s)</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
