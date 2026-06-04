export type PlanAutoAssignmentsInput = {
  issueKeys: string[];
  members: Array<{ accountId: string; active: boolean }>;
  random?: () => number;
};

export type PlannedAssignment = {
  issueKey: string;
  accountId: string;
};

export function planAutoAssignments(input: PlanAutoAssignmentsInput): PlannedAssignment[] {
  const activeMembers = input.members.filter((member) => member.active);
  const random = input.random ?? Math.random;

  if (activeMembers.length === 0) {
    return [];
  }

  return input.issueKeys.map((issueKey) => {
    const memberIndex = Math.floor(random() * activeMembers.length);

    return {
      issueKey,
      accountId: activeMembers[memberIndex]!.accountId,
    };
  });
}
