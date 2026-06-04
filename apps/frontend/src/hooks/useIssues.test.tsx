// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";
import type { RemoteClient } from "../api/remoteClient";
import type {
  AutoAssignResponse,
  GetProjectDashboardResponse,
  TeamMemberSummary,
} from "../types/api";
import {
  applyAssignIssueOptimisticUpdate,
  applyAutoAssignCacheUpdate,
  applyChangePriorityOptimisticUpdate,
  useAutoAssignMutation,
} from "./useIssues";
import { projectDashboardQueryKey } from "./useProjects";
import { teamQueryKey } from "./useTeam";

vi.mock("@forge/bridge", () => ({
  invokeRemote: vi.fn(),
}));

const dashboard: GetProjectDashboardResponse = {
  project: { id: "10000", key: "APP", name: "Application" },
  issues: [
    {
      id: "20000",
      key: "APP-1",
      summary: "Unassigned login bug",
      status: "To Do",
      assignee: null,
      priority: { id: "2", name: "Low" },
      dueDate: null,
      updated: "2026-06-02T09:00:00.000Z",
      problem: { kind: "unassigned", severity: "critical" },
    },
    {
      id: "20001",
      key: "APP-2",
      summary: "Assigned task",
      status: "To Do",
      assignee: { accountId: "sam", displayName: "Sam Lee", active: true },
      priority: null,
      dueDate: null,
      updated: "2026-06-02T10:00:00.000Z",
      problem: null,
    },
  ],
  stats: {
    totalIssues: 2,
    unassignedIssues: 1,
    lowPriorityCloseDueDateIssues: 0,
    completedIssues: 0,
  },
};

const team: TeamMemberSummary[] = [
  {
    accountId: "alex",
    displayName: "Alex Kim",
    active: true,
    assignedIssueCount: 0,
    recentlyUpdatedIssueCount: 0,
    activityScore: 0,
  },
];

describe("issue cache updates", () => {
  it("optimistically assigns an issue using the matching team member display name", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(projectDashboardQueryKey("APP"), dashboard);
    queryClient.setQueryData(teamQueryKey("APP"), team);

    applyAssignIssueOptimisticUpdate(queryClient, "APP", {
      issueKey: "APP-1",
      accountId: "alex",
    });

    const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
      projectDashboardQueryKey("APP"),
    );

    expect(updated?.issues[0]?.assignee).toEqual({
      accountId: "alex",
      displayName: "Alex Kim",
      active: true,
    });
    expect(updated?.issues[0]?.problem).toBeNull();
  });

  it("falls back to accountId as displayName when the team member is not cached", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(projectDashboardQueryKey("APP"), dashboard);

    applyAssignIssueOptimisticUpdate(queryClient, "APP", {
      issueKey: "APP-1",
      accountId: "unknown-account",
    });

    const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
      projectDashboardQueryKey("APP"),
    );

    expect(updated?.issues[0]?.assignee).toMatchObject({
      accountId: "unknown-account",
      displayName: "unknown-account",
      active: true,
    });
  });

  it("optimistically changes a cached issue priority name", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(projectDashboardQueryKey("APP"), {
      ...dashboard,
      issues: [
        {
          ...dashboard.issues[0]!,
          priority: { id: "2", name: "Low" },
          dueDate: "2026-06-03",
          problem: {
            kind: "low-priority-close-due-date",
            severity: "warning",
            daysUntilDue: 1,
          },
        },
      ],
      stats: {
        ...dashboard.stats,
        lowPriorityCloseDueDateIssues: 1,
      },
    });

    applyChangePriorityOptimisticUpdate(queryClient, "APP", {
      issueKey: "APP-1",
      priorityName: "High",
    });

    const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
      projectDashboardQueryKey("APP"),
    );

    expect(updated?.issues[0]?.priority).toEqual({ id: "2", name: "High" });
    expect(updated?.issues[0]?.problem).toBeNull();
    expect(updated?.stats.lowPriorityCloseDueDateIssues).toBe(0);
  });

  it("updates cached assignees from an auto-assign response", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(projectDashboardQueryKey("APP"), dashboard);
    queryClient.setQueryData(teamQueryKey("APP"), team);

    applyAutoAssignCacheUpdate(queryClient, "APP", {
      assignedIssues: [{ issueKey: "APP-1", accountId: "alex" }],
      failedIssues: [],
    });

    const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
      projectDashboardQueryKey("APP"),
    );

    expect(updated?.issues[0]?.assignee?.displayName).toBe("Alex Kim");
  });

  it("optimistically resolves unassigned issues before the auto-assign plan arrives", async () => {
    const response = deferred<AutoAssignResponse>();
    const { queryClient, result } = renderAutoAssignMutation(
      vi.fn().mockReturnValue(response.promise),
    );

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => {
      const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
        projectDashboardQueryKey("APP"),
      );
      expect(updated?.issues[0]?.assignee?.displayName).toBe("Assigning...");
      expect(updated?.issues[0]?.problem).toBeNull();
      expect(updated?.stats.unassignedIssues).toBe(0);
    });

    response.resolve({
      assignedIssues: [{ issueKey: "APP-1", accountId: "alex" }],
      failedIssues: [],
    });

    await waitFor(() => {
      const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
        projectDashboardQueryKey("APP"),
      );
      expect(updated?.issues[0]?.assignee?.displayName).toBe("Alex Kim");
    });
  });

  it("rolls back the optimistic auto-assign update when the request fails", async () => {
    const response = deferred<AutoAssignResponse>();
    const { queryClient, result } = renderAutoAssignMutation(
      vi.fn().mockReturnValue(response.promise),
    );

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => {
      expect(
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey("APP"),
        )?.stats.unassignedIssues,
      ).toBe(0);
    });

    response.reject(new Error("Jira assignment failed"));

    await waitFor(() => {
      expect(
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey("APP"),
        ),
      ).toEqual(dashboard);
    });
  });

  it("restores failed issues after a partial auto-assign response", async () => {
    const response = deferred<AutoAssignResponse>();
    const { queryClient, result } = renderAutoAssignMutation(
      vi.fn().mockReturnValue(response.promise),
    );

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => {
      expect(
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey("APP"),
        )?.issues[0]?.problem,
      ).toBeNull();
    });

    response.resolve({
      assignedIssues: [],
      failedIssues: [{ issueKey: "APP-1" }],
    });

    await waitFor(() => {
      const updated = queryClient.getQueryData<GetProjectDashboardResponse>(
        projectDashboardQueryKey("APP"),
      );
      expect(updated?.issues[0]).toEqual(dashboard.issues[0]);
      expect(updated?.stats.unassignedIssues).toBe(1);
    });
  });
});

function renderAutoAssignMutation(autoAssign: RemoteClient["autoAssign"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(projectDashboardQueryKey("APP"), dashboard);
  queryClient.setQueryData(teamQueryKey("APP"), team);

  const client = {
    autoAssign,
  } as RemoteClient;
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useAutoAssignMutation("APP", client), {
    wrapper,
  });

  return { queryClient, result };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, reject, resolve };
}
