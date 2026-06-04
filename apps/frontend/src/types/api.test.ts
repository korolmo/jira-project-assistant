import { describe, expect, it } from "vitest";
import type {
  AssignIssueRequest,
  AutoAssignRequest,
  AutoAssignResponse,
  ChangePriorityRequest,
  GetProjectDashboardResponse,
  IssueSummary,
  TeamMemberSummary,
} from "./api";

function acceptChangePriorityRequest(request: ChangePriorityRequest): ChangePriorityRequest {
  return request;
}

describe("API type contracts", () => {
  it("accepts dashboard and team member shapes used by the UI", () => {
    const issue = {
      id: "10001",
      key: "APP-1",
      summary: "Render project dashboard",
      status: "Done",
      assignee: {
        accountId: "abc-123",
        displayName: "Alex Kim",
        active: true,
      },
      priority: {
        id: "2",
        name: "Highest",
      },
      dueDate: null,
      updated: "2026-06-01T12:00:00.000Z",
      problem: null,
    } satisfies IssueSummary;

    const dashboard = {
      project: {
        id: "10000",
        key: "APP",
        name: "Application",
      },
      issues: [issue],
      stats: {
        totalIssues: 1,
        unassignedIssues: 0,
        lowPriorityCloseDueDateIssues: 0,
        completedIssues: 1,
      },
    } satisfies GetProjectDashboardResponse;

    const teamMember = {
      accountId: "abc-123",
      displayName: "Alex Kim",
      active: true,
      assignedIssueCount: 1,
      recentlyUpdatedIssueCount: 1,
      activityScore: 2,
    } satisfies TeamMemberSummary;

    expect(dashboard.issues[0]?.key).toBe("APP-1");
    expect(teamMember.assignedIssueCount).toBe(1);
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
      failedIssues: [{ issueKey: "APP-2" }],
    } satisfies AutoAssignResponse;

    expect(autoAssign.projectKey).toBe("APP");
    expect(autoAssignResponse.assignedIssues[0]?.accountId).toBe("abc-123");
    expect(autoAssignResponse.failedIssues[0]?.issueKey).toBe("APP-2");
  });

  it("restricts change priority requests to Medium or High", () => {
    expect(acceptChangePriorityRequest({ issueKey: "APP-1", priorityName: "High" }).priorityName).toBe(
      "High",
    );

    // @ts-expect-error ChangePriorityRequest intentionally rejects arbitrary priority names.
    acceptChangePriorityRequest({ issueKey: "APP-1", priorityName: "Lowest" });
  });
});
