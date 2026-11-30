import type { OnNodeDrag } from '@xyflow/react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import { useEffect } from 'react';
import { useWorkspace } from '../store/useWorkspace';
import { edgeTypes } from './edgeTypes';
import type { CrossExamEdge } from './edges/EvidenceEdge';
import { computeFlowEdges, computeFlowNodes, filterVisibleNodes } from './flowMapping';
import { nodeTypes } from './nodeTypes';
import type { CrossExamNode } from './nodes/CustomNodes';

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
    const visible = filterVisibleNodes(apiNodes, timelineCutoff, filterNodeIds);
    const flowNodes = computeFlowNodes(visible);
    setNodes(flowNodes);
    if (flowNodes.length > 0) {
      // Wait for React Flow to measure nodes before fitting
      const raf = requestAnimationFrame(() => {
        void fitView({ padding: 0.25, duration: 200 });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeBranchId, activeWorkspaceId, apiNodes, filterNodeIds, fitView, setNodes, timelineCutoff]);

  useEffect(() => {
    const visibleIds = new Set(
      filterVisibleNodes(apiNodes, timelineCutoff, filterNodeIds).map((n) => String(n.id)),
    );
    setEdges(computeFlowEdges(apiEdges, visibleIds));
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
