import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Database,
  FileText,
  FlaskConical,
  MessageSquareText,
  Scale,
} from 'lucide-react';
import type { ApiNode } from '../../api/client';
import { ConfidenceMeter } from '../../components/ConfidenceMeter';
import { EvidenceMeter } from '../../components/EvidenceMeter';
import { SimulatedTag } from '../../components/SimulatedTag';

export interface CrossExamNodeData extends Record<string, unknown> {
  node: ApiNode;
}

export type CrossExamNode = Node<CrossExamNodeData>;

const TYPE_STYLE: Record<string, { border: string; badge: string; text: string }> = {
  paper: { border: 'border-[#6aa7e8]', badge: 'text-[#6aa7e8]', text: 'paper' },
  claim: { border: 'border-[#e8a33d]', badge: 'text-[#e8a33d]', text: 'claim' },
  experiment: { border: 'border-[#b392e8]', badge: 'text-[#b392e8]', text: 'experiment' },
  scar: { border: 'border-[#e5645c]', badge: 'text-[#e5645c]', text: 'scar' },
  success: { border: 'border-[#5fbf8a]', badge: 'text-[#5fbf8a]', text: 'success' },
  note: { border: 'border-[#8b93a0]', badge: 'text-[#8b93a0]', text: 'note' },
  dataset: { border: 'border-[#4fc3c3]', badge: 'text-[#4fc3c3]', text: 'dataset' },
  code: { border: 'border-[#c3b24f]', badge: 'text-[#c3b24f]', text: 'code' },
};

function renderTypeIcon(type: string) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (type) {
    case 'paper':
      return <FileText className={cls} />;
    case 'claim':
      return <Scale className={cls} />;
    case 'experiment':
      return <FlaskConical className={cls} />;
    case 'scar':
      return <AlertTriangle className={cls} />;
    case 'success':
      return <CheckCircle2 className={cls} />;
    case 'dataset':
      return <Database className={cls} />;
    case 'code':
      return <Code2 className={cls} />;
    default:
      return <MessageSquareText className={cls} />;
  }
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

const BaseNodeCard = memo(function BaseNodeCard({ data, selected }: NodeProps<CrossExamNode>) {
  const apiNode = data.node;
  const meta = apiNode.metadata ?? {};
  const style = TYPE_STYLE[apiNode.type] ?? TYPE_STYLE.note;
  const tags = (apiNode.tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 3);

  const confidence = num(meta.confidence);
  const evidenceStrength = num(meta.evidence_strength);
  const reproScore = num(meta.reproducibility_score);
  const cause = str(meta.cause);
  const timeLost = num(meta.time_lost);
  const gap = num(meta.gap);
  const statusBadge =
    apiNode.type === 'claim'
      ? meta.stale === true || meta.status === 'stale'
        ? 'stale'
        : confidence !== null && confidence >= 0.65
          ? 'supported'
          : confidence !== null && confidence <= 0.4
            ? 'disputed'
            : 'untested'
      : str(meta.status);

  const badgeColor =
    statusBadge === 'supported'
      ? 'border-[#5fbf8a] text-[#5fbf8a]'
      : statusBadge === 'disputed'
        ? 'border-[#e5645c] text-[#e5645c]'
        : statusBadge === 'stale'
          ? 'border-[#e8a33d] text-[#e8a33d]'
          : 'border-[#2a323d] text-[#8b93a0]';

  return (
    <div
      className={`w-60 rounded-xl border bg-[var(--panel)] p-2.5 text-[var(--tx)] shadow-md transition-shadow ${style.border} ${
        selected ? 'ring-2 ring-[#e8a33d]' : ''
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-[#8b93a0]" />

      <div className="flex items-center justify-between gap-1.5 text-[11px] uppercase tracking-wider">
        <span className={`inline-flex items-center gap-1 font-semibold ${style.badge}`}>
          {renderTypeIcon(apiNode.type)}
          {style.text}
        </span>
        <div className="flex items-center gap-1">
          {meta.simulated === true && <SimulatedTag />}
          {apiNode.type === 'paper' && reproScore !== null && (
            <span className="rounded-full border border-[#5fbf8a] px-1.5 py-0.2 text-[10px] text-[#5fbf8a]">
              repro {Math.round(reproScore * 100)}%
            </span>
          )}
          {statusBadge && (
            <span className={`rounded-full border px-1.5 py-0.2 text-[10px] ${badgeColor}`}>
              {statusBadge}
            </span>
          )}
        </div>
      </div>

      <div className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug">{apiNode.title}</div>

      {apiNode.preview && (
        <p className="mt-1 line-clamp-2 text-[11px] text-[#8b93a0]">{apiNode.preview}</p>
      )}

      {apiNode.link && (
        <p className="mt-1 truncate text-[10px] text-[#6aa7e8]">{apiNode.link}</p>
      )}

      {apiNode.type === 'scar' && cause && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#e5645c]">
          <span className="truncate">{cause}</span>
          {timeLost !== null && <span className="shrink-0">{Math.round(timeLost)}s lost</span>}
        </div>
      )}

      {apiNode.type === 'success' && gap !== null && (
        <div className="mt-1 text-[11px] text-[#5fbf8a]">gap {gap.toFixed(1)} pts</div>
      )}

      {apiNode.type === 'claim' && (
        <div className="mt-2 space-y-1.5">
          <ConfidenceMeter value={confidence} compact />
          <EvidenceMeter value={evidenceStrength} compact />
        </div>
      )}

      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[10px] text-[var(--mut)]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-[#8b93a0]" />
    </div>
  );
});

export const PaperNode = BaseNodeCard;
export const ClaimNode = BaseNodeCard;
export const ExperimentNode = BaseNodeCard;
export const ScarNode = BaseNodeCard;
export const SuccessNode = BaseNodeCard;
export const NoteNode = BaseNodeCard;
export const DatasetNode = BaseNodeCard;
export const CodeNode = BaseNodeCard;
