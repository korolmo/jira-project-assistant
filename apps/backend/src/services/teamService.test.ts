import { describe, expect, it, vi } from "vitest";
import { TeamService } from "./teamService.js";
import { jiraAssignableUsers, jiraIssues, now } from "../test/fixtures.js";

describe("TeamService", () => {
  it("combines assignable users and current issues into team activity summaries", async () => {
    const service = new TeamService({ jira: fakeJira(), now: () => now });

    await expect(service.getTeam("APP")).resolves.toEqual([
      {
        accountId: "inactive",
        displayName: "Inactive User",
        active: false,
        assignedIssueCount: 0,
        recentlyUpdatedIssueCount: 0,
        activityScore: 0,
      },
      {
        accountId: "alex",
        displayName: "Alex Kim",
        avatarUrl: "https://example.test/alex.png",
        active: true,
        assignedIssueCount: 2,
        recentlyUpdatedIssueCount: 1,
        activityScore: 4,
      },
      {
        accountId: "sam",
        displayName: "Sam Lee",
        active: true,
        assignedIssueCount: 0,
        recentlyUpdatedIssueCount: 0,
        activityScore: 0,
      },
    ]);
  });
});

function fakeJira() {
  return {
    getAssignableUsers: vi.fn().mockResolvedValue(jiraAssignableUsers),
    searchIssues: vi.fn().mockResolvedValue({ issues: jiraIssues, total: jiraIssues.length }),
  };
}
