import type { EdgeTypes } from '@xyflow/react';
import { EvidenceEdge } from './edges/EvidenceEdge';

export const edgeTypes: EdgeTypes = {
  supports: EvidenceEdge,
  contradicts: EvidenceEdge,
  related: EvidenceEdge,
  failed_because: EvidenceEdge,
  'failed-because': EvidenceEdge,
  fixed_by: EvidenceEdge,
  'derived-from': EvidenceEdge,
};
