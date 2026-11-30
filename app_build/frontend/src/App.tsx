import { useEffect, useMemo } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
} from '@xyflow/react';
import { GitBranch, Layers, Plus, RefreshCw } from 'lucide-react';
import { createWsClient } from './api/ws';
import { useWorkspace } from './store/useWorkspace';

const nodeTypes = {};
const edgeTypes = {};

function CanvasShell() {
  const {
    workspaces,
    activeWorkspaceId,
    branches,
    activeBranchId,
    nodes: apiNodes,
    edges: apiEdges,
    wsStatus,
    loading,
    error,
    init,
    selectWorkspace,
    createWorkspace,
    selectBranch,
    refreshGraph,
    setWsStatus,
    pushEvent,
  } = useWorkspace();

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    const disconnect = createWsClient({
      onEvent: (ev) => {
        pushEvent(ev);
        void refreshGraph();
      },
      onStatusChange: setWsStatus,
    });
    return disconnect;
  }, [pushEvent, refreshGraph, setWsStatus]);

  const flowNodes: Node[] = useMemo(
    () =>
      apiNodes.map((n, idx) => ({
        id: n.id,
        position: { x: n.x ?? 80 + (idx % 4) * 240, y: n.y ?? 80 + Math.floor(idx / 4) * 120 },
        data: { label: `[${n.type}] ${n.title}` },
      })),
    [apiNodes],
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      apiEdges
        .filter((e) => e.status !== 'rejected')
        .map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.relation,
        })),
    [apiEdges],
  );

  const handleNewWorkspace = () => {
    const name = window.prompt('Workspace name', 'My research');
    if (name?.trim()) {
      void createWorkspace(name.trim());
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#0f1419] text-[#e7e2d6]">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-[#2a323d] bg-[#171d25] px-4">
        <span className="font-serif text-lg font-bold tracking-wide">
          Cross<span className="text-[#e8a33d]">Exam</span>
        </span>

        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-[#8b93a0]" />
          <select
            aria-label="Workspace"
            className="rounded-lg border border-[#2a323d] bg-[#0f1419] px-2.5 py-1 text-sm focus:border-[#e8a33d] focus:outline-none"
            value={activeWorkspaceId ?? ''}
            onChange={(e) => void selectWorkspace(e.target.value)}
            disabled={!workspaces.length}
          >
            {workspaces.length ? (
              workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))
            ) : (
              <option value="">No workspaces</option>
            )}
          </select>
          <button
            type="button"
            onClick={handleNewWorkspace}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#222b36] px-2.5 py-1 text-sm hover:border-[#e8a33d]"
          >
            <Plus className="h-3.5 w-3.5" />
            Workspace
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <GitBranch className="h-4 w-4 text-[#8b93a0]" />
          <select
            aria-label="Branch"
            className="rounded-lg border border-[#2a323d] bg-[#0f1419] px-2.5 py-1 text-sm focus:border-[#e8a33d] focus:outline-none"
            value={activeBranchId ?? ''}
            onChange={(e) => void selectBranch(e.target.value)}
            disabled={!branches.length}
          >
            {branches.length ? (
              branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))
            ) : (
              <option value="">main</option>
            )}
          </select>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              wsStatus === 'live'
                ? 'border-[#5fbf8a] text-[#5fbf8a]'
                : 'border-[#e8a33d] text-[#e8a33d]'
            }`}
          >
            {wsStatus}
          </span>
          <button
            type="button"
            onClick={() => void refreshGraph()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#222b36] px-2.5 py-1 text-xs hover:border-[#e8a33d]"
            title="Refresh graph"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between border-b border-[#e5645c] bg-[#2a1717] px-4 py-2 text-sm text-[#e7e2d6]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void init()}
            className="rounded border border-[#e5645c] px-2 py-0.5 text-xs hover:bg-[#e5645c]/20"
          >
            Retry
          </button>
        </div>
      )}

      <main className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          colorMode="dark"
          fitView
        >
          <Background />
          <MiniMap />
          <Controls />
        </ReactFlow>

        {!loading && flowNodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="pointer-events-auto rounded-xl border border-[#2a323d] bg-[#171d25]/95 px-6 py-5 text-center shadow-lg">
              <p className="text-base font-medium">Empty research canvas</p>
              <p className="mt-1 text-sm text-[#8b93a0]">
                Select or create a workspace to start mapping papers, claims, and experiments.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <CanvasShell />
    </ReactFlowProvider>
  );
}
