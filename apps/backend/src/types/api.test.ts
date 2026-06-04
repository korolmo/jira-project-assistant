import { describe, expect, it } from "vitest";
import type {
  AssignIssueRequest,
  AutoAssignRequest,
  AutoAssignResponse,
  ChangePriorityRequest,
  GetProjectDashboardResponse,
  TeamMemberSummary,
} from "./api.js";

function acceptChangePriorityRequest(request: ChangePriorityRequest): ChangePriorityRequest {
  return request;
}

describe("API type contracts", () => {
  it("accepts a typed project dashboard fixture", () => {
    const dashboard = {
      project: {
        id: "10000",
        key: "APP",
        name: "Application",
      },
      issues: [
        {
          id: "10001",
          key: "APP-1",
          summary: "Wire dashboard",
          status: "To Do",
          assignee: null,
          priority: {
            id: "3",
            name: "Low",
          },
          dueDate: "2026-06-03",
          updated: "2026-06-01T10:00:00.000Z",
          problem: {
            kind: "low-priority-close-due-date",
            severity: "warning",
            daysUntilDue: 2,
          },
        },
        {
          id: "10002",
          key: "APP-2",
          summary: "Assign owner",
          status: "In Progress",
          assignee: {
            accountId: "abc-123",
            displayName: "Alex Kim",
            active: true,
          },
          priority: null,
          dueDate: null,
          updated: "2026-06-01T11:00:00.000Z",
          problem: {
            kind: "unassigned",
            severity: "critical",
          },
        },
      ],
      stats: {
        totalIssues: 2,
        unassignedIssues: 1,
        lowPriorityCloseDueDateIssues: 1,
        completedIssues: 0,
      },
    } satisfies GetProjectDashboardResponse;

    expect(dashboard.project.key).toBe("APP");
    expect(dashboard.issues).toHaveLength(2);
  });

  it("accepts typed mutation request and response contracts", () => {
    const assignment = {
      issueKey: "APP-1",
      accountId: "abc-123",
    } satisfies AssignIssueRequest;

    const autoAssign = {
      projectKey: "APP",
    } satisfies AutoAssignRequest;

    const autoAssignResponse = {
      assignedIssues: [assignment],
      failedIssues: [],
    } satisfies AutoAssignResponse;

    const teamMember = {
      accountId: "abc-123",
      displayName: "Alex Kim",
      avatarUrl: "https://example.com/avatar.png",
      active: true,
      assignedIssueCount: 3,
      recentlyUpdatedIssueCount: 2,
      activityScore: 5,
    } satisfies TeamMemberSummary;

    expect(autoAssign.projectKey).toBe("APP");
    expect(autoAssignResponse.assignedIssues[0]?.issueKey).toBe("APP-1");
    expect(teamMember.activityScore).toBe(5);
  });

  it("restricts change priority requests to Medium or High", () => {
    expect(acceptChangePriorityRequest({ issueKey: "APP-1", priorityName: "Medium" }).priorityName).toBe(
      "Medium",
    );

    // @ts-expect-error ChangePriorityRequest intentionally rejects arbitrary priority names.
    acceptChangePriorityRequest({ issueKey: "APP-1", priorityName: "Lowest" });
  });
});
