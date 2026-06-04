import type {
  AutoAssignResponse,
  ChangePriorityRequest,
  GetProjectDashboardResponse,
  ProjectSummary,
  TeamMemberSummary,
} from "../types/api";

export type RemoteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type InvokeRemoteInput = {
  path: string;
  method: RemoteMethod;
  headers?: Record<string, string>;
  body?: unknown;
};

export type InvokeRemoteResponse<T = unknown> = {
  headers: Record<string, string[]>;
  status: number;
  body?: T;
};

export type InvokeRemote = (
  input: InvokeRemoteInput,
) => Promise<InvokeRemoteResponse>;

export type RemoteClientDeps = {
  invokeRemote?: InvokeRemote;
  apiToken?: string;
};

export type CommandResponse = {
  ok: true;
};

export type RemoteClient = {
  getProjects(): Promise<ProjectSummary[]>;
  getProjectDashboard(projectKey: string): Promise<GetProjectDashboardResponse>;
  getTeam(projectKey: string): Promise<TeamMemberSummary[]>;
  assignIssue(issueKey: string, accountId: string): Promise<CommandResponse>;
  changePriority(
    issueKey: string,
    priorityName: ChangePriorityRequest["priorityName"],
  ): Promise<CommandResponse>;
  autoAssign(projectKey: string): Promise<AutoAssignResponse>;
};

export const defaultRemoteClient = createRemoteClient();

export function createRemoteClient(deps: RemoteClientDeps = {}): RemoteClient {
  const invokeRemote = deps.invokeRemote ?? invokeForgeRemote;

  async function request<T>(
    path: string,
    method: RemoteMethod,
    body?: unknown,
  ): Promise<T> {
    const input: InvokeRemoteInput = { path, method };

    if (deps.apiToken) {
      input.headers = { Authorization: `Bearer ${deps.apiToken}` };
    }

    if (body !== undefined) {
      input.body = body;
    }

    const response = await invokeRemote(input);

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Remote request failed with status ${response.status}`);
    }

    if (response.body === undefined) {
      throw new Error(`Remote request returned an empty body for ${method} ${path}`);
    }

    return parseRemoteBody<T>(response.body);
  }

  return {
    getProjects: () => request<ProjectSummary[]>("/api/projects", "GET"),
    getProjectDashboard: (projectKey) =>
      request<GetProjectDashboardResponse>(
        `/api/projects/${encodeURIComponent(projectKey)}/dashboard`,
        "GET",
      ),
    getTeam: (projectKey) =>
      request<TeamMemberSummary[]>(
        `/api/projects/${encodeURIComponent(projectKey)}/team`,
        "GET",
      ),
    assignIssue: (issueKey, accountId) =>
      request<CommandResponse>(
        `/api/issues/${encodeURIComponent(issueKey)}/assignee`,
        "POST",
        { accountId },
      ),
    changePriority: (issueKey, priorityName) =>
      request<CommandResponse>(
        `/api/issues/${encodeURIComponent(issueKey)}/priority`,
        "POST",
        { priorityName },
      ),
    autoAssign: (projectKey) =>
      request<AutoAssignResponse>(
        `/api/projects/${encodeURIComponent(projectKey)}/auto-assign`,
        "POST",
      ),
  };
}

function parseRemoteBody<T>(body: unknown): T {
  if (typeof body !== "string") {
    return body as T;
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    return body as T;
  }
}

async function invokeForgeRemote(input: InvokeRemoteInput) {
  const { invokeRemote } = await import("@forge/bridge");

  return invokeRemote(input) as Promise<InvokeRemoteResponse>;
}
