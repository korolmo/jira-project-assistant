import type { GetProjectDashboardResponse, TeamMemberSummary } from "../types/api.js";
import type { JiraIssue, JiraPriority, JiraProject, JiraUser } from "../types/jira.js";

export const now = new Date("2026-06-02T12:00:00.000Z");

export const jiraProjects: JiraProject[] = [
  { id: "10000", key: "APP", name: "Application" },
  { id: "10001", key: "OPS", name: "Operations" },
];

export const alexUser: JiraUser = {
  accountId: "alex",
  displayName: "Alex Kim",
  active: true,
  avatarUrls: {
    "48x48": "https://example.test/alex.png",
  },
};

export const samUser: JiraUser = {
  accountId: "sam",
  displayName: "Sam Lee",
  active: true,
};

export const inactiveUser: JiraUser = {
  accountId: "inactive",
  displayName: "Inactive User",
  active: false,
};

export const jiraAssignableUsers: JiraUser[] = [inactiveUser, alexUser, samUser];

export const jiraPriorities: JiraPriority[] = [
  { id: "2", name: "High" },
  { id: "3", name: "Medium" },
  { id: "4", name: "Low" },
];

export const jiraIssues: JiraIssue[] = [
  {
    id: "20000",
    key: "APP-1",
    fields: {
      summary: "Unassigned login bug",
      status: { id: "1", name: "To Do" },
      assignee: null,
      priority: { id: "2", name: "High" },
      duedate: null,
      updated: "2026-06-02T09:00:00.000Z",
    },
  },
  {
    id: "20001",
    key: "APP-2",
    fields: {
      summary: "Low priority due soon",
      status: { id: "2", name: "In Progress" },
      assignee: alexUser,
      priority: { id: "4", name: "Low" },
      duedate: "2026-06-04",
      updated: "2026-06-01T09:00:00.000Z",
    },
  },
  {
    id: "20002",
    key: "APP-3",
    fields: {
      summary: "Completed cleanup",
      status: { id: "3", name: "Готово", statusCategory: { key: "done" } },
      assignee: alexUser,
      priority: { id: "3", name: "Medium" },
      duedate: null,
      updated: "2026-05-20T09:00:00.000Z",
    },
  },
  {
    id: "20003",
    key: "APP-4",
    fields: {
      summary: "Unassigned settings task",
      status: { id: "1", name: "To Do" },
      assignee: null,
      priority: { id: "3", name: "Medium" },
      duedate: null,
      updated: "2026-06-02T10:00:00.000Z",
    },
  },
];

export const dashboardResponse: GetProjectDashboardResponse = {
  project: { id: "10000", key: "APP", name: "Application" },
  issues: [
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
  ],
  stats: {
    totalIssues: 2,
    unassignedIssues: 2,
    lowPriorityCloseDueDateIssues: 0,
    completedIssues: 0,
  },
};

export const teamMembersResponse: TeamMemberSummary[] = [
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
];
