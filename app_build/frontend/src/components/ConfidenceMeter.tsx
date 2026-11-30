interface ConfidenceMeterProps {
  value: number | null | undefined;
  compact?: boolean;
}

export function ConfidenceMeter({ value, compact = false }: ConfidenceMeterProps) {
  const safe = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : null;
  const pct = safe !== null ? Math.round(safe * 100) : 0;
  const barColor =
    safe === null ? '#555e6b' : safe > 0.6 ? '#5fbf8a' : safe > 0.4 ? '#e8a33d' : '#e5645c';

  return (
    <div>
      <div className={`flex justify-between ${compact ? 'text-[10px]' : 'text-xs'} text-[var(--mut)]`}>
        <span>Confidence</span>
        <span className="font-mono text-[var(--tx)]">{safe !== null ? safe.toFixed(2) : 'n/a'}</span>
      </div>
      <div className={`${compact ? 'h-1.5' : 'h-2'} w-full overflow-hidden rounded bg-[var(--bg)]`}>
        <div className="h-full transition-all duration-200" style={{ width: `${pct}%`, backgroundColor: barColor }} />
      </div>
    </div>
  );
}
