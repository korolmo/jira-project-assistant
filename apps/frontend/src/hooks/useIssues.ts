import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { defaultRemoteClient, type RemoteClient } from "../api/remoteClient";
import type {
  AssignIssueRequest,
  AutoAssignResponse,
  ChangePriorityRequest,
  GetProjectDashboardResponse,
  TeamMemberSummary,
  UserSummary,
} from "../types/api";
import { projectDashboardQueryKey } from "./useProjects";
import { teamQueryKey } from "./useTeam";

const autoAssignPendingAssignee: UserSummary = {
  accountId: "__auto_assign_pending__",
  displayName: "Assigning...",
  active: true,
};

export function applyAssignIssueOptimisticUpdate(
  queryClient: QueryClient,
  projectKey: string,
  assignment: AssignIssueRequest,
) {
  const assignee = buildOptimisticAssignee(queryClient, projectKey, assignment.accountId);

  updateDashboardIssue(queryClient, projectKey, assignment.issueKey, (issue) => ({
    ...issue,
    assignee,
    problem: issue.problem?.kind === "unassigned" ? null : issue.problem,
  }));
}

export function applyChangePriorityOptimisticUpdate(
  queryClient: QueryClient,
  projectKey: string,
  change: ChangePriorityRequest,
) {
  updateDashboardIssue(queryClient, projectKey, change.issueKey, (issue) => ({
    ...issue,
    priority: {
      id: issue.priority?.id ?? change.priorityName,
      name: change.priorityName,
    },
    problem:
      issue.problem?.kind === "low-priority-close-due-date" ? null : issue.problem,
  }));
}

export function applyAutoAssignCacheUpdate(
  queryClient: QueryClient,
  projectKey: string,
  response: AutoAssignResponse,
  previousDashboard?: GetProjectDashboardResponse,
) {
  if (previousDashboard && response.failedIssues.length > 0) {
    restoreFailedAutoAssignIssues(
      queryClient,
      projectKey,
      response.failedIssues.map((issue) => issue.issueKey),
      previousDashboard,
    );
  }

  for (const assignment of response.assignedIssues) {
    applyAssignIssueOptimisticUpdate(queryClient, projectKey, {
      issueKey: assignment.issueKey,
      accountId: assignment.accountId,
    });
  }
}

export function applyAutoAssignOptimisticUpdate(
  queryClient: QueryClient,
  projectKey: string,
) {
  queryClient.setQueryData<GetProjectDashboardResponse>(
    projectDashboardQueryKey(projectKey),
    (current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        issues: current.issues.map((issue) =>
          issue.assignee === null
            ? {
                ...issue,
                assignee: autoAssignPendingAssignee,
                problem:
                  issue.problem?.kind === "unassigned" ? null : issue.problem,
              }
            : issue,
        ),
        stats: {
          ...current.stats,
          unassignedIssues: 0,
        },
      };
    },
  );
}

export function useAssignIssueMutation(
  projectKey: string,
  client: RemoteClient = defaultRemoteClient,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (assignment: AssignIssueRequest) =>
      client.assignIssue(assignment.issueKey, assignment.accountId),
    onMutate: async (assignment) => {
      await queryClient.cancelQueries({
        queryKey: projectDashboardQueryKey(projectKey),
      });

      const previousDashboard =
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey(projectKey),
        );

      applyAssignIssueOptimisticUpdate(queryClient, projectKey, assignment);

      return { previousDashboard };
    },
    onError: (_error, _assignment, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(
          projectDashboardQueryKey(projectKey),
          context.previousDashboard,
        );
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: projectDashboardQueryKey(projectKey),
        }),
        queryClient.invalidateQueries({ queryKey: teamQueryKey(projectKey) }),
      ]);
    },
  });
}

export function useChangePriorityMutation(
  projectKey: string,
  client: RemoteClient = defaultRemoteClient,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (change: ChangePriorityRequest) =>
      client.changePriority(change.issueKey, change.priorityName),
    onMutate: async (change) => {
      await queryClient.cancelQueries({
        queryKey: projectDashboardQueryKey(projectKey),
      });

      const previousDashboard =
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey(projectKey),
        );

      applyChangePriorityOptimisticUpdate(queryClient, projectKey, change);

      return { previousDashboard };
    },
    onError: (_error, _change, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(
          projectDashboardQueryKey(projectKey),
          context.previousDashboard,
        );
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: projectDashboardQueryKey(projectKey),
      }),
  });
}

