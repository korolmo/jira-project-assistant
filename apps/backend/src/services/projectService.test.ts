import { describe, expect, it, vi } from "vitest";
import { ProjectService } from "./projectService.js";
import { jiraIssues, jiraProjects, now } from "../test/fixtures.js";

describe("ProjectService", () => {
  it("maps Jira projects to project summaries", async () => {
    const service = new ProjectService({ jira: fakeJira(), now: () => now });

    await expect(service.getProjects()).resolves.toEqual([
      { id: "10000", key: "APP", name: "Application" },
      { id: "10001", key: "OPS", name: "Operations" },
    ]);
  });

  it("maps Jira dashboard issues, detects problems, and computes stats", async () => {
    const service = new ProjectService({ jira: fakeJira(), now: () => now });

    const dashboard = await service.getProjectDashboard("APP");

    expect(dashboard.project).toEqual({ id: "10000", key: "APP", name: "Application" });
    expect(dashboard.issues).toEqual([
      {
        id: "20000",
        key: "APP-1",
        summary: "Unassigned login bug",
        status: "To Do",
        assignee: null,
        priority: { id: "2", name: "High" },
        dueDate: null,
        updated: "2026-06-02T09:00:00.000Z",
        problem: { kind: "unassigned", severity: "critical" },
      },
      {
        id: "20001",
        key: "APP-2",
        summary: "Low priority due soon",
        status: "In Progress",
        assignee: {
          accountId: "alex",
          displayName: "Alex Kim",
          avatarUrl: "https://example.test/alex.png",
          active: true,
        },
        priority: { id: "4", name: "Low" },
        dueDate: "2026-06-04",
        updated: "2026-06-01T09:00:00.000Z",
        problem: { kind: "low-priority-close-due-date", severity: "warning", daysUntilDue: 2 },
      },
      {
        id: "20002",
        key: "APP-3",
        summary: "Completed cleanup",
        status: "Готово",
        assignee: {
          accountId: "alex",
          displayName: "Alex Kim",
          avatarUrl: "https://example.test/alex.png",
          active: true,
        },
        priority: { id: "3", name: "Medium" },
        dueDate: null,
        updated: "2026-05-20T09:00:00.000Z",
        problem: null,
      },
      {
        id: "20003",
        key: "APP-4",
        summary: "Unassigned settings task",
        status: "To Do",
        assignee: null,
        priority: { id: "3", name: "Medium" },
        dueDate: null,
        updated: "2026-06-02T10:00:00.000Z",
        problem: { kind: "unassigned", severity: "critical" },
      },
    ]);
    expect(dashboard.stats).toEqual({
      totalIssues: 4,
      unassignedIssues: 2,
      lowPriorityCloseDueDateIssues: 1,
      completedIssues: 1,
    });
  });
});

function fakeJira() {
  return {
    getProjects: vi.fn().mockResolvedValue(jiraProjects),
    searchIssues: vi.fn().mockResolvedValue({ issues: jiraIssues, total: jiraIssues.length }),
  };
}
