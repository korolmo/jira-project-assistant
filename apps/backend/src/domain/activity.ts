export type ActivityScoreInput = {
  assignedIssueCount: number;
  recentlyUpdatedIssueCount: number;
};

export function calculateActivityScore(input: ActivityScoreInput): number {
  const score = input.assignedIssueCount + input.recentlyUpdatedIssueCount * 2;

  return Math.min(100, Math.max(0, score));
}
