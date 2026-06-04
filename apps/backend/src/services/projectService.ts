import { detectIssueProblem } from "../domain/issueProblem.js";
import type { GetProjectDashboardResponse, IssueSummary, ProjectStats, ProjectSummary, UserSummary } from "../types/api.js";
import type { JiraIssue, JiraProject, JiraSearchResponse, JiraUser } from "../types/jira.js";

export type ProjectServiceJiraClient = {
  getProjects(): Promise<JiraProject[]>;
  searchIssues(projectKey: string): Promise<JiraSearchResponse>;
};

export type ProjectServiceOptions = {
  jira: ProjectServiceJiraClient;
  now?: () => Date;
};

export class ProjectService {
  private readonly jira: ProjectServiceJiraClient;
  private readonly now: () => Date;

  constructor(options: ProjectServiceOptions) {
    this.jira = options.jira;
    this.now = options.now ?? (() => new Date());
  }

  async getProjects(): Promise<ProjectSummary[]> {
    const projects = await this.jira.getProjects();

    return projects.map(mapProject);
  }

  async getProjectDashboard(projectKey: string): Promise<GetProjectDashboardResponse> {
    const [projects, searchResponse] = await Promise.all([
      this.jira.getProjects(),
      this.jira.searchIssues(projectKey),
    ]);
    const project = projects.find((candidate) => candidate.key === projectKey);
    const issues = searchResponse.issues.map((issue) => mapIssue(issue, this.now()));

    return {
      project: project ? mapProject(project) : { id: projectKey, key: projectKey, name: projectKey },
      issues,
      stats: computeStats(issues, searchResponse.issues),
    };
  }
}

export function mapProject(project: JiraProject): ProjectSummary {
  return {
    id: project.id,
    key: project.key,
    name: project.name,
  };
}

export function mapIssue(issue: JiraIssue, now: Date): IssueSummary {
  const assignee = issue.fields.assignee ? mapUser(issue.fields.assignee) : null;
  const priority = issue.fields.priority
    ? {
        id: issue.fields.priority.id,
        name: issue.fields.priority.name,
      }
    : null;
  const mappedIssue: IssueSummary = {
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    status: issue.fields.status.name,
    assignee,
    priority,
    dueDate: issue.fields.duedate,
    updated: issue.fields.updated,
    problem: null,
  };

  return {
    ...mappedIssue,
    problem: detectIssueProblem({
      assignee: mappedIssue.assignee,
      priority: mappedIssue.priority,
      dueDate: mappedIssue.dueDate,
      now,
    }),
  };
}

export function mapUser(user: JiraUser): UserSummary {
  const avatarUrl = user.avatarUrls?.["48x48"] ?? Object.values(user.avatarUrls ?? {})[0];
  const summary: UserSummary = {
    accountId: user.accountId,
    displayName: user.displayName,
    active: user.active,
  };

  if (avatarUrl) {
    summary.avatarUrl = avatarUrl;
  }

  return summary;
}

function computeStats(issues: IssueSummary[], jiraIssues: JiraIssue[]): ProjectStats {
  return {
    totalIssues: issues.length,
    unassignedIssues: issues.filter((issue) => issue.assignee === null).length,
    lowPriorityCloseDueDateIssues: issues.filter((issue) => issue.problem?.kind === "low-priority-close-due-date").length,
    completedIssues: jiraIssues.filter(
      (issue) =>
        issue.fields.status.statusCategory?.key === "done" ||
        completedStatusNames.has(issue.fields.status.name.toLowerCase()),
    ).length,
  };
}

const completedStatusNames = new Set(["done", "closed", "resolved"]);
