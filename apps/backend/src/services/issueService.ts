import { planAutoAssignments } from "../domain/autoAssign.js";
import type { AutoAssignResponse, ChangePriorityRequest, GetProjectDashboardResponse, TeamMemberSummary } from "../types/api.js";
import type { JiraPriority } from "../types/jira.js";

export type IssueServiceJiraClient = {
  assignIssue(issueKey: string, accountId: string): Promise<void>;
  changeIssuePriority(issueKey: string, priorityId: string): Promise<void>;
  getPriorities(): Promise<JiraPriority[]>;
};

export type IssueServiceProjectService = {
  getProjectDashboard(projectKey: string): Promise<GetProjectDashboardResponse>;
};

export type IssueServiceTeamService = {
  getTeam(projectKey: string): Promise<TeamMemberSummary[]>;
};

export type IssueServiceOptions = {
  jira: IssueServiceJiraClient;
  projectService: IssueServiceProjectService;
  teamService: IssueServiceTeamService;
  random?: () => number;
};

export class IssueService {
  private readonly jira: IssueServiceJiraClient;
  private readonly projectService: IssueServiceProjectService;
  private readonly teamService: IssueServiceTeamService;
  private readonly random: () => number;

  constructor(options: IssueServiceOptions) {
    this.jira = options.jira;
    this.projectService = options.projectService;
    this.teamService = options.teamService;
    this.random = options.random ?? Math.random;
  }

  async assignIssue(issueKey: string, accountId: string): Promise<void> {
    await this.jira.assignIssue(issueKey, accountId);
  }

  async changePriority(issueKey: string, priorityName: ChangePriorityRequest["priorityName"]): Promise<void> {
    const priorities = await this.jira.getPriorities();
    const priority = priorities.find((candidate) => candidate.name === priorityName);

    if (!priority) {
      throw new Error(`Jira priority "${priorityName}" was not found`);
    }

    await this.jira.changeIssuePriority(issueKey, priority.id);
  }

  async autoAssign(projectKey: string): Promise<AutoAssignResponse> {
    const [dashboard, members] = await Promise.all([
      this.projectService.getProjectDashboard(projectKey),
      this.teamService.getTeam(projectKey),
    ]);
    const unassignedIssueKeys = dashboard.issues
      .filter((issue) => issue.assignee === null)
      .map((issue) => issue.key);
    const hasActiveMembers = members.some((member) => member.active);

    if (unassignedIssueKeys.length > 0 && !hasActiveMembers) {
      throw Object.assign(
        new Error("No active project members are available for assignment"),
        { status: 409, expose: true },
      );
    }

    const assignedIssues = planAutoAssignments({
      issueKeys: unassignedIssueKeys,
      members,
      random: this.random,
    });

    const results = await Promise.allSettled(
      assignedIssues.map((assignment) =>
        this.jira.assignIssue(assignment.issueKey, assignment.accountId),
      ),
    );
    const successfulAssignments = assignedIssues.filter(
      (_assignment, index) => results[index]?.status === "fulfilled",
    );
    const failedIssues = assignedIssues
      .filter((_assignment, index) => results[index]?.status === "rejected")
      .map(({ issueKey }) => ({ issueKey }));

    return { assignedIssues: successfulAssignments, failedIssues };
  }
}
