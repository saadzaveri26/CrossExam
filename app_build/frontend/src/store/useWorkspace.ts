import { create } from 'zustand';
import {
  api,
  type AgentEvent,
  type ApiEdge,
  type ApiNode,
  type Branch,
  type Workspace,
} from '../api/client';
import type { WsStatus } from '../api/ws';

const positionTimers = new Map<string, number>();

export type RightTab = 'why' | 'feed' | 'budget' | 'leaderboard';
export type ViewMode = 'graph' | 'topic' | 'list' | 'city';
export type ThemeMode = 'dark' | 'light';

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  branches: Branch[];
  activeBranchId: string | null;
  nodes: ApiNode[];
  edges: ApiEdge[];
  events: AgentEvent[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  focusNodeId: string | null;
  rightTab: RightTab;
  viewMode: ViewMode;
  theme: ThemeMode;
  diffOpen: boolean;
  paused: boolean;
  timelineCutoff: number | null;
  wsStatus: WsStatus;
  loading: boolean;
  error: string | null;
  notice: string | null;

  init: () => Promise<void>;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (name: string) => Promise<void>;
  selectBranch: (branchId: string) => Promise<void>;
  refreshGraph: () => Promise<void>;
  refreshEvents: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  togglePause: () => Promise<void>;
  decideApproval: (approvalId: string, decision: 'approve' | 'reject') => Promise<void>;
  redirectApproval: (approvalId: string, instruction: string) => Promise<void>;
  replicateClaim: (claimId: string) => Promise<void>;
  forkBranch: (name: string, overrides: Record<string, unknown>) => Promise<void>;
  mergeBranch: (branchId: string) => Promise<void>;
  discardBranch: (branchId: string) => Promise<void>;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  focusNode: (nodeId: string | null) => void;
  clearFocus: () => void;
  setRightTab: (tab: RightTab) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleTheme: () => void;
  setDiffOpen: (open: boolean) => void;
  setTimelineCutoff: (ts: number | null) => void;
  addPaper: (payload: { title: string; text: string; url: string }) => Promise<void>;
  uploadPdf: (file: File) => Promise<void>;
  loadDemo: () => Promise<void>;
  addNode: (payload: {
    type: string;
    title: string;
    preview: string;
    link?: string;
    tags?: string;
    note?: string;
  }) => Promise<void>;
  saveNodePosition: (nodeId: string, x: number, y: number) => void;
  patchEdge: (edgeId: string, payload: { status?: string; relation?: string }) => Promise<void>;
  setWsStatus: (status: WsStatus) => void;
  pushEvent: (event: AgentEvent) => void;
  clearNotice: () => void;
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  branches: [],
  activeBranchId: null,
  nodes: [],
  edges: [],
  events: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  focusNodeId: null,
  rightTab: 'feed',
  viewMode: 'graph',
  theme: 'dark',
  diffOpen: false,
  paused: false,
  timelineCutoff: null,
  wsStatus: 'connecting',
  loading: false,
  error: null,
  notice: null,

  init: async () => {
    set({ loading: true, error: null });
    try {
      const workspaces = await api.listWorkspaces();
      if (!workspaces.length) {
        set({
          workspaces: [],
          activeWorkspaceId: null,
          branches: [],
          activeBranchId: null,
          nodes: [],
          edges: [],
          loading: false,
        });
        return;
      }
      const activeWorkspaceId = get().activeWorkspaceId ?? workspaces[0].id;
      set({ workspaces, activeWorkspaceId });
      await Promise.all([get().refreshGraph(), get().refreshEvents(), get().refreshStatus()]);
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Failed to load workspaces' });
    }
  },

  selectWorkspace: async (workspaceId) => {
    set({
      activeWorkspaceId: workspaceId,
      activeBranchId: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      timelineCutoff: null,
      error: null,
    });
    await Promise.all([get().refreshGraph(), get().refreshEvents()]);
  },

  createWorkspace: async (name) => {
    set({ loading: true, error: null });
    try {
      const { id } = await api.createWorkspace(name);
      const workspaces = await api.listWorkspaces();
      set({
        workspaces,
        activeWorkspaceId: id,
        activeBranchId: null,
        selectedNodeId: null,
        selectedEdgeId: null,
        timelineCutoff: null,
      });
      await Promise.all([get().refreshGraph(), get().refreshEvents()]);
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Failed to create workspace' });
    }
  },

  selectBranch: async (branchId) => {
    set({ activeBranchId: branchId, selectedNodeId: null, selectedEdgeId: null, error: null });
    await get().refreshGraph();
  },

  refreshGraph: async () => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    set({ loading: true, error: null });
    try {
      const g = await api.getGraph(activeWorkspaceId, activeBranchId);
      set({
        nodes: g.nodes,
        edges: g.edges,
        branches: g.branches,
        activeBranchId: g.branch,
        loading: false,
      });
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Failed to load graph' });
    }
  },

  refreshEvents: async () => {
    const { activeWorkspaceId } = get();
    if (!activeWorkspaceId) return;
    try {
      const events = await api.getEvents(activeWorkspaceId);
      set({ events });
    } catch {
      // Ignore transient event fetch errors
    }
  },

  refreshStatus: async () => {
    try {
      const st = await api.getStatus();
      set({ paused: st.paused });
    } catch {
      // Ignore transient status fetch errors
    }
  },

  togglePause: async () => {
    const currentlyPaused = get().paused;
    try {
      const res = currentlyPaused ? await api.resumeAgents() : await api.pauseAgents();
      set({ paused: res.paused, notice: res.paused ? 'Agents paused.' : 'Agents resumed.' });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to toggle pause' });
    }
  },

  decideApproval: async (approvalId, decision) => {
    try {
      await api.decideApproval(approvalId, decision);
      set((state) => ({
        events: state.events.map((e) =>
          e.approval_id === approvalId ? { ...e, status: decision === 'approve' ? 'approved' : 'rejected' } : e,
        ),
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to submit approval' });
    }
  },

  redirectApproval: async (approvalId, instruction) => {
    try {
      await api.redirectApproval(approvalId, instruction);
      set((state) => ({
        events: state.events.map((e) =>
          e.approval_id === approvalId ? { ...e, status: 'redirected' } : e,
        ),
        notice: `Redirected agent: ${instruction}`,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to redirect agent' });
    }
  },

  replicateClaim: async (claimId) => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    try {
      await api.replicate(activeWorkspaceId, claimId, activeBranchId);
      set({ rightTab: 'feed', notice: 'Replication queued (check Agent feed for approval).' });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to start replication' });
    }
  },

  forkBranch: async (name, overrides) => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    try {
      await api.forkBranch(activeWorkspaceId, { name, overrides, parent: activeBranchId });
      set({ rightTab: 'feed', notice: `Branch '${name}' forked and re-run queued.` });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to fork branch' });
    }
  },

  mergeBranch: async (branchId) => {
    try {
      const res = await api.mergeBranch(branchId);
      set({ activeBranchId: res.parent_id, diffOpen: false, notice: 'Merged branch into parent.' });
      await Promise.all([get().refreshGraph(), get().refreshEvents()]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to merge branch' });
    }
  },

  discardBranch: async (branchId) => {
    try {
      await api.discardBranch(branchId);
      set({ activeBranchId: null, diffOpen: false, notice: 'Branch discarded (events preserved).' });
      await Promise.all([get().refreshGraph(), get().refreshEvents()]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to discard branch' });
    }
  },

  selectNode: (selectedNodeId) =>
    set((state) => ({
      selectedNodeId,
      selectedEdgeId: null,
      rightTab: selectedNodeId ? 'why' : state.rightTab,
    })),
  selectEdge: (selectedEdgeId) =>
    set((state) => ({
      selectedEdgeId,
      selectedNodeId: null,
      rightTab: selectedEdgeId ? 'why' : state.rightTab,
    })),
  focusNode: (focusNodeId) => set({ focusNodeId, selectedNodeId: focusNodeId, selectedEdgeId: null, rightTab: 'why' }),
  clearFocus: () => set({ focusNodeId: null }),
  setRightTab: (rightTab) => set({ rightTab }),
  setViewMode: (viewMode) => set({ viewMode }),
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
  setDiffOpen: (diffOpen) => set({ diffOpen }),
  setTimelineCutoff: (timelineCutoff) => set({ timelineCutoff }),

  addPaper: async (payload) => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    set({ error: null });
    try {
      await api.addPaper(activeWorkspaceId, { ...payload, branch: activeBranchId });
      set({ notice: 'Paper queued for agent ingestion.' });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to add paper' });
    }
  },

  uploadPdf: async (file) => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    set({ error: null });
    try {
      await api.uploadPdf(activeWorkspaceId, file, activeBranchId);
      set({ notice: `Uploaded ${file.name} for ingestion.` });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'PDF upload failed' });
    }
  },

  loadDemo: async () => {
    const { activeWorkspaceId } = get();
    if (!activeWorkspaceId) return;
    set({ error: null });
    try {
      await api.loadDemo(activeWorkspaceId);
      set({ notice: 'Demo papers queued.' });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load demo papers' });
    }
  },

  addNode: async (payload) => {
    const { activeWorkspaceId, activeBranchId } = get();
    if (!activeWorkspaceId) return;
    set({ error: null });
    try {
      await api.addNode(activeWorkspaceId, { ...payload, branch: activeBranchId });
      await get().refreshGraph();
      set({ notice: `Added ${payload.type} node.` });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to add node' });
    }
  },

  saveNodePosition: (nodeId, x, y) => {
    const existing = positionTimers.get(nodeId);
    if (existing !== undefined) window.clearTimeout(existing);
    const rx = Math.round(x);
    const ry = Math.round(y);
    set((state) => ({
      nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, x: rx, y: ry } : n)),
    }));
    const timer = window.setTimeout(() => {
      positionTimers.delete(nodeId);
      void api.updateNodePosition(nodeId, rx, ry).catch(() => {});
    }, 300);
    positionTimers.set(nodeId, timer);
  },

  patchEdge: async (edgeId, payload) => {
    set({ error: null });
    try {
      await api.patchEdge(edgeId, payload);
      await get().refreshGraph();
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to update edge' });
    }
  },

  setWsStatus: (wsStatus) => set({ wsStatus }),

  pushEvent: (event) => {
    const { activeWorkspaceId } = get();
    if (event.workspace_id !== activeWorkspaceId) return;
    set((state) => ({ events: [...state.events, event].slice(-200) }));
  },

  clearNotice: () => set({ notice: null }),
}));
