import { describe, expect, it } from "vitest";
import { planAutoAssignments } from "./autoAssign.js";

describe("planAutoAssignments", () => {
  it("assigns issues to random active members", () => {
    const randomValues = [0.99, 0.99, 0, 0, 0.99];
    let randomIndex = 0;

    expect(
      planAutoAssignments({
        issueKeys: ["APP-1", "APP-2", "APP-3", "APP-4", "APP-5"],
        members: [
          { accountId: "inactive", active: false },
          { accountId: "alex", active: true },
          { accountId: "sam", active: true },
        ],
        random: () => randomValues[randomIndex++]!,
      }),
    ).toEqual([
      { issueKey: "APP-1", accountId: "sam" },
      { issueKey: "APP-2", accountId: "sam" },
      { issueKey: "APP-3", accountId: "alex" },
      { issueKey: "APP-4", accountId: "alex" },
      { issueKey: "APP-5", accountId: "sam" },
    ]);
  });

  it("returns no assignments when there are no active members", () => {
    expect(
      planAutoAssignments({
        issueKeys: ["APP-1", "APP-2"],
        members: [
          { accountId: "inactive-1", active: false },
          { accountId: "inactive-2", active: false },
        ],
      }),
    ).toEqual([]);
  });
});