export function useAutoAssignMutation(
  projectKey: string,
  client: RemoteClient = defaultRemoteClient,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => client.autoAssign(projectKey),
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: projectDashboardQueryKey(projectKey),
      });

      const previousDashboard =
        queryClient.getQueryData<GetProjectDashboardResponse>(
          projectDashboardQueryKey(projectKey),
        );

      applyAutoAssignOptimisticUpdate(queryClient, projectKey);

      return { previousDashboard };
    },
    onSuccess: (response, _variables, context) => {
      applyAutoAssignCacheUpdate(
        queryClient,
        projectKey,
        response,
        context?.previousDashboard,
      );
    },
    onError: (_error, _variables, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(
          projectDashboardQueryKey(projectKey),
          context.previousDashboard,
        );
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: projectDashboardQueryKey(projectKey),
        }),
        queryClient.invalidateQueries({ queryKey: teamQueryKey(projectKey) }),
      ]);
    },
  });
}

function restoreFailedAutoAssignIssues(
  queryClient: QueryClient,
  projectKey: string,
  failedIssueKeys: string[],
  previousDashboard: GetProjectDashboardResponse,
) {
  const failedIssueKeySet = new Set(failedIssueKeys);
  const previousIssuesByKey = new Map(
    previousDashboard.issues.map((issue) => [issue.key, issue]),
  );

  queryClient.setQueryData<GetProjectDashboardResponse>(
    projectDashboardQueryKey(projectKey),
    (current) => {
      if (!current) {
        return current;
      }

      const issues = current.issues.map((issue) =>
        failedIssueKeySet.has(issue.key)
          ? (previousIssuesByKey.get(issue.key) ?? issue)
          : issue,
      );

      return {
        ...current,
        issues,
        stats: {
          ...current.stats,
          unassignedIssues: issues.filter((issue) => issue.assignee === null).length,
        },
      };
    },
  );
}

function buildOptimisticAssignee(
  queryClient: QueryClient,
  projectKey: string,
  accountId: string,
): UserSummary {
  const team = queryClient.getQueryData<TeamMemberSummary[]>(teamQueryKey(projectKey));
  const member = team?.find((candidate) => candidate.accountId === accountId);

  return {
    accountId,
    displayName: member?.displayName ?? accountId,
    active: member?.active ?? true,
    ...(member?.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
  };
}

function updateDashboardIssue(
  queryClient: QueryClient,
  projectKey: string,
  issueKey: string,
  updateIssue: (
    issue: GetProjectDashboardResponse["issues"][number],
  ) => GetProjectDashboardResponse["issues"][number],
) {
  queryClient.setQueryData<GetProjectDashboardResponse>(
    projectDashboardQueryKey(projectKey),
    (current) => {
      if (!current) {
        return current;
      }

      let resolvedUnassignedIssueCount = 0;
      let resolvedLowPriorityCloseDueDateCount = 0;
      const issues = current.issues.map((issue) => {
        if (issue.key !== issueKey) {
          return issue;
        }

        const updated = updateIssue(issue);

        if (issue.assignee === null && updated.assignee !== null) {
          resolvedUnassignedIssueCount += 1;
        }

        if (
          issue.problem?.kind === "low-priority-close-due-date" &&
          updated.problem?.kind !== "low-priority-close-due-date"
        ) {
          resolvedLowPriorityCloseDueDateCount += 1;
        }

        return updated;
      });

      return {
        ...current,
        issues,
        stats: {
          ...current.stats,
          unassignedIssues: Math.max(
            0,
            current.stats.unassignedIssues - resolvedUnassignedIssueCount,
          ),
          lowPriorityCloseDueDateIssues: Math.max(
            0,
            current.stats.lowPriorityCloseDueDateIssues -
              resolvedLowPriorityCloseDueDateCount,
          ),
        },
      };
    },
  );
}
