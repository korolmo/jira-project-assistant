import { calculateActivityScore } from "../domain/activity.js";
import { mapUser } from "./projectService.js";
import type { TeamMemberSummary } from "../types/api.js";
import type { JiraSearchResponse, JiraUser } from "../types/jira.js";

export type TeamServiceJiraClient = {
  getAssignableUsers(projectKey: string): Promise<JiraUser[]>;
  searchIssues(projectKey: string): Promise<JiraSearchResponse>;
};

export type TeamServiceOptions = {
  jira: TeamServiceJiraClient;
  now?: () => Date;
};

const recentWindowMs = 7 * 24 * 60 * 60 * 1000;

export class TeamService {
  private readonly jira: TeamServiceJiraClient;
  private readonly now: () => Date;

  constructor(options: TeamServiceOptions) {
    this.jira = options.jira;
    this.now = options.now ?? (() => new Date());
  }

  async getTeam(projectKey: string): Promise<TeamMemberSummary[]> {
    const [users, searchResponse] = await Promise.all([
      this.jira.getAssignableUsers(projectKey),
      this.jira.searchIssues(projectKey),
    ]);
    const now = this.now();

    return users.map((user) => {
      const assignedIssues = searchResponse.issues.filter((issue) => issue.fields.assignee?.accountId === user.accountId);
      const recentlyUpdatedIssueCount = assignedIssues.filter((issue) => isRecentlyUpdated(issue.fields.updated, now)).length;
      const assignedIssueCount = assignedIssues.length;

      return {
        ...mapUser(user),
        assignedIssueCount,
        recentlyUpdatedIssueCount,
        activityScore: calculateActivityScore({ assignedIssueCount, recentlyUpdatedIssueCount }),
      };
    });
  }
}

function isRecentlyUpdated(updated: string, now: Date): boolean {
  const updatedAt = new Date(updated);

  if (Number.isNaN(updatedAt.getTime())) {
    return false;
  }

  const ageMs = now.getTime() - updatedAt.getTime();

  return ageMs >= 0 && ageMs <= recentWindowMs;
}
