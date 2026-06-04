import { describe, expect, it } from "vitest";
import { calculateActivityScore } from "./activity.js";

describe("calculateActivityScore", () => {
  it("adds assigned issue count and double the recently updated issue count", () => {
    expect(calculateActivityScore({ assignedIssueCount: 3, recentlyUpdatedIssueCount: 4 })).toBe(11);
  });

  it("caps activity at 100 percent", () => {
    expect(
      calculateActivityScore({
        assignedIssueCount: 80,
        recentlyUpdatedIssueCount: 20,
      }),
    ).toBe(100);
  });

  it("does not return a negative activity percentage", () => {
    expect(
      calculateActivityScore({
        assignedIssueCount: -3,
        recentlyUpdatedIssueCount: -4,
      }),
    ).toBe(0);
  });
});
