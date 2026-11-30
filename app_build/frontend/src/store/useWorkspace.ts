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

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  branches: Branch[];
  activeBranchId: string | null;
  nodes: ApiNode[];
  edges: ApiEdge[];
  events: AgentEvent[];
  wsStatus: WsStatus;
  loading: boolean;
  error: string | null;

  init: () => Promise<void>;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (name: string) => Promise<void>;
  selectBranch: (branchId: string) => Promise<void>;
  refreshGraph: () => Promise<void>;
  setWsStatus: (status: WsStatus) => void;
  pushEvent: (event: AgentEvent) => void;
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  branches: [],
  activeBranchId: null,
  nodes: [],
  edges: [],
  events: [],
  wsStatus: 'connecting',
  loading: false,
  error: null,

  init: async () => {
    set({ loading: true, error: null });
    try {
      const workspaces = await api.listWorkspaces();
      if (!workspaces.length) {
        set({ workspaces: [], activeWorkspaceId: null, branches: [], activeBranchId: null, nodes: [], edges: [], loading: false });
        return;
      }
      const activeWorkspaceId = get().activeWorkspaceId ?? workspaces[0].id;
      set({ workspaces, activeWorkspaceId });
      await get().refreshGraph();
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Failed to load workspaces' });
    }
  },

  selectWorkspace: async (workspaceId) => {
    set({ activeWorkspaceId: workspaceId, activeBranchId: null, error: null });
    await get().refreshGraph();
  },

  createWorkspace: async (name) => {
    set({ loading: true, error: null });
    try {
      const { id } = await api.createWorkspace(name);
      const workspaces = await api.listWorkspaces();
      set({ workspaces, activeWorkspaceId: id, activeBranchId: null });
      await get().refreshGraph();
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Failed to create workspace' });
    }
  },

  selectBranch: async (branchId) => {
    set({ activeBranchId: branchId, error: null });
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

  setWsStatus: (wsStatus) => set({ wsStatus }),

  pushEvent: (event) => {
    const { activeWorkspaceId } = get();
    if (event.workspace_id !== activeWorkspaceId) return;
    set((state) => ({ events: [...state.events, event].slice(-200) }));
  },
}));
