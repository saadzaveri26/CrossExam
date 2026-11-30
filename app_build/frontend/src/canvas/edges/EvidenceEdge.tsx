import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  GitCommitHorizontal,
  Pencil,
  Wrench,
  X,
} from 'lucide-react';
import type { ApiEdge } from '../../api/client';
import { useWorkspace } from '../../store/useWorkspace';

export interface EvidenceEdgeData extends Record<string, unknown> {
  edge: ApiEdge;
}

export type CrossExamEdge = Edge<EvidenceEdgeData>;

const EDGE_RELATIONS = ['supports', 'contradicts', 'related', 'failed_because', 'fixed_by'] as const;

function relationStyle(relation: string, status: string) {
  const dotted = status === 'suggested' ? '3 3' : undefined;
  switch (relation) {
    case 'supports':
      return { color: '#5fbf8a', dash: dotted, width: 2.5, Icon: Check, text: 'supports' };
    case 'contradicts':
      return {
        color: '#e5645c',
        dash: dotted ?? '6 4',
        width: 2.5,
        Icon: X,
        text: 'contradicts',
      };
    case 'failed_because':
    case 'failed-because':
      return {
        color: '#b392e8',
        dash: dotted ?? '5 4',
        width: 2,
        Icon: AlertTriangle,
        text: 'failed_because',
      };
    case 'fixed_by':
      return { color: '#b392e8', dash: dotted, width: 2, Icon: Wrench, text: 'fixed_by' };
    case 'derived-from':
      return { color: '#6aa7e8', dash: dotted, width: 1.5, Icon: ArrowRight, text: 'derived-from' };
    default:
      return {
        color: 'var(--mut)',
        dash: dotted,
        width: 1.5,
        Icon: GitCommitHorizontal,
        text: relation || 'related',
      };
  }
}

export const EvidenceEdge = memo(function EvidenceEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<CrossExamEdge>) {
  const patchEdge = useWorkspace((s) => s.patchEdge);
  const [editing, setEditing] = useState(false);

  const apiEdge = data?.edge;
  const relation = apiEdge?.relation ?? 'related';
  const status = apiEdge?.status ?? 'accepted';
  const { color, dash, width, Icon, text } = relationStyle(relation, status);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: color,
          strokeWidth: selected ? width + 1 : width,
          strokeDasharray: dash,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan flex items-center gap-1 rounded-md border bg-[var(--bg)]/95 px-1.5 py-0.5 text-[10px] shadow"
        >
          <Icon className="h-3 w-3 shrink-0" style={{ color }} />
          <span style={{ color }}>{text}</span>

          {status === 'suggested' && !editing && (
            <span className="ml-1 inline-flex items-center gap-0.5 border-l border-[var(--line)] pl-1">
              <button
                type="button"
                title="Accept"
                onClick={(e) => {
                  e.stopPropagation();
                  void patchEdge(id, { status: 'accepted' });
                }}
                className="rounded px-1 text-[#5fbf8a] hover:bg-[#5fbf8a]/20"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Edit relation"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditing(true);
                }}
                className="rounded px-1 text-[#e8a33d] hover:bg-[#e8a33d]/20"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Reject"
                onClick={(e) => {
                  e.stopPropagation();
                  void patchEdge(id, { status: 'rejected' });
                }}
                className="rounded px-1 text-[#e5645c] hover:bg-[#e5645c]/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {editing && (
            <select
              aria-label="Edge relation"
              value={relation}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                setEditing(false);
                void patchEdge(id, { relation: e.target.value, status: 'accepted' });
              }}
              className="ml-1 rounded border border-[var(--line)] bg-[var(--panel)] px-1 py-0.5 text-[10px] text-[var(--tx)]"
            >
              {EDGE_RELATIONS.map((rel) => (
                <option key={rel} value={rel}>
                  {rel}
                </option>
              ))}
            </select>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
