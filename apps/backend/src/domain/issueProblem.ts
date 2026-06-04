import type { IssueProblem, IssueSummary } from "../types/api.js";

export type DetectIssueProblemInput = Pick<IssueSummary, "assignee" | "priority" | "dueDate"> & {
  now: Date;
};

const lowPriorityNames = new Set(["Low", "Lowest"]);
const millisecondsPerDay = 24 * 60 * 60 * 1000;

export function detectIssueProblem(input: DetectIssueProblemInput): IssueProblem | null {
  if (input.assignee === null) {
    return { kind: "unassigned", severity: "critical" };
  }

  if (!input.priority || !lowPriorityNames.has(input.priority.name) || !input.dueDate) {
    return null;
  }

  const daysUntilDue = getUtcCalendarDaysUntil(input.now, input.dueDate);

  if (daysUntilDue === null) {
    return null;
  }

  if (daysUntilDue < 0 || daysUntilDue > 3) {
    return null;
  }

  return { kind: "low-priority-close-due-date", severity: "warning", daysUntilDue };
}

function getUtcCalendarDaysUntil(now: Date, dueDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const nowUtcDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dueUtcDay = Date.UTC(year, month - 1, day);
  const due = new Date(dueUtcDay);

  if (due.getUTCFullYear() !== year || due.getUTCMonth() !== month - 1 || due.getUTCDate() !== day) {
    return null;
  }

  return Math.round((dueUtcDay - nowUtcDay) / millisecondsPerDay);
}
