interface EvidenceMeterProps {
  value: number | null | undefined;
  compact?: boolean;
}

export function EvidenceMeter({ value, compact = false }: EvidenceMeterProps) {
  const safe = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : null;
  const pct = safe !== null ? Math.round(safe * 100) : 0;

  return (
    <div>
      <div className={`flex justify-between ${compact ? 'text-[10px]' : 'text-xs'} text-[var(--mut)]`}>
        <span>Evidence strength</span>
        <span className="font-mono text-[var(--tx)]">{safe !== null ? safe.toFixed(2) : 'n/a'}</span>
      </div>
      <div className={`${compact ? 'h-1.5' : 'h-2'} w-full overflow-hidden rounded bg-[var(--bg)]`}>
        <div
          className="h-full bg-[#6aa7e8] transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
