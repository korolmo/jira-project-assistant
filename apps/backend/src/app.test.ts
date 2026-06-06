import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp, type AppDependencies } from "./app.js";
import { getForgeRequestContext } from "./requestContext.js";
import { dashboardResponse, teamMembersResponse } from "./test/fixtures.js";
import { JiraApiError } from "./services/jiraClient.js";

const authHeader = { Authorization: "Bearer test-token" };

describe("createApp routes", () => {
  it("serves health and exposes a Forge remote health endpoint", async () => {
    const app = createApp(fakeDeps());

    await expect(request(app).get("/health")).resolves.toMatchObject({
      status: 200,
      body: { status: "ok" },
    });
    await expect(request(app).post("/forge").send({ event: "placeholder" })).resolves.toMatchObject({
      status: 200,
      body: { status: "ok" },
    });
  });

  it("routes GET /api/projects to projectService.getProjects", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps)).get("/api/projects").set(authHeader);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ id: "10000", key: "APP", name: "Application" }]);
    expect(deps.projectService.getProjects).toHaveBeenCalledOnce();
  });

  it("routes GET /api/projects/:projectKey/dashboard to projectService.getProjectDashboard", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps)).get("/api/projects/APP/dashboard").set(authHeader);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(dashboardResponse);
    expect(deps.projectService.getProjectDashboard).toHaveBeenCalledWith("APP");
  });

  it("routes GET /api/projects/:projectKey/team to teamService.getTeam", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps)).get("/api/projects/APP/team").set(authHeader);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(teamMembersResponse);
    expect(deps.teamService.getTeam).toHaveBeenCalledWith("APP");
  });

  it("routes POST /api/issues/:issueKey/assignee to issueService.assignIssue", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps))
      .post("/api/issues/APP-1/assignee")
      .set(authHeader)
      .send({ accountId: "alex" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(deps.issueService.assignIssue).toHaveBeenCalledWith("APP-1", "alex");
  });

  it("routes POST /api/issues/:issueKey/priority to issueService.changePriority", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps))
      .post("/api/issues/APP-1/priority")
      .set(authHeader)
      .send({ priorityName: "High" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(deps.issueService.changePriority).toHaveBeenCalledWith("APP-1", "High");
  });

  it("routes POST /api/projects/:projectKey/auto-assign to issueService.autoAssign", async () => {
    const deps = fakeDeps();

    const response = await request(createApp(deps)).post("/api/projects/APP/auto-assign").set(authHeader);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      assignedIssues: [
        { issueKey: "APP-1", accountId: "alex" },
        { issueKey: "APP-4", accountId: "sam" },
      ],
      failedIssues: [],
    });
    expect(deps.issueService.autoAssign).toHaveBeenCalledWith("APP");
  });

  it("returns safe JSON errors with status 500 by default", async () => {
    const deps = fakeDeps();
    vi.mocked(deps.projectService.getProjects).mockRejectedValueOnce(
      new Error("Jira is unavailable"),
    );

    const response = await request(createApp(deps)).get("/api/projects").set(authHeader);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ message: "Internal Server Error" });
  });

  it("returns validation errors to clients", async () => {
    const response = await request(createApp(fakeDeps()))
      .post("/api/issues/APP-1/assignee")
      .set(authHeader)
      .send({ accountId: " " });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "accountId is required" });
  });

  it("rejects unauthenticated API requests", async () => {
    const response = await request(createApp(fakeDeps()))
      .post("/api/issues/APP-1/assignee")
      .send({ accountId: "alex" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: "Forge invocation token is required" });
  });

  it("accepts Forge invocation tokens when they validate against the app id", async () => {
    const validateForgeInvocationToken = vi.fn().mockResolvedValue({
      app: { apiBaseUrl: "https://api.atlassian.com/ex/jira/cloud-id" },
    });
    const deps = fakeDeps({
      apiAuthToken: undefined,
      forgeAppId: "ari:cloud:ecosystem::app/test-app",
      validateForgeInvocationToken,
    });

    const response = await request(createApp(deps))
      .get("/api/projects")
      .set({
        Authorization: "Bearer forge-fit",
        "x-forge-oauth-user": "forge-user-token",
      });

    expect(response.status).toBe(200);
    expect(validateForgeInvocationToken).toHaveBeenCalledWith(
      "forge-fit",
      "ari:cloud:ecosystem::app/test-app",
    );
    expect(response.body).toEqual([{ id: "10000", key: "APP", name: "Application" }]);
  });

  it("makes Forge user OAuth context available while handling the API request", async () => {
    const getProjects = vi.fn().mockImplementation(async () => {
      await Promise.resolve();
      const context = getForgeRequestContext();
      return [
        {
          id: context?.apiBaseUrl ?? "missing",
          key: "APP",
          name: context?.userToken ?? "missing",
        },
      ];
    });
    const deps = fakeDeps({
      apiAuthToken: undefined,
      forgeAppId: "ari:cloud:ecosystem::app/test-app",
      validateForgeInvocationToken: vi.fn().mockResolvedValue({
        app: { apiBaseUrl: "https://api.atlassian.com/ex/jira/cloud-id" },
      }),
      projectService: {
        getProjects,
        getProjectDashboard: vi.fn().mockResolvedValue(dashboardResponse),
      },
    });

    const response = await request(createApp(deps))
      .get("/api/projects")
      .set({
        Authorization: "Bearer forge-fit",
        "x-forge-oauth-user": "forge-user-token",
      });

    expect(response.body).toEqual([
      {
        id: "https://api.atlassian.com/ex/jira/cloud-id",
        key: "APP",
        name: "forge-user-token",
      },
    ]);
  });

  it("rejects Forge requests without a user OAuth token", async () => {
    const deps = fakeDeps({
      apiAuthToken: undefined,
      forgeAppId: "ari:cloud:ecosystem::app/test-app",
      validateForgeInvocationToken: vi.fn().mockResolvedValue({
        app: { apiBaseUrl: "https://api.atlassian.com/ex/jira/cloud-id" },
      }),
    });

    const response = await request(createApp(deps))
      .get("/api/projects")
      .set({ Authorization: "Bearer forge-fit" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: "Forge user OAuth token is required" });
  });

  it("rejects Forge requests whose invocation token has no Jira API base URL", async () => {
    const deps = fakeDeps({
      apiAuthToken: undefined,
      forgeAppId: "ari:cloud:ecosystem::app/test-app",
      validateForgeInvocationToken: vi.fn().mockResolvedValue({}),
    });

    const response = await request(createApp(deps))
      .get("/api/projects")
      .set({
        Authorization: "Bearer forge-fit",
        "x-forge-oauth-user": "forge-user-token",
      });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: "Forge Jira API base URL is required" });
  });

  it("rejects invalid Forge invocation tokens", async () => {
    const deps = fakeDeps({
      apiAuthToken: undefined,
      forgeAppId: "ari:cloud:ecosystem::app/test-app",
      validateForgeInvocationToken: vi.fn().mockRejectedValue(new Error("invalid")),
    });

    const response = await request(createApp(deps))
      .get("/api/projects")
      .set({ Authorization: "Bearer forge-fit" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: "Forge invocation token is invalid" });
  });

  it("hides Jira upstream error bodies from clients", async () => {
    const deps = fakeDeps();
    vi.mocked(deps.projectService.getProjects).mockRejectedValueOnce(
      new JiraApiError("Jira API failed: 403 Forbidden - secret issue details", 403, "Forbidden"),
    );

    const response = await request(createApp(deps)).get("/api/projects").set(authHeader);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ message: "Jira request failed" });
  });

  it("preserves API auth when Jira config is missing", async () => {
    const originalToken = process.env.BACKEND_API_TOKEN;
    delete process.env.JIRA_BASE_URL;
    delete process.env.JIRA_EMAIL;
    delete process.env.JIRA_API_TOKEN;
    process.env.BACKEND_API_TOKEN = "configured-token";
    process.env.ENABLE_LOCAL_API_AUTH = "true";

    try {
      const response = await request(createApp())
        .get("/api/projects")
        .set({ Authorization: "Bearer configured-token" });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: "Internal Server Error" });
    } finally {
      if (originalToken === undefined) {
        delete process.env.BACKEND_API_TOKEN;
      } else {
        process.env.BACKEND_API_TOKEN = originalToken;
      }
      delete process.env.ENABLE_LOCAL_API_AUTH;
    }
  });
});

function fakeDeps(overrides: Partial<AppDependencies> = {}) {
  return {
    ...fakeDepsBase(),
    ...overrides,
  };
}

function fakeDepsBase(): AppDependencies {
  return {
    projectService: {
      getProjects: vi.fn().mockResolvedValue([{ id: "10000", key: "APP", name: "Application" }]),
      getProjectDashboard: vi.fn().mockResolvedValue(dashboardResponse),
    },
    issueService: {
      assignIssue: vi.fn().mockResolvedValue(undefined),
      changePriority: vi.fn().mockResolvedValue(undefined),
      autoAssign: vi.fn().mockResolvedValue({
        assignedIssues: [
          { issueKey: "APP-1", accountId: "alex" },
          { issueKey: "APP-4", accountId: "sam" },
        ],
        failedIssues: [],
      }),
    },
    teamService: {
      getTeam: vi.fn().mockResolvedValue(teamMembersResponse),
    },
    apiAuthToken: "test-token",
    forgeAppId: "ari:cloud:ecosystem::app/test-app",
  };
}
