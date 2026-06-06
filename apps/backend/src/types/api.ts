export type ProjectSummary = {
  id: string;
  key: string;
  name: string;
};

export type IssuePriorityName = string;

export type IssueSummary = {
  id: string;
  key: string;
  summary: string;
  status: string;
  assignee: UserSummary | null;
  priority: {
    id: string;
    name: IssuePriorityName;
  } | null;
  dueDate: string | null;
  updated: string;
  problem: IssueProblem | null;
};

export type IssueProblem =
  | { kind: "unassigned"; severity: "critical" }
  | { kind: "low-priority-close-due-date"; severity: "warning"; daysUntilDue: number };

export type UserSummary = {
  accountId: string;
  displayName: string;
  avatarUrl?: string;
  active: boolean;
};

export type ProjectStats = {
  totalIssues: number;
  unassignedIssues: number;
  lowPriorityCloseDueDateIssues: number;
  completedIssues: number;
};

export type TeamMemberSummary = UserSummary & {
  assignedIssueCount: number;
  recentlyUpdatedIssueCount: number;
  activityScore: number;
};

export type GetProjectDashboardResponse = {
  project: ProjectSummary;
  issues: IssueSummary[];
  stats: ProjectStats;
};

export type AssignIssueRequest = {
  issueKey: string;
  accountId: string;
};

export type ChangePriorityRequest = {
  issueKey: string;
  priorityName: "Medium" | "High";
};

export type AutoAssignRequest = {
  projectKey: string;
};

export type AutoAssignResponse = {
  assignedIssues: Array<{
    issueKey: string;
    accountId: string;
  }>;
  failedIssues: Array<{
    issueKey: string;
  }>;
};
