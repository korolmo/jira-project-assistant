import { describe, expect, it, vi } from "vitest";
import { JiraClient } from "./jiraClient.js";

const okJsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    statusText: "OK",
    headers: { "Content-Type": "application/json" },
  });

describe("JiraClient", () => {
  it("uses a Forge OAuth bearer token with an Atlassian API base URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ values: [], total: 0, maxResults: 50 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new JiraClient({
      baseUrl: "https://api.atlassian.com/ex/jira/cloud-id",
      accessToken: "forge-user-token",
      fetchImpl,
    });

    await client.getProjects();

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.atlassian.com/ex/jira/cloud-id/rest/api/3/project/search?startAt=0&maxResults=50",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer forge-user-token" }),
      }),
    );
  });

  it("rejects non-HTTPS Jira base URLs before credentials can be sent", () => {
    expect(
      () =>
        new JiraClient({
          baseUrl: "http://company.atlassian.net",
          email: "user@example.com",
          apiToken: "secret",
          fetchImpl: vi.fn<typeof fetch>(),
        }),
    ).toThrow("Jira base URL must use HTTPS");
  });

  it("rejects Jira base URLs with embedded credentials", () => {
    expect(
      () =>
        new JiraClient({
          baseUrl: "https://user:pass@company.atlassian.net",
          email: "user@example.com",
          apiToken: "secret",
          fetchImpl: vi.fn<typeof fetch>(),
        }),
    ).toThrow("Jira base URL must not include credentials");
  });

  it("rejects non-Atlassian Jira base URL hosts", () => {
    expect(
      () =>
        new JiraClient({
          baseUrl: "https://evil.example.com",
          email: "user@example.com",
          apiToken: "secret",
          fetchImpl: vi.fn<typeof fetch>(),
        }),
    ).toThrow("Jira base URL must be a Jira site or Atlassian Jira API URL");
  });

  it("sends Basic auth and unwraps project search values", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      okJsonResponse({
        values: [
          { id: "10001", key: "APP", name: "App" },
          { id: "10002", key: "OPS", name: "Operations" },
        ],
      }),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net/",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getProjects()).resolves.toEqual([
      { id: "10001", key: "APP", name: "App" },
      { id: "10002", key: "OPS", name: "Operations" },
    ]);

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://company.atlassian.net/rest/api/3/project/search?startAt=0&maxResults=50",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: `Basic ${Buffer.from("user@example.com:secret").toString("base64")}`,
        }),
      }),
    );
  });

  it("loads all project pages", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(okJsonResponse({
        values: [{ id: "10001", key: "APP", name: "App" }],
        startAt: 0,
        maxResults: 1,
        total: 2,
      }))
      .mockResolvedValueOnce(okJsonResponse({
        values: [{ id: "10002", key: "OPS", name: "Operations" }],
        startAt: 1,
        maxResults: 1,
        total: 2,
      }));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getProjects()).resolves.toEqual([
      { id: "10001", key: "APP", name: "App" },
      { id: "10002", key: "OPS", name: "Operations" },
    ]);
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "https://company.atlassian.net/rest/api/3/project/search?startAt=1&maxResults=50",
      expect.any(Object),
    );
  });

  it("throws readable errors for non-2xx responses", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("No permission", { status: 403, statusText: "Forbidden" }),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getPriorities()).rejects.toThrow("Jira API failed: 403 Forbidden - No permission");
  });

  it("truncates long Jira error bodies in thrown messages", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("x".repeat(300), { status: 500, statusText: "Server Error" }),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getPriorities()).rejects.toThrow(`${"x".repeat(200)}...`);
  });

  it("throws a contextual error when Jira returns malformed JSON", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("<html>", { status: 200, statusText: "OK" }),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getProjects()).rejects.toThrow(
      "Jira API returned invalid JSON for GET /rest/api/3/project/search",
    );
  });

  it("passes an abort signal created from the configured timeout", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ values: [] }));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
      timeoutMs: 1000,
    });

    await client.getProjects();

    const request = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses a request timeout by default", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ values: [] }));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await client.getProjects();

    const request = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses the caller-provided abort signal", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ values: [] }));
    const controller = new AbortController();
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
      signal: controller.signal,
    });

    await client.getProjects();

    const request = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(request.signal).toBeInstanceOf(AbortSignal);
    controller.abort();
    expect(request.signal?.aborted).toBe(true);
  });

  it("composes caller abort signal with configured timeout", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ values: [] }));
    const signal = new AbortController().signal;
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
      signal,
      timeoutMs: 1000,
    });

    await client.getProjects();

    const request = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(request.signal).toBeInstanceOf(AbortSignal);
    expect(request.signal).not.toBe(signal);
  });

  it("loads priorities from the Jira priorities endpoint", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      okJsonResponse([{ id: "3", name: "Medium" }]),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getPriorities()).resolves.toEqual([{ id: "3", name: "Medium" }]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://company.atlassian.net/rest/api/3/priority",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("loads all pages of assignable users with an encoded project key query", async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      accountId: `account-${index}`,
      displayName: `User ${index}`,
      active: true,
    }));
    const lastPage = [{ accountId: "abc-123", displayName: "Alex Kim", active: true }];
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(okJsonResponse(firstPage))
      .mockResolvedValueOnce(okJsonResponse(lastPage));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.getAssignableUsers("APP DEV")).resolves.toEqual([
      ...firstPage,
      ...lastPage,
    ]);
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "https://company.atlassian.net/rest/api/3/user/assignable/search?project=APP%20DEV&startAt=0&maxResults=50",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "https://company.atlassian.net/rest/api/3/user/assignable/search?project=APP%20DEV&startAt=50&maxResults=50",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("uses global fetch by default", async () => {
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ values: [] }));
    globalThis.fetch = fetchSpy;

    try {
      const client = new JiraClient({
        baseUrl: "https://company.atlassian.net",
        email: "user@example.com",
        apiToken: "secret",
      });

      await expect(client.getProjects()).resolves.toEqual([]);
      expect(fetchSpy).toHaveBeenCalledOnce();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("searches issues with the expected path, method, JQL, and fields", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(okJsonResponse({ issues: [], total: 0 }));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net/",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await client.searchIssues("APP DEV");

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://company.atlassian.net/rest/api/3/search/jql",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Accept: "application/json",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          jql: "project = \"APP DEV\" ORDER BY updated DESC",
          fields: ["summary", "status", "assignee", "priority", "duedate", "updated"],
        }),
      }),
    );
  });

  it("loads all issue search pages with next page tokens", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(okJsonResponse({
        issues: [{ id: "1", key: "APP-1", fields: {} }],
        total: 2,
        nextPageToken: "next-token",
      }))
      .mockResolvedValueOnce(okJsonResponse({
        issues: [{ id: "2", key: "APP-2", fields: {} }],
        total: 2,
        isLast: true,
      }));
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    const result = await client.searchIssues("APP");

    expect(result.issues.map((issue) => issue.key)).toEqual(["APP-1", "APP-2"]);
    expect(JSON.parse(String((fetchImpl.mock.calls[1]?.[1] as RequestInit).body))).toMatchObject({
      nextPageToken: "next-token",
    });
  });

  it("sends assign issue and change priority paths and bodies", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, {
        status: 204,
        statusText: "No Content",
      }),
    );
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await client.assignIssue("APP/1", "abc-123");
    await client.changeIssuePriority("APP/2", "3");

    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "https://company.atlassian.net/rest/api/3/issue/APP%2F1/assignee",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ accountId: "abc-123" }),
      }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "https://company.atlassian.net/rest/api/3/issue/APP%2F2",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ fields: { priority: { id: "3" } } }),
      }),
    );
  });

  it("does not parse JSON for empty successful responses", async () => {
    const response = new Response(null, { status: 204, statusText: "No Content" });
    const jsonSpy = vi.spyOn(response, "json");
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);
    const client = new JiraClient({
      baseUrl: "https://company.atlassian.net",
      email: "user@example.com",
      apiToken: "secret",
      fetchImpl,
    });

    await expect(client.assignIssue("APP-1", "abc-123")).resolves.toBeUndefined();
    expect(jsonSpy).not.toHaveBeenCalled();
  });
});
