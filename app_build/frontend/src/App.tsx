import { useEffect } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { GitBranch, GitCompare, Layers, Pause, Play, Plus, RefreshCw, X } from 'lucide-react';
import { createWsClient } from './api/ws';
import { Canvas } from './canvas/Canvas';
import { AgentFeed } from './panels/AgentFeed';
import { BranchDiff } from './panels/BranchDiff';
import { BudgetPanel } from './panels/BudgetPanel';
import { Leaderboard } from './panels/Leaderboard';
import { Sidebar } from './panels/Sidebar';
import { Timeline } from './panels/Timeline';
import { WhyPanel } from './panels/WhyPanel';
import { useWorkspace, type RightTab } from './store/useWorkspace';

const RIGHT_TABS: { id: RightTab; label: string }[] = [
  { id: 'why', label: 'Why' },
  { id: 'feed', label: 'Agent feed' },
  { id: 'budget', label: 'Budget' },
  { id: 'leaderboard', label: 'Leaderboard' },
];

function WorkspaceShell() {
  const {
    workspaces,
    activeWorkspaceId,
    branches,
    activeBranchId,
    rightTab,
    paused,
    wsStatus,
    loading,
    error,
    notice,
    init,
    selectWorkspace,
    createWorkspace,
    selectBranch,
    refreshGraph,
    togglePause,
    setRightTab,
    setDiffOpen,
    setWsStatus,
    pushEvent,
    clearNotice,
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
          <button
            type="button"
            onClick={() => setDiffOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#222b36] px-2.5 py-1 text-xs hover:border-[#e8a33d]"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#e8a33d]" />
            Branch Diff
          </button>

          <button
            type="button"
            onClick={() => void togglePause()}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              paused
                ? 'border-[#5fbf8a] bg-[#13261d] text-[#5fbf8a]'
                : 'border-[#e8a33d] bg-[#2a2412] text-[#e8a33d]'
            }`}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume agents' : 'Pause agents'}
          </button>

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

      {notice && (
        <div className="flex items-center justify-between border-b border-[#5fbf8a] bg-[#13261d] px-4 py-1.5 text-xs text-[#e7e2d6]">
          <span>{notice}</span>
          <button type="button" onClick={clearNotice} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-h-0 flex-1">
            <Canvas />
          </main>
          <Timeline />
        </div>

        <aside className="flex w-96 shrink-0 flex-col border-l border-[#2a323d] bg-[#171d25]">
          <div className="flex shrink-0 border-b border-[#2a323d] px-2 pt-2">
            {RIGHT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                  rightTab === t.id
                    ? 'border-[#e8a33d] text-[#e8a33d]'
                    : 'border-transparent text-[#8b93a0] hover:text-[#e7e2d6]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {rightTab === 'why' && (
              <WhyPanelOrEmpty />
            )}
            {rightTab === 'feed' && <AgentFeed />}
            {rightTab === 'budget' && <BudgetPanel />}
            {rightTab === 'leaderboard' && <Leaderboard />}
          </div>
        </aside>
      </div>

      <BranchDiff />
    </div>
  );
}

function WhyPanelOrEmpty() {
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspace((s) => s.selectedEdgeId);
  if (!selectedNodeId && !selectedEdgeId) {
    return (
      <p className="p-4 text-xs text-[#8b93a0]">
        Click any claim node or evidence edge on the canvas to inspect its Why explanation.
      </p>
    );
  }
  return <WhyPanel />;
}

export default function App() {
  return (
    <ReactFlowProvider>
      <WorkspaceShell />
    </ReactFlowProvider>
  );
}
