import { useEffect } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type OnNodeDrag,
} from '@xyflow/react';
import type { ApiNode } from '../api/client';
import { useWorkspace } from '../store/useWorkspace';
import { edgeTypes } from './edgeTypes';
import type { CrossExamEdge } from './edges/EvidenceEdge';
import { nodeTypes } from './nodeTypes';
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

function computeFlowNodes(apiNodes: ApiNode[]): CrossExamNode[] {
  const counts: Record<number, number> = {};
  return apiNodes.map((n) => {
    const colX = TYPE_COL_X[n.type] ?? 40;
    const row = counts[colX] ?? 0;
    counts[colX] = row + 1;
    return {
      id: n.id,
      type: n.type in nodeTypes ? n.type : 'note',
      initialWidth: 240,
      initialHeight: 110,
      position: {
        x: n.x ?? colX,
        y: n.y ?? 40 + row * 145,
      },
      data: { node: n },
    };
  });
}

export function Canvas({ filterNodeIds }: { filterNodeIds?: Set<string> } = {}) {
  const apiNodes = useWorkspace((s) => s.nodes);
  const apiEdges = useWorkspace((s) => s.edges);
  const timelineCutoff = useWorkspace((s) => s.timelineCutoff);
  const theme = useWorkspace((s) => s.theme);
  const loading = useWorkspace((s) => s.loading);
  const saveNodePosition = useWorkspace((s) => s.saveNodePosition);
  const selectNode = useWorkspace((s) => s.selectNode);
  const selectEdge = useWorkspace((s) => s.selectEdge);
  const focusNodeId = useWorkspace((s) => s.focusNodeId);
  const clearFocus = useWorkspace((s) => s.clearFocus);
  const activeWorkspaceId = useWorkspace((s) => s.activeWorkspaceId);
  const activeBranchId = useWorkspace((s) => s.activeBranchId);
  const { setCenter, fitView } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<CrossExamNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CrossExamEdge>([]);

  useEffect(() => {
    const visible = apiNodes.filter(
      (n) =>
        (timelineCutoff === null || n.created <= timelineCutoff) &&
        (!filterNodeIds || filterNodeIds.has(n.id)),
    );
    setNodes(computeFlowNodes(visible));
    if (visible.length > 0) {
      const t = window.setTimeout(() => {
        void fitView({ padding: 0.25, duration: 200 });
      }, 50);
      return () => window.clearTimeout(t);
    }
  }, [activeBranchId, activeWorkspaceId, apiNodes, filterNodeIds, fitView, setNodes, timelineCutoff]);

  useEffect(() => {
    const visibleIds = new Set(
      apiNodes
        .filter(
          (n) =>
            (timelineCutoff === null || n.created <= timelineCutoff) &&
            (!filterNodeIds || filterNodeIds.has(n.id)),
        )
        .map((n) => n.id),
    );
    setEdges(
      apiEdges
        .filter((e) => e.status !== 'rejected' && visibleIds.has(e.source) && visibleIds.has(e.target))
        .map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          type: e.relation in edgeTypes ? e.relation : 'related',
          data: { edge: e },
        })),
    );
  }, [apiEdges, apiNodes, filterNodeIds, setEdges, timelineCutoff]);

  useEffect(() => {
    if (!focusNodeId) return;
    const target = nodes.find((n) => n.id === focusNodeId);
    if (target) {
      void setCenter(target.position.x + 120, target.position.y + 60, { zoom: 1.15, duration: 300 });
    }
    clearFocus();
  }, [clearFocus, focusNodeId, nodes, setCenter]);

  const handleNodeDragStop: OnNodeDrag<CrossExamNode> = (_event, node) => {
    saveNodePosition(node.id, node.position.x, node.position.y);
  };

  return (
    <div className="absolute inset-0">
      <ReactFlow<CrossExamNode, CrossExamEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onNodeClick={(_e, node) => selectNode(node.id)}
        onEdgeClick={(_e, edge) => selectEdge(edge.id)}
        colorMode={theme}
        fitView
      >
        <Background />
        <MiniMap
          pannable
          zoomable
          nodeColor={theme === 'dark' ? '#3b4682' : '#6366f1'}
          maskColor={theme === 'dark' ? 'rgba(15, 20, 25, 0.7)' : 'rgba(226, 232, 240, 0.65)'}
        />
        <Controls />
      </ReactFlow>

      {!loading && nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="pointer-events-auto rounded-xl border border-[#2a323d] bg-[#171d25]/95 px-6 py-5 text-center shadow-lg">
            <p className="text-base font-medium">Empty research canvas</p>
            <p className="mt-1 text-sm text-[#8b93a0]">
              Add a paper, upload a PDF, create a node, or click Load demo papers on the left.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
