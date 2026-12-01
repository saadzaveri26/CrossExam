export interface Workspace {
  id: string;
  name: string;
  created: number;
}

export interface Branch {
  id: string;
  name: string;
  parent_id: string | null;
  config: string;
  status?: string;
}

export interface ApiNode {
  id: string;
  workspace_id: string;
  branch_id: string;
  type: string;
  title: string;
  link: string;
  preview: string;
  metadata: Record<string, unknown>;
  tags: string;
  note: string;
  x: number | null;
  y: number | null;
  created: number;
}

export interface ApiEdge {
  id: string;
  workspace_id: string;
  branch_id: string;
  source: string;
  target: string;
  relation: string;
  reason: string;
  confidence: number;
  status: string;
  created: number;
}

export interface GraphResponse {
  nodes: ApiNode[];
  edges: ApiEdge[];
  branches: Branch[];
  branch: string;
}

export interface AgentEvent {
  id: number;
  workspace_id: string;
  branch_id: string;
  agent: string;
  action: string;
  status: string;
  detail: string;
  approval_id: string | null;
  simulated: boolean;
  ts: number;
}

export interface WhyFormulaStep {
  label: string;
  delta: number;
}

export interface WhyEvidenceItem {
  label: 'observed' | 'inferred' | 'associated' | string;
  source_node_id: string;
  page: number | null;
  quote: string;
  edge_id: string | null;
  simulated: boolean;
}

export interface WhyResponse {
  node_id: string;
  verdict: string;
  confidence: number | null;
  evidence_strength: number | null;
  formula_steps: WhyFormulaStep[];
  evidence: WhyEvidenceItem[];
}

export interface AgentScore {
  agent: string;
  n: number;
  avg: number;
  cost: number | null;
  retired: boolean;
}

export interface StatusResponse {
  paused: boolean;
  pending: number;
  agents: AgentScore[];
  scars: number;
  memory_hits: number;
}

export interface AgentBudgetItem {
  agent: string;
  used_secs: number;
  budget_secs: number;
  remaining_secs: number;
  tasks: number;
}

export interface BudgetResponse {
  agents: AgentBudgetItem[];
  total_used: number;
  total_budget: number;
}

export interface DiffRunSide {
  config: Record<string, unknown>;
  accuracy: number;
  gap: number | null;
}

export interface DiffItem {
  claim: string;
  reported: number | null;
  reported_value?: number | null;
  a: DiffRunSide;
  b: DiffRunSide;
  run?: DiffRunSide;
  branch?: DiffRunSide;
  changed: Record<string, [unknown, unknown]>;
  explanation: string;
}

export interface SearchHit {
  id: string;
  title: string;
  score: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const headers: Record<string, string> = isForm ? {} : { 'Content-Type': 'application/json' };
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  listWorkspaces: () => request<Workspace[]>('/workspaces'),
  createWorkspace: (name: string) =>
    request<{ id: string }>('/workspaces', { method: 'POST', body: JSON.stringify({ name }) }),
  getGraph: (workspaceId: string, branchId?: string | null) =>
    request<GraphResponse>(
      `/workspaces/${workspaceId}/graph${branchId ? `?branch=${encodeURIComponent(branchId)}` : ''}`,
    ),
  addPaper: (
    workspaceId: string,
    payload: { title: string; text: string; url: string; branch?: string | null },
  ) =>
    request<{ ok: boolean }>(`/workspaces/${workspaceId}/papers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadPdf: (workspaceId: string, file: File, branch?: string | null) => {
    const form = new FormData();
    form.append('file', file);
    if (branch) form.append('branch', branch);
    return request<{ ok: boolean }>(`/workspaces/${workspaceId}/upload`, {
      method: 'POST',
      body: form,
    });
  },
  loadDemo: (workspaceId: string) =>
    request<{ ok: boolean }>(`/workspaces/${workspaceId}/demo`, { method: 'POST' }),
  addNode: (
    workspaceId: string,
    payload: {
      type: string;
      title: string;
      preview: string;
      link?: string;
      tags?: string;
      note?: string;
      branch?: string | null;
    },
  ) =>
    request<{ id: string }>(`/workspaces/${workspaceId}/nodes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNodePosition: (nodeId: string, x: number, y: number) =>
    request<{ ok: boolean }>(`/nodes/${nodeId}/position`, {
      method: 'PATCH',
      body: JSON.stringify({ x, y }),
    }),
  patchEdge: (edgeId: string, payload: { status?: string; relation?: string }) =>
    request<{ ok: boolean }>(`/edges/${edgeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  addEdge: (
    workspaceId: string,
    payload: { source: string; target: string; relation: string; reason?: string; branch?: string | null },
  ) =>
    request<{ id: string }>(`/workspaces/${workspaceId}/edges`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getEvents: (workspaceId: string, branchId?: string | null) =>
    request<AgentEvent[]>(
      `/events?workspace=${encodeURIComponent(workspaceId)}${branchId ? `&branch=${encodeURIComponent(branchId)}` : ''}`,
    ),
  getWhy: (nodeId: string) => request<WhyResponse>(`/nodes/${nodeId}/why`),
  getStatus: () => request<StatusResponse>('/status'),
  pauseAgents: () => request<{ paused: boolean }>('/pause', { method: 'POST' }),
  resumeAgents: () => request<{ paused: boolean }>('/resume', { method: 'POST' }),
  decideApproval: (approvalId: string, decision: 'approve' | 'reject') =>
    request<{ ok: boolean }>(`/approvals/${approvalId}/${decision}`, { method: 'POST' }),
  redirectApproval: (approvalId: string, instruction: string) =>
    request<{ ok: boolean; instruction: string }>(`/approvals/${approvalId}/redirect`, {
      method: 'POST',
      body: JSON.stringify({ instruction }),
    }),
  getBudget: () => request<BudgetResponse>('/agents/budget'),
  getLeaderboard: () => request<AgentScore[]>('/leaderboard'),
  replicate: (workspaceId: string, claimId: string, branchId?: string | null) =>
    request<{ ok: boolean }>(`/workspaces/${workspaceId}/replicate`, {
      method: 'POST',
      body: JSON.stringify({ claim_id: claimId, branch: branchId }),
    }),
  forkBranch: (
    workspaceId: string,
    payload: { name: string; overrides: Record<string, unknown>; parent?: string | null },
  ) =>
    request<{ ok: boolean }>(`/workspaces/${workspaceId}/branches`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDiff: (workspaceId: string, a: string, b: string) =>
    request<DiffItem[]>(`/workspaces/${workspaceId}/diff?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
  mergeBranch: (branchId: string) =>
    request<{ ok: boolean; branch_id: string; parent_id: string }>(`/branches/${branchId}/merge`, {
      method: 'POST',
    }),
  discardBranch: (branchId: string) =>
    request<{ ok: boolean; branch_id: string; status: string }>(`/branches/${branchId}/discard`, {
      method: 'POST',
    }),
  searchNodes: (workspaceId: string, q: string, branchId?: string | null) =>
    request<SearchHit[]>(
      `/workspaces/${workspaceId}/search?q=${encodeURIComponent(q)}${branchId ? `&branch=${encodeURIComponent(branchId)}` : ''}`,
    ),
  getConfig: () => request<{ demo_mode: boolean; simulation_cache: boolean }>('/config'),
  resetDemo: (token: string) =>
    request<{ ok: boolean; workspace_id: string | null }>('/demo/reset', {
      method: 'POST',
      headers: { 'X-Demo-Admin-Token': token },
    }),
};
