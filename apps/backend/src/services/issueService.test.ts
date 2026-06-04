import { describe, expect, it, vi } from "vitest";
import { IssueService } from "./issueService.js";
import { dashboardResponse, jiraPriorities, teamMembersResponse } from "../test/fixtures.js";

describe("IssueService", () => {
  it.each([
    ["High", "2"],
    ["Medium", "3"],
  ] as const)("maps %s priority names to Jira priority ids", async (priorityName, priorityId) => {
    const jira = fakeJira();
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: fakeTeamService(),
    });

    await service.changePriority("APP-1", priorityName);

    expect(jira.changeIssuePriority).toHaveBeenCalledWith("APP-1", priorityId);
  });

  it("throws a clear error when a priority name is not available in Jira", async () => {
    const jira = { ...fakeJira(), getPriorities: vi.fn().mockResolvedValue([{ id: "2", name: "High" }]) };
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: fakeTeamService(),
    });

    await expect(service.changePriority("APP-1", "Medium")).rejects.toThrow('Jira priority "Medium" was not found');
  });

  it("delegates issue assignment to Jira", async () => {
    const jira = fakeJira();
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: fakeTeamService(),
    });

    await service.assignIssue("APP-1", "alex");

    expect(jira.assignIssue).toHaveBeenCalledWith("APP-1", "alex");
  });

  it("autoAssign skips inactive users and calls Jira assignment for planned unassigned issues", async () => {
    const jira = fakeJira();
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: fakeTeamService(),
      random: sequenceRandom([0, 0.99]),
    });

    await expect(service.autoAssign("APP")).resolves.toEqual({
      assignedIssues: [
        { issueKey: "APP-1", accountId: "alex" },
        { issueKey: "APP-4", accountId: "sam" },
      ],
      failedIssues: [],
    });

    expect(jira.assignIssue).toHaveBeenCalledTimes(2);
    expect(jira.assignIssue).toHaveBeenNthCalledWith(1, "APP-1", "alex");
    expect(jira.assignIssue).toHaveBeenNthCalledWith(2, "APP-4", "sam");
  });

  it("autoAssign attempts every assignment and reports individual Jira failures", async () => {
    const jira = fakeJira();
    jira.assignIssue.mockRejectedValueOnce(new Error("Jira assignment failed"));
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: fakeTeamService(),
      random: sequenceRandom([0]),
    });

    await expect(service.autoAssign("APP")).resolves.toEqual({
      assignedIssues: [{ issueKey: "APP-4", accountId: "alex" }],
      failedIssues: [{ issueKey: "APP-1" }],
    });

    expect(jira.assignIssue).toHaveBeenCalledTimes(2);
    expect(jira.assignIssue).toHaveBeenNthCalledWith(1, "APP-1", "alex");
    expect(jira.assignIssue).toHaveBeenNthCalledWith(2, "APP-4", "alex");
  });

  it("autoAssign rejects when unassigned issues exist but there are no active members", async () => {
    const jira = fakeJira();
    const service = new IssueService({
      jira,
      projectService: fakeProjectService(),
      teamService: {
        getTeam: vi.fn().mockResolvedValue([
          {
            accountId: "inactive",
            displayName: "Inactive User",
            active: false,
            assignedIssueCount: 0,
            recentlyUpdatedIssueCount: 0,
            activityScore: 0,
          },
        ]),
      },
    });

    await expect(service.autoAssign("APP")).rejects.toMatchObject({
      message: "No active project members are available for assignment",
      status: 409,
      expose: true,
    });
    expect(jira.assignIssue).not.toHaveBeenCalled();
  });
});

function fakeJira() {
  return {
    assignIssue: vi.fn().mockResolvedValue(undefined),
    changeIssuePriority: vi.fn().mockResolvedValue(undefined),
    getPriorities: vi.fn().mockResolvedValue(jiraPriorities),
  };
}

function fakeProjectService() {
  return {
    getProjectDashboard: vi.fn().mockResolvedValue(dashboardResponse),
  };
}

function fakeTeamService() {
  return {
    getTeam: vi.fn().mockResolvedValue(teamMembersResponse),
  };
}

function sequenceRandom(values: number[]) {
  let index = 0;

  return () => values[index++] ?? 0;
}
