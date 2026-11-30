import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Play, RotateCcw } from 'lucide-react';
import { useWorkspace } from '../store/useWorkspace';

export function Timeline() {
  const events = useWorkspace((s) => s.events);
  const branches = useWorkspace((s) => s.branches);
  const setTimelineCutoff = useWorkspace((s) => s.setTimelineCutoff);

  const [collapsed, setCollapsed] = useState(false);
  const [cursor, setCursor] = useState<number>(events.length);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) {
      setCursor(events.length);
    }
  }, [events.length, playing]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= events.length) {
      setPlaying(false);
      setTimelineCutoff(null);
      return;
    }
    const t = window.setTimeout(() => {
      const next = cursor + 1;
      setCursor(next);
      setTimelineCutoff(next >= events.length ? null : events[next - 1]?.ts ?? null);
    }, 220);
    return () => window.clearTimeout(t);
  }, [cursor, events, playing, setTimelineCutoff]);

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches],
  );

  const lanes = useMemo(() => {
    const grouped = new Map<string, typeof events>();
    for (const ev of events) {
      const list = grouped.get(ev.branch_id) ?? [];
      list.push(ev);
      grouped.set(ev.branch_id, list);
    }
    return [...grouped.entries()];
  }, [events]);

  const handleScrub = (val: number) => {
    setPlaying(false);
    setCursor(val);
    if (val >= events.length || events.length === 0) {
      setTimelineCutoff(null);
    } else if (val === 0) {
      setTimelineCutoff(0);
    } else {
      setTimelineCutoff(events[val - 1]?.ts ?? null);
    }
  };

  return (
    <div className="shrink-0 border-t border-[var(--line)] bg-[var(--panel)] px-4 py-2 text-xs">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="inline-flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--mut)] hover:border-[#e8a33d]"
        >
          {collapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          Timeline ({cursor}/{events.length})
        </button>

        <input
          type="range"
          aria-label="Event timeline"
          min={0}
          max={Math.max(1, events.length)}
          value={events.length === 0 ? 1 : cursor}
          disabled={events.length === 0}
          onChange={(e) => handleScrub(Number(e.target.value))}
          className="h-1.5 flex-1 accent-[#e8a33d]"
        />

        <button
          type="button"
          disabled={events.length === 0}
          onClick={() => {
            setCursor(0);
            setTimelineCutoff(0);
            setPlaying(true);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs hover:border-[#e8a33d] disabled:opacity-40"
        >
          <Play className="h-3 w-3" />
          Replay
        </button>

        <button
          type="button"
          disabled={cursor >= events.length}
          onClick={() => handleScrub(events.length)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs hover:border-[#e8a33d] disabled:opacity-40"
          title="Reset to latest"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>

      {!collapsed && lanes.length > 0 && (
        <div className="mt-2 space-y-1 border-t border-[var(--line)]/60 pt-1.5">
          {lanes.map(([bid, list]) => (
            <div key={bid} className="flex items-center gap-2 text-[10px]">
              <span className="w-24 shrink-0 truncate rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[var(--mut)]">
                {branchMap.get(bid) ?? bid.slice(0, 8)}
              </span>
              <div className="flex flex-1 items-center gap-1 overflow-x-auto">
                {list.slice(-16).map((ev) => {
                  const active =
                    events.length === 0 ||
                    cursor >= events.length ||
                    ev.ts <= (events[cursor - 1]?.ts ?? 0);
                  return (
                    <span
                      key={ev.id}
                      title={`${ev.agent}: ${ev.action}`}
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        active ? 'bg-[#e8a33d]' : 'bg-[var(--line)]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
