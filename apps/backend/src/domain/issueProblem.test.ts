import { describe, expect, it } from "vitest";
import { detectIssueProblem } from "./issueProblem.js";

describe("detectIssueProblem", () => {
  it("returns a critical unassigned problem when assignee is null", () => {
    expect(
      detectIssueProblem({
        assignee: null,
        priority: { id: "3", name: "High" },
        dueDate: null,
        now: new Date("2026-06-01T12:00:00.000Z"),
      }),
    ).toEqual({ kind: "unassigned", severity: "critical" });
  });

  it("prioritizes unassigned over a low-priority close due date", () => {
    expect(
      detectIssueProblem({
        assignee: { accountId: "user-1", displayName: "Alex", active: true },
        priority: { id: "5", name: "Low" },
        dueDate: "2026-06-03",
        now: new Date("2026-06-01T23:30:00.000Z"),
      }),
    ).toEqual({ kind: "low-priority-close-due-date", severity: "warning", daysUntilDue: 2 });

    expect(
      detectIssueProblem({
        assignee: null,
        priority: { id: "5", name: "Low" },
        dueDate: "2026-06-03",
        now: new Date("2026-06-01T23:30:00.000Z"),
      }),
    ).toEqual({ kind: "unassigned", severity: "critical" });
  });

  it("detects Low and Lowest priorities due within the next 3 UTC calendar days", () => {
    expect(
      detectIssueProblem({
        assignee: { accountId: "user-1", displayName: "Alex", active: true },
        priority: { id: "5", name: "Low" },
        dueDate: "2026-06-01",
        now: new Date("2026-06-01T23:59:59.000Z"),
      }),
    ).toEqual({ kind: "low-priority-close-due-date", severity: "warning", daysUntilDue: 0 });

    expect(
      detectIssueProblem({
        assignee: { accountId: "user-1", displayName: "Alex", active: true },
        priority: { id: "6", name: "Lowest" },
        dueDate: "2026-06-04",
        now: new Date("2026-06-01T00:00:01.000Z"),
      }),
    ).toEqual({ kind: "low-priority-close-due-date", severity: "warning", daysUntilDue: 3 });
  });

  it("returns null for issues that are not low priority with close due dates", () => {
    const assigned = { accountId: "user-1", displayName: "Alex", active: true };
    const now = new Date("2026-06-01T12:00:00.000Z");

    expect(detectIssueProblem({ assignee: assigned, priority: { id: "2", name: "High" }, dueDate: "2026-06-03", now })).toBeNull();
    expect(detectIssueProblem({ assignee: assigned, priority: { id: "5", name: "Low" }, dueDate: null, now })).toBeNull();
    expect(detectIssueProblem({ assignee: assigned, priority: { id: "5", name: "Low" }, dueDate: "2026-05-31", now })).toBeNull();
    expect(detectIssueProblem({ assignee: assigned, priority: { id: "5", name: "Low" }, dueDate: "2026-06-05", now })).toBeNull();
  });

  it("returns null for malformed due dates", () => {
    const assigned = { accountId: "user-1", displayName: "Alex", active: true };
    const now = new Date("2026-06-01T12:00:00.000Z");

    expect(detectIssueProblem({ assignee: assigned, priority: { id: "5", name: "Low" }, dueDate: "2026-06-xx", now })).toBeNull();
    expect(detectIssueProblem({ assignee: assigned, priority: { id: "5", name: "Low" }, dueDate: "2026-06", now })).toBeNull();
  });
});
