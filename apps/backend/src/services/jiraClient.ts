import type {
  JiraPriority,
  JiraProject,
  JiraProjectSearchResponse,
  JiraSearchResponse,
  JiraUser,
} from "../types/jira.js";

type JiraClientCommonOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
};

type JiraClientOptions =
  | (JiraClientCommonOptions & {
      email: string;
      apiToken: string;
      accessToken?: never;
    })
  | (JiraClientCommonOptions & {
      accessToken: string;
      email?: never;
      apiToken?: never;
    });

type RequestOptions = {
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
};

const ISSUE_FIELDS = ["summary", "status", "assignee", "priority", "duedate", "updated"] as const;
const maxErrorBodyLength = 200;
const pageSize = 50;
const defaultTimeoutMs = 15_000;

export class JiraApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly statusText?: string,
  ) {
    super(message);
    this.name = "JiraApiError";
  }
}

export class JiraClient {
  private readonly baseUrl: string;
  private readonly authorization: string;
  private readonly fetchImpl: typeof fetch;
  private readonly signal: AbortSignal | undefined;
  private readonly timeoutMs: number | undefined;

  constructor(options: JiraClientOptions) {
    this.baseUrl = normalizeJiraBaseUrl(options.baseUrl);
    this.authorization =
      "accessToken" in options
        ? `Bearer ${options.accessToken}`
        : `Basic ${Buffer.from(`${options.email}:${options.apiToken}`).toString("base64")}`;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.signal = options.signal;
    this.timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
  }

  async getProjects(): Promise<JiraProject[]> {
    const projects: JiraProject[] = [];
    let startAt = 0;

    while (true) {
      const response = await this.request<JiraProjectSearchResponse | JiraProject[]>(
        `/rest/api/3/project/search?startAt=${startAt}&maxResults=${pageSize}`,
      );

      if (Array.isArray(response)) {
        return response;
      }

      projects.push(...response.values);

      const nextStartAt = startAt + (response.maxResults ?? response.values.length);
      if (response.total === undefined || nextStartAt >= response.total || response.values.length === 0) {
        return projects;
      }

      startAt = nextStartAt;
    }
  }

  async searchIssues(projectKey: string): Promise<JiraSearchResponse> {
    const issues: JiraSearchResponse["issues"] = [];
    let nextPageToken: string | undefined;
    let latestResponse: JiraSearchResponse | undefined;

    do {
      const body: Record<string, unknown> = {
        jql: `project = ${this.formatJqlValue(projectKey)} ORDER BY updated DESC`,
        fields: [...ISSUE_FIELDS],
      };
      if (nextPageToken) {
        body.nextPageToken = nextPageToken;
      }

      latestResponse = await this.request<JiraSearchResponse>("/rest/api/3/search/jql", {
        method: "POST",
        body,
      });
      issues.push(...latestResponse.issues);
      nextPageToken = latestResponse.nextPageToken;
    } while (nextPageToken && latestResponse?.isLast !== true);

    return {
      ...latestResponse,
      issues,
      total: latestResponse?.total ?? issues.length,
    };
  }

  async getAssignableUsers(projectKey: string): Promise<JiraUser[]> {
    const users: JiraUser[] = [];
    let startAt = 0;

    while (true) {
      const page = await this.request<JiraUser[]>(
        `/rest/api/3/user/assignable/search?project=${encodeURIComponent(projectKey)}&startAt=${startAt}&maxResults=${pageSize}`,
      );
      users.push(...page);

      if (page.length < pageSize) {
        return users;
      }

      startAt += page.length;
    }
  }

  async assignIssue(issueKey: string, accountId: string): Promise<void> {
    await this.request<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/assignee`, {
      method: "PUT",
      body: { accountId },
    });
  }

  async changeIssuePriority(issueKey: string, priorityId: string): Promise<void> {
    await this.request<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
      method: "PUT",
      body: { fields: { priority: { id: priorityId } } },
    });
  }

  async getPriorities(): Promise<JiraPriority[]> {
    return this.request<JiraPriority[]>("/rest/api/3/priority");
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: this.authorization,
    };

    const requestInit: RequestInit = {
      method: options.method ?? "GET",
      headers,
    };
    const signal = this.createSignal();
    if (signal) {
      requestInit.signal = signal;
    }

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      requestInit.body = JSON.stringify(options.body);
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, requestInit);

    if (!response.ok) {
      const responseBody = truncateErrorBody(await response.text());
      throw new JiraApiError(
        `Jira API failed: ${response.status} ${response.statusText} - ${responseBody}`,
        response.status,
        response.statusText,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const responseBody = await response.text();
    if (responseBody.length === 0) {
      return undefined as T;
    }

    try {
      return JSON.parse(responseBody) as T;
    } catch {
      throw new JiraApiError(
        `Jira API returned invalid JSON for ${requestInit.method} ${path}`,
        response.status,
        response.statusText,
      );
    }
  }

  private formatJqlValue(value: string): string {
    if (/^[A-Z][A-Z0-9_]*$/.test(value)) {
      return value;
    }

    return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
  }

  private createSignal(): AbortSignal | undefined {
    const timeoutSignal = this.timeoutMs === undefined ? undefined : AbortSignal.timeout(this.timeoutMs);

    if (this.signal && timeoutSignal) {
      return AbortSignal.any([this.signal, timeoutSignal]);
    }

    return this.signal ?? timeoutSignal;
  }
}

function normalizeJiraBaseUrl(baseUrl: string): string {
  const url = new URL(baseUrl);

  if (url.protocol !== "https:") {
    throw new Error("Jira base URL must use HTTPS");
  }

  if (url.username || url.password) {
    throw new Error("Jira base URL must not include credentials");
  }

  const isJiraSiteUrl = url.hostname.endsWith(".atlassian.net");
  const isAtlassianApiUrl =
    url.hostname === "api.atlassian.com" &&
    /^\/ex\/jira\/[^/]+\/?$/.test(url.pathname);

  if (!isJiraSiteUrl && !isAtlassianApiUrl) {
    throw new Error("Jira base URL must be a Jira site or Atlassian Jira API URL");
  }

  url.pathname = url.pathname.replace(/\/+$/, "");
  url.search = "";
  url.hash = "";

  return url.toString().replace(/\/+$/, "");
}

function truncateErrorBody(body: string): string {
  if (body.length <= maxErrorBodyLength) {
    return body;
  }

  return `${body.slice(0, maxErrorBodyLength)}...`;
}
