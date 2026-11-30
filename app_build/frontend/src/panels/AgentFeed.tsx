import { useState } from 'react';
import { Check, CornerDownRight, WifiOff, X } from 'lucide-react';
import { SimulatedTag } from '../components/SimulatedTag';
import { useWorkspace } from '../store/useWorkspace';

export function AgentFeed() {
  const events = useWorkspace((s) => s.events);
  const wsStatus = useWorkspace((s) => s.wsStatus);
  const decideApproval = useWorkspace((s) => s.decideApproval);
  const redirectApproval = useWorkspace((s) => s.redirectApproval);
  const [instructions, setInstructions] = useState<Record<string, string>>({});

  const ordered = [...events].reverse();

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto p-3 text-xs">
      {wsStatus !== 'live' && (
        <div className="flex items-center gap-1.5 rounded-lg border border-[#e8a33d] bg-[#2a2412] px-2.5 py-1.5 text-[#e8a33d]">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>WebSocket {wsStatus}...</span>
        </div>
      )}

      {ordered.length === 0 ? (
        <p className="py-6 text-center text-[var(--mut)]">
          No agent events yet. Load demo papers or add a paper to start.
        </p>
      ) : (
        ordered.map((ev) => {
          const isPending = ev.status === 'pending' && Boolean(ev.approval_id);
          const aid = ev.approval_id ?? '';
          const instr = instructions[aid] ?? '';

          return (
            <div
              key={`${ev.id}-${ev.ts}`}
              className={`rounded-lg border p-2.5 font-mono ${
                isPending
                  ? 'border-[#e8a33d] bg-[#2a2412]'
                  : 'border-[var(--line)] bg-[var(--bg)]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <b className="text-[#e8a33d]">{ev.agent}</b>
                <span className="font-sans text-[var(--tx)]">{ev.action}</span>
                <span className="ml-auto rounded-full border border-[var(--line)] px-1.5 py-0.5 text-[10px] text-[var(--mut)]">
                  {ev.status}
                </span>
                {ev.simulated && <SimulatedTag />}
              </div>

              {ev.detail && !isPending && (
                <p className="mt-1 break-all text-[11px] text-[var(--mut)]">{ev.detail.slice(0, 180)}</p>
              )}

              {isPending && (
                <div className="mt-2 space-y-2 border-t border-[#e8a33d]/30 pt-2 font-sans">
                  <div className="rounded bg-[var(--bg)] p-2 font-mono text-[11px] text-[#e8a33d]">
                    $ python experiment.py --config {ev.detail}
                  </div>
                  <input
                    value={instr}
                    onChange={(e) => setInstructions((prev) => ({ ...prev, [aid]: e.target.value }))}
                    placeholder="Redirect instruction (e.g. lr=0.05 epochs=10)"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs focus:border-[#e8a33d] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void decideApproval(aid, 'approve')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#5fbf8a] px-2.5 py-1 text-xs font-semibold text-[#111] hover:opacity-90"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={!instr.trim()}
                      onClick={() => void redirectApproval(aid, instr.trim())}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e8a33d] px-2.5 py-1 text-xs text-[#e8a33d] hover:bg-[#e8a33d]/15 disabled:opacity-40"
                    >
                      <CornerDownRight className="h-3.5 w-3.5" />
                      Redirect
                    </button>
                    <button
                      type="button"
                      onClick={() => void decideApproval(aid, 'reject')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e5645c] px-2.5 py-1 text-xs text-[#e5645c] hover:bg-[#e5645c]/15"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
