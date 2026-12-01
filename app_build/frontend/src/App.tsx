import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import {
  Download,
  GitBranch,
  GitCompare,
  Layers,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { api, type SearchHit } from './api/client';
import { createWsClient } from './api/ws';
import { Canvas } from './canvas/Canvas';
import { AgentFeed } from './panels/AgentFeed';
import { BranchDiff } from './panels/BranchDiff';
import { BudgetPanel } from './panels/BudgetPanel';
import { Leaderboard } from './panels/Leaderboard';
import { Sidebar } from './panels/Sidebar';
import { Timeline } from './panels/Timeline';
import { WhyPanel } from './panels/WhyPanel';
import { useWorkspace, type RightTab, type ViewMode } from './store/useWorkspace';
import { ListView } from './views/ListView';
import { TopicView } from './views/TopicView';

const CityView = lazy(() => import('./views/CityView'));

const RIGHT_TABS: { id: RightTab; label: string }[] = [
  { id: 'why', label: 'Why' },
  { id: 'feed', label: 'Agent feed' },
  { id: 'budget', label: 'Budget' },
  { id: 'leaderboard', label: 'Leaderboard' },
];

const VIEW_MODES: { id: ViewMode; label: string }[] = [
  { id: 'graph', label: 'Graph' },
  { id: 'topic', label: 'Topic' },
  { id: 'list', label: 'List' },
  { id: 'city', label: 'City' },
];

function WorkspaceShell() {
  const {
    workspaces,
    activeWorkspaceId,
    branches,
    activeBranchId,
    rightTab,
    viewMode,
    theme,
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
    focusNode,
    selectNode,
    selectEdge,
    setRightTab,
    setViewMode,
    toggleTheme,
    setDiffOpen,
    setWsStatus,
    pushEvent,
    clearNotice,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void init();
    void api.getConfig().then((c) => setDemoMode(c.demo_mode)).catch(() => {});
  }, [init]);

  const handleResetDemo = async () => {
    const token = window.prompt('Enter DEMO_ADMIN_TOKEN to reset the demo database:');
    if (!token?.trim()) return;
    setResettingDemo(true);
    try {
      await api.resetDemo(token.trim());
      await init();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to reset demo');
    } finally {
      setResettingDemo(false);
    }
  };

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const disconnect = createWsClient({
      onEvent: (ev) => {
        pushEvent(ev);
        // Debounce graph refresh: at most once per 500ms even if WS events are rapid
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void refreshGraph();
        }, 500);
      },
      onStatusChange: setWsStatus,
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      disconnect();
    };
  }, [pushEvent, refreshGraph, setWsStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === 'Escape') {
        setHits([]);
        selectNode(null);
        selectEdge(null);
        setDiffOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectEdge, selectNode, setDiffOpen]);

  useEffect(() => {
    if (!activeWorkspaceId || !query.trim()) {
      setHits([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearching(true);
      void api
        .searchNodes(activeWorkspaceId, query.trim(), activeBranchId)
        .then(setHits)
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeBranchId, activeWorkspaceId, query]);

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
  }, [theme]);

  const handleNewWorkspace = () => {
    const name = window.prompt('Workspace name', 'My research');
    if (name?.trim()) {
      void createWorkspace(name.trim());
    }
  };

  const handleExport = () => {
    if (!activeWorkspaceId) return;
    const qs = activeBranchId ? `?branch=${encodeURIComponent(activeBranchId)}` : '';
    window.open(`/api/workspaces/${activeWorkspaceId}/export.md${qs}`, '_blank');
  };

  const isDark = theme === 'dark';

  return (
    <div
      className={`flex h-screen flex-col ${
        isDark ? 'bg-[var(--bg)] text-[var(--tx)]' : 'bg-[#f5f3ee] text-[#1a1f26]'
      }`}
    >
      <header
        className={`flex h-12 shrink-0 items-center gap-2.5 border-b px-3 ${
          isDark ? 'border-[var(--line)] bg-[var(--panel)]' : 'border-[#d6d0c4] bg-[#ebe7de]'
        }`}
      >
        <span className="font-serif text-lg font-bold tracking-wide">
          Cross<span className="text-[#e8a33d]">Exam</span>
        </span>

        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-[var(--mut)]" />
          <select
            aria-label="Workspace"
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--tx)] focus:border-[#e8a33d] focus:outline-none"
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
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--tx)] hover:border-[#e8a33d]"
          >
            <Plus className="h-3.5 w-3.5" />
            WS
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <GitBranch className="h-4 w-4 text-[var(--mut)]" />
          <select
            aria-label="Branch"
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--tx)] focus:border-[#e8a33d] focus:outline-none"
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

        <div className="flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
          {VIEW_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`rounded-md px-2.5 py-0.5 transition-colors ${
                viewMode === m.id
                  ? 'bg-[#e8a33d] font-semibold text-[#111]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1.5 h-3.5 w-3.5 text-[var(--mut)]" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes (Ctrl+F)"
            className="w-44 rounded-lg border border-[var(--line)] bg-[var(--bg)] py-1 pl-7 pr-2 text-xs text-[var(--tx)] focus:border-[#e8a33d] focus:outline-none"
          />
          {(hits.length > 0 || searching) && query.trim() && (
            <div className="absolute left-0 top-8 z-30 w-64 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1 text-xs text-[var(--tx)] shadow-xl">
              {searching && <div className="px-2 py-1.5 text-[var(--mut)]">Searching...</div>}
              {hits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    if (viewMode !== 'city') setViewMode('graph');
                    focusNode(h.id);
                    setHits([]);
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[var(--surface)]"
                >
                  <span className="truncate">{h.title}</span>
                  <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--mut)]">
                    {h.score.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDiffOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--tx)] hover:border-[#e8a33d]"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#e8a33d]" />
            Diff
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={!activeWorkspaceId}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--tx)] hover:border-[#e8a33d] disabled:opacity-40"
            title="Export literature map (.md)"
          >
            <Download className="h-3.5 w-3.5" />
            Export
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
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1 text-[var(--tx)] hover:border-[#e8a33d]"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] ${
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
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1 text-xs text-[var(--tx)] hover:border-[#e8a33d]"
            title="Refresh graph"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {demoMode && (
        <div className="flex items-center justify-between border-b border-[#e8a33d]/40 bg-[#2a2412] px-4 py-1 text-xs text-[#f5d38a]">
          <span>
            Demo mode — public sandbox (rate-limited runs, 10 MB PDF limit, whitelisted datasets)
          </span>
          <button
            type="button"
            onClick={() => void handleResetDemo()}
            disabled={resettingDemo}
            className="rounded border border-[#e8a33d] px-2 py-0.5 text-[11px] font-medium text-[#e8a33d] hover:bg-[#e8a33d]/15 disabled:opacity-50"
          >
            {resettingDemo ? 'Resetting...' : 'Reset demo'}
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between border-b border-[#e5645c] bg-[#2a1717] px-4 py-2 text-sm text-[var(--tx)]">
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
        <div className="flex items-center justify-between border-b border-[#5fbf8a] bg-[#13261d] px-4 py-1.5 text-xs text-[var(--tx)]">
          <span>{notice}</span>
          <button type="button" onClick={clearNotice} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="relative min-h-0 flex-1">
            {viewMode === 'graph' && <Canvas />}
            {viewMode === 'topic' && <TopicView />}
            {viewMode === 'list' && <ListView />}
            {viewMode === 'city' && (
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center text-sm text-[var(--mut)]">
                    Loading 3D Research City...
                  </div>
                }
              >
                <CityView />
              </Suspense>
            )}
          </main>
          <Timeline />
        </div>

        <aside className="flex w-96 shrink-0 flex-col border-l border-[var(--line)] bg-[var(--panel)] text-[var(--tx)]">
          <div className="flex shrink-0 border-b border-[var(--line)] px-2 pt-2">
            {RIGHT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                  rightTab === t.id
                    ? 'border-[#e8a33d] text-[#e8a33d]'
                    : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {rightTab === 'why' && <WhyPanelOrEmpty />}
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
      <p className="p-4 text-xs text-[var(--mut)]">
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
