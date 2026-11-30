import type { NodeTypes } from '@xyflow/react';
import {
  ClaimNode,
  CodeNode,
  DatasetNode,
  ExperimentNode,
  NoteNode,
  PaperNode,
  ScarNode,
  SuccessNode,
} from './nodes/CustomNodes';

export const nodeTypes: NodeTypes = {
  paper: PaperNode,
  claim: ClaimNode,
  experiment: ExperimentNode,
  scar: ScarNode,
  success: SuccessNode,
  note: NoteNode,
  dataset: DatasetNode,
  code: CodeNode,
};
