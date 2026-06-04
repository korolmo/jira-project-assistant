import { describe, expect, it, vi } from "vitest";
import { createRemoteClient, type InvokeRemote } from "./remoteClient";

vi.mock("@forge/bridge", () => ({
  invokeRemote: vi.fn(),
}));

describe("createRemoteClient", () => {
  it("routes getProjects through Forge remote", async () => {
    const projects = [{ id: "10000", key: "APP", name: "Application" }];
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok(projects));
    const client = createRemoteClient({ invokeRemote, apiToken: "secret-token" });

    await expect(client.getProjects()).resolves.toBe(projects);

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/projects",
      method: "GET",
      headers: { Authorization: "Bearer secret-token" },
    });
  });

  it("omits Authorization when apiToken is not provided", async () => {
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok([]));
    const client = createRemoteClient({ invokeRemote });

    await client.getProjects();

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/projects",
      method: "GET",
    });
  });

  it("parses JSON string bodies returned by Forge remote", async () => {
    const projects = [{ id: "10000", key: "APP", name: "Application" }];
    const invokeRemote = vi
      .fn<InvokeRemote>()
      .mockResolvedValue(ok(JSON.stringify(projects)));
    const client = createRemoteClient({ invokeRemote });

    await expect(client.getProjects()).resolves.toEqual(projects);
  });

  it("routes getProjectDashboard with an encoded project key", async () => {
    const dashboard = {
      project: { id: "10000", key: "APP/OPS", name: "Application" },
      issues: [],
      stats: {
        totalIssues: 0,
        unassignedIssues: 0,
        lowPriorityCloseDueDateIssues: 0,
        completedIssues: 0,
      },
    };
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok(dashboard));
    const client = createRemoteClient({ invokeRemote });

    await expect(client.getProjectDashboard("APP/OPS")).resolves.toBe(dashboard);

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/projects/APP%2FOPS/dashboard",
      method: "GET",
    });
  });

  it("routes getTeam with an encoded project key", async () => {
    const team = [{ accountId: "alex", displayName: "Alex Kim", active: true }];
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok(team));
    const client = createRemoteClient({ invokeRemote });

    await expect(client.getTeam("APP OPS")).resolves.toBe(team);

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/projects/APP%20OPS/team",
      method: "GET",
    });
  });

  it("routes assignIssue with an encoded issue key and request body", async () => {
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok({ ok: true }));
    const client = createRemoteClient({ invokeRemote, apiToken: "secret-token" });

    await client.assignIssue("APP/1", "alex");

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/issues/APP%2F1/assignee",
      method: "POST",
      headers: { Authorization: "Bearer secret-token" },
      body: { accountId: "alex" },
    });
  });

  it("routes changePriority with an encoded issue key and request body", async () => {
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok({ ok: true }));
    const client = createRemoteClient({ invokeRemote });

    await client.changePriority("APP 1", "High");

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/issues/APP%201/priority",
      method: "POST",
      body: { priorityName: "High" },
    });
  });

  it("routes autoAssign with an encoded project key", async () => {
    const response = { assignedIssues: [{ issueKey: "APP-1", accountId: "alex" }] };
    const invokeRemote = vi.fn<InvokeRemote>().mockResolvedValue(ok(response));
    const client = createRemoteClient({ invokeRemote });

    await expect(client.autoAssign("APP/OPS")).resolves.toBe(response);

    expect(invokeRemote).toHaveBeenCalledWith({
      path: "/api/projects/APP%2FOPS/auto-assign",
      method: "POST",
    });
  });

  it("rejects non-successful remote responses", async () => {
    const invokeRemote = vi
      .fn<InvokeRemote>()
      .mockResolvedValue({ headers: {}, status: 500, body: { message: "Boom" } });
    const client = createRemoteClient({ invokeRemote });

    await expect(client.getProjects()).rejects.toThrow(
      "Remote request failed with status 500",
    );
  });
});

function ok<T>(body: T) {
  return { headers: {}, status: 200, body };
}
