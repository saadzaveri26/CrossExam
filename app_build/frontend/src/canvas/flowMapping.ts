import type { ApiEdge, ApiNode } from '../api/client';
import type { CrossExamEdge } from './edges/EvidenceEdge';
import type { CrossExamNode } from './nodes/CustomNodes';

const TYPE_COL_X: Record<string, number> = {
  paper: 40,
  dataset: 40,
  code: 40,
  note: 40,
  claim: 340,
  experiment: 640,
  scar: 940,
  success: 940,
};

const KNOWN_NODE_TYPES = new Set([
  'paper',
  'claim',
  'experiment',
  'scar',
  'success',
  'note',
  'dataset',
  'code',
]);

const KNOWN_EDGE_TYPES = new Set([
  'supports',
  'contradicts',
  'related',
  'failed_because',
  'failed-because',
  'fixed_by',
  'derived-from',
]);

/** Filter API nodes by timeline cutoff and optional node ID allow-list. */
export function filterVisibleNodes(
  apiNodes: ApiNode[],
  timelineCutoff: number | null,
  filterNodeIds?: Set<string>,
): ApiNode[] {
  return apiNodes.filter(
    (n) =>
      (timelineCutoff === null ||
        typeof n.created !== 'number' ||
        !Number.isFinite(n.created) ||
        n.created <= timelineCutoff) &&
      (!filterNodeIds || filterNodeIds.has(String(n.id))),
  );
}

/** Map API nodes to React Flow nodes with position and ID sanitization. */
export function computeFlowNodes(apiNodes: ApiNode[]): CrossExamNode[] {
  const counts: Record<number, number> = {};
  return apiNodes.map((n) => {
    const colX = TYPE_COL_X[n.type] ?? 40;
    const row = counts[colX] ?? 0;
    counts[colX] = row + 1;

    // Sanitise positions: use saved x/y only if both are finite and reasonable
    const rawX = n.x;
    const rawY = n.y;
    const hasValidPos =
      typeof rawX === 'number' &&
      typeof rawY === 'number' &&
      Number.isFinite(rawX) &&
      Number.isFinite(rawY) &&
      Math.abs(rawX) < 100_000 &&
      Math.abs(rawY) < 100_000;

    return {
      id: String(n.id),
      type: KNOWN_NODE_TYPES.has(n.type) ? n.type : 'note',
      initialWidth: 240,
      initialHeight: 110,
      position: hasValidPos
        ? { x: rawX, y: rawY }
        : { x: colX, y: 40 + row * 145 },
      data: { node: n },
    };
  });
}

/** Map API edges to React Flow edges, dropping rejected edges or edges with missing endpoints. */
export function computeFlowEdges(apiEdges: ApiEdge[], visibleNodeIds: Set<string>): CrossExamEdge[] {
  return apiEdges
    .filter(
      (e) =>
        e.status !== 'rejected' &&
        visibleNodeIds.has(String(e.source)) &&
        visibleNodeIds.has(String(e.target)),
    )
    .map((e) => ({
      id: String(e.id),
      source: String(e.source),
      target: String(e.target),
      type: KNOWN_EDGE_TYPES.has(e.relation) ? e.relation : 'related',
      data: { edge: e },
    }));
}
