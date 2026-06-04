// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitForElementToBeRemoved,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { RemoteClient } from "./api/remoteClient";
import type { AutoAssignResponse } from "./types/api";

vi.mock("@forge/bridge", () => ({
  invokeRemote: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

describe("App", () => {
  it("renders project statistics, issue table and problem actions", async () => {
    renderApp();

    expect(
      await screen.findByRole("heading", { name: "Jira Project Assistant" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Application (APP)")).toBeInTheDocument();
    expect(await screen.findByText("APP-1")).toBeInTheDocument();
    expect(screen.getByText("Total issues")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Auto-assign unassigned" }),
    ).toBeEnabled();

    expect(screen.getByRole("columnheader", { name: "Key" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Summary" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Assignee" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Priority" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();

    expect(screen.getByText("Unassigned login bug")).toBeInTheDocument();
    expect(screen.getAllByText("Unassigned").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Fix APP-1" })).toBeEnabled();
    expect(screen.getByTestId("issue-row-APP-1")).toHaveAttribute(
      "data-problem",
      "critical",
    );

    expect(screen.getByText("APP-2")).toBeInTheDocument();
    expect(screen.getByTestId("issue-row-APP-2")).toHaveAttribute(
      "data-problem",
      "warning",
    );
  });

  it("assigns an unassigned issue from the Fix dialog", async () => {
    const { client } = renderApp();
    const user = userEvent.setup();

    await screen.findByText("APP-1");
    await user.click(screen.getByRole("button", { name: "Fix APP-1" }));
    expect(
      await screen.findByRole("heading", {
        name: "Assign APP-1",
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Assign Alex Kim" }));

    expect(client.assignIssue).toHaveBeenCalledWith("APP-1", "alex");
  });

  it("keeps the Fix dialog open and shows an error when assignment fails", async () => {
    renderApp({
      assignIssue: vi.fn().mockRejectedValue(new Error("Jira assignment failed")),
    });
    const user = userEvent.setup();

    await screen.findByText("APP-1");
    await user.click(screen.getByRole("button", { name: "Fix APP-1" }));
    await user.click(screen.getByRole("button", { name: "Assign Alex Kim" }));

    expect(await screen.findByText("Failed to assign the issue.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Assign APP-1" }),
    ).toBeInTheDocument();
  });

  it("changes low priority issue priority from the Fix dialog", async () => {
    const { client } = renderApp();
    const user = userEvent.setup();

    await screen.findByText("APP-2");
    await user.click(screen.getByRole("button", { name: "Fix APP-2" }));
    expect(
      await screen.findByRole("heading", {
        name: "Raise priority for APP-2",
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Set priority High" }),
    );

    expect(client.changePriority).toHaveBeenCalledWith("APP-2", "High");
  });

  it("requires confirmation before auto-assigning unassigned issues", async () => {
    const { client } = renderApp();
    const user = userEvent.setup();

    await screen.findByText("APP-1");
    await user.click(
      screen.getByRole("button", { name: "Auto-assign unassigned" }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Auto-assign unassigned",
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm assignment" }));

    expect(client.autoAssign).toHaveBeenCalledWith("APP");
  });

  it("shows auto-assign progress optimistically before the random plan arrives", async () => {
    const response = deferred<AutoAssignResponse>();
    renderApp({
      autoAssign: vi.fn().mockReturnValue(response.promise),
    });
    const user = userEvent.setup();

    await screen.findByText("APP-1");
    await user.click(
      screen.getByRole("button", { name: "Auto-assign unassigned" }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm assignment" }));

    expect(await screen.findByTestId("issue-row-APP-1")).toHaveAttribute(
      "data-problem",
      "none",
    );
    expect(screen.getByText("Assigning...")).toBeInTheDocument();

    response.resolve({
      assignedIssues: [{ issueKey: "APP-1", accountId: "alex" }],
      failedIssues: [],
    });
    await waitForElementToBeRemoved(
      screen.getByRole("heading", { name: "Auto-assign unassigned" }),
    );
  });

  it("warns when auto-assign completes with partial errors", async () => {
    renderApp({
      autoAssign: vi.fn().mockResolvedValue({
        assignedIssues: [],
        failedIssues: [{ issueKey: "APP-1" }],
      }),
    });
    const user = userEvent.setup();

    await screen.findByText("APP-1");
    await user.click(
      screen.getByRole("button", { name: "Auto-assign unassigned" }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm assignment" }));

    expect(
      await screen.findByText("Failed to auto-assign 1 issue."),
    ).toBeInTheDocument();
  });

  it("renders team workload and activity on the Team tab", async () => {
    renderApp();
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: "Jira Project Assistant" });
    await user.click(screen.getByRole("tab", { name: "Team" }));

    expect(await screen.findByText("Alex Kim")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Member" })).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Assigned" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Recently updated" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Activity" })).toBeInTheDocument();
    expect(screen.getByText("55%")).toBeInTheDocument();
  });

  it("renders the maximum normalized activity as 100 percent", async () => {
    renderApp({
      getTeam: vi.fn().mockResolvedValue([
        {
          accountId: "alex",
          displayName: "Alex Kim",
          active: true,
          assignedIssueCount: 80,
          recentlyUpdatedIssueCount: 20,
          activityScore: 100,
        },
      ]),
    });
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: "Jira Project Assistant" });
    await user.click(screen.getByRole("tab", { name: "Team" }));

    expect(await screen.findByText("100%")).toBeInTheDocument();
  });
});

function renderApp(clientOverrides: Partial<RemoteClient> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const client: RemoteClient = {
    getProjects: vi
      .fn()
      .mockResolvedValue([{ id: "10000", key: "APP", name: "Application" }]),
    getProjectDashboard: vi.fn().mockResolvedValue({
      project: { id: "10000", key: "APP", name: "Application" },
      issues: [
        {
          id: "20000",
          key: "APP-1",
          summary: "Unassigned login bug",
          status: "To Do",
          assignee: null,
          priority: { id: "3", name: "Medium" },
          dueDate: null,
          updated: "2026-06-02T09:00:00.000Z",
          problem: { kind: "unassigned", severity: "critical" },
        },
        {
          id: "20001",
          key: "APP-2",
          summary: "Deadline risk",
          status: "In Progress",
          assignee: { accountId: "alex", displayName: "Alex Kim", active: true },
          priority: { id: "4", name: "Low" },
          dueDate: "2026-06-04",
          updated: "2026-06-02T10:00:00.000Z",
          problem: {
            kind: "low-priority-close-due-date",
            severity: "warning",
            daysUntilDue: 1,
          },
        },
      ],
      stats: {
        totalIssues: 2,
        unassignedIssues: 1,
        lowPriorityCloseDueDateIssues: 1,
        completedIssues: 0,
      },
    }),
    getTeam: vi.fn().mockResolvedValue([
      {
        accountId: "alex",
        displayName: "Alex Kim",
        active: true,
        assignedIssueCount: 1,
        recentlyUpdatedIssueCount: 1,
        activityScore: 55,
      },
    ]),
    assignIssue: vi.fn().mockResolvedValue({ ok: true }),
    changePriority: vi.fn().mockResolvedValue({ ok: true }),
    autoAssign: vi.fn().mockResolvedValue({ assignedIssues: [], failedIssues: [] }),
    ...clientOverrides,
  };

  render(
    <QueryClientProvider client={queryClient}>
      <App client={client} />
    </QueryClientProvider>,
  );

  return { client, queryClient };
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
