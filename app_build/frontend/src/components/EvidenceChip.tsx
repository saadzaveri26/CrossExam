interface EvidenceChipProps {
  nodeId: string;
  label: string;
  page?: number | null;
  onJump: (nodeId: string) => void;
}

export function EvidenceChip({ nodeId, label, page, onJump }: EvidenceChipProps) {
  const text = page != null ? `${label}, p.${page}` : label;
  return (
    <button
      type="button"
      onClick={() => onJump(nodeId)}
      title={`Jump to ${text}`}
      className="inline-flex items-center rounded-full border border-[#6aa7e8] bg-[#1d2530] px-2 py-0.5 text-[11px] font-medium text-[#6aa7e8] transition-colors hover:bg-[#263344]"
    >
      [{text}]
    </button>
  );
}
