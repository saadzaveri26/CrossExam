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
  updateNodePosition: (nodeId: string, x: number, y: number) =>
    request<{ ok: boolean }>(`/nodes/${nodeId}/position`, {
      method: 'PATCH',
      body: JSON.stringify({ x, y }),
    }),
  getEvents: (workspaceId: string, branchId?: string | null) =>
    request<AgentEvent[]>(
      `/events?workspace=${encodeURIComponent(workspaceId)}${branchId ? `&branch=${encodeURIComponent(branchId)}` : ''}`,
    ),
};
