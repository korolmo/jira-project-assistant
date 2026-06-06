import AssignmentIndIcon from "@mui/icons-material/AssignmentInd";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import PriorityHighIcon from "@mui/icons-material/PriorityHigh";
import RefreshIcon from "@mui/icons-material/Refresh";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  type SelectChangeEvent,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { defaultRemoteClient, type RemoteClient } from "./api/remoteClient";
import {
  useAssignIssueMutation,
  useAutoAssignMutation,
  useChangePriorityMutation,
} from "./hooks/useIssues";
import { useProjectDashboard, useProjects } from "./hooks/useProjects";
import { useTeam } from "./hooks/useTeam";
import type {
  IssuePriorityName,
  IssueProblem,
  IssueSummary,
  ProjectStats,
  TeamMemberSummary,
} from "./types/api";

export type AppProps = {
  client?: RemoteClient;
};

const emptyStats: ProjectStats = {
  totalIssues: 0,
  unassignedIssues: 0,
  lowPriorityCloseDueDateIssues: 0,
  completedIssues: 0,
};

export function App({ client = defaultRemoteClient }: AppProps) {
  const [selectedProjectKey, setSelectedProjectKey] = useState("");
  const [activeTab, setActiveTab] = useState(0);
  const [issueToFix, setIssueToFix] = useState<IssueSummary | null>(null);
  const [isAutoAssignDialogOpen, setAutoAssignDialogOpen] = useState(false);
  const projectsQuery = useProjects(client);
  const dashboardQuery = useProjectDashboard(selectedProjectKey, client);
  const teamQuery = useTeam(selectedProjectKey, client);
  const assignIssueMutation = useAssignIssueMutation(selectedProjectKey, client);
  const changePriorityMutation = useChangePriorityMutation(selectedProjectKey, client);
  const autoAssignMutation = useAutoAssignMutation(selectedProjectKey, client);

  useEffect(() => {
    if (!selectedProjectKey && projectsQuery.data?.[0]) {
      setSelectedProjectKey(projectsQuery.data[0].key);
    }
  }, [projectsQuery.data, selectedProjectKey]);

  const selectedProject = useMemo(
    () =>
      projectsQuery.data?.find((project) => project.key === selectedProjectKey) ??
      dashboardQuery.data?.project,
    [dashboardQuery.data?.project, projectsQuery.data, selectedProjectKey],
  );
  const stats = dashboardQuery.data?.stats ?? emptyStats;
  const failedAutoAssignCount = autoAssignMutation.data?.failedIssues.length ?? 0;
  const isLoadingProjects = projectsQuery.isLoading;
  const isLoadingDashboard =
    selectedProjectKey.length > 0 && dashboardQuery.isLoading;

  const handleProjectChange = (event: SelectChangeEvent) => {
    setSelectedProjectKey(event.target.value);
    setIssueToFix(null);
  };

  const handleAssignIssue = async (accountId: string) => {
    if (!issueToFix) {
      return;
    }

    try {
      await assignIssueMutation.mutateAsync({
        issueKey: issueToFix.key,
        accountId,
      });
      setIssueToFix(null);
    } catch {
      // React Query exposes the mutation error in the open dialog.
    }
  };

  const handleChangePriority = async (priorityName: "Medium" | "High") => {
    if (!issueToFix) {
      return;
    }

    try {
      await changePriorityMutation.mutateAsync({
        issueKey: issueToFix.key,
        priorityName,
      });
      setIssueToFix(null);
    } catch {
      // React Query exposes the mutation error in the open dialog.
    }
  };

  const handleAutoAssign = async () => {
    try {
      await autoAssignMutation.mutateAsync();
      setAutoAssignDialogOpen(false);
    } catch {
      // React Query exposes the mutation error in the open dialog.
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "grey.100", color: "text.primary" }}>
      <Box
        component="main"
        sx={{
          mx: "auto",
          maxWidth: 1280,
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 3 },
        }}
      >
        <Stack spacing={2.5}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            sx={{
              alignItems: { xs: "stretch", md: "center" },
              justifyContent: "space-between",
            }}
          >
            <Box>
              <Typography component="h1" variant="h4" sx={{ fontWeight: 700 }}>
                Jira Project Assistant
              </Typography>
              <Typography color="text.secondary" variant="body2">
                {selectedProject
                  ? `${selectedProject.name} (${selectedProject.key})`
                  : "Select a Jira project"}
              </Typography>
            </Box>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 260 } }}>
                <InputLabel id="project-select-label">Project</InputLabel>
                <Select
                  IconComponent={KeyboardArrowDownIcon}
                  disabled={isLoadingProjects}
                  label="Project"
                  labelId="project-select-label"
                  onChange={handleProjectChange}
                  value={selectedProjectKey}
                >
                  {(projectsQuery.data ?? []).map((project) => (
                    <MenuItem key={project.id} value={project.key}>
                      {project.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button
                disabled={!selectedProjectKey || stats.unassignedIssues === 0}
                onClick={() => setAutoAssignDialogOpen(true)}
                startIcon={<AssignmentIndIcon />}
                variant="contained"
              >
                Auto-assign unassigned
              </Button>
              <Tooltip title="Refresh project data">
                <span>
                  <IconButton
                    aria-label="Refresh project data"
                    disabled={!selectedProjectKey || dashboardQuery.isFetching}
                    onClick={() => void dashboardQuery.refetch()}
                  >
                    <RefreshIcon />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          </Stack>

          {(projectsQuery.error || dashboardQuery.error) && (
            <Alert severity="error">
              Failed to load Jira data. Check the Forge Remote configuration and try
              again.
            </Alert>
          )}
          {failedAutoAssignCount > 0 && (
            <Alert severity="warning">
              Failed to auto-assign {failedAutoAssignCount}{" "}
              {pluralize(failedAutoAssignCount, "issue", "issues")}.
            </Alert>
          )}

          <Tabs
            onChange={(_event, value: number) => setActiveTab(value)}
            value={activeTab}
          >
            <Tab label="Issues" />
            <Tab label="Team" />
          </Tabs>

          {activeTab === 0 && (
            <Stack spacing={2}>
              <StatsStrip isLoading={isLoadingDashboard} stats={stats} />
              <IssuesTable
                isLoading={isLoadingDashboard}
                issues={dashboardQuery.data?.issues ?? []}
                onFixIssue={setIssueToFix}
              />
            </Stack>
          )}

          {activeTab === 1 && (
            <TeamTable
              error={teamQuery.error}
              isLoading={teamQuery.isLoading}
              members={teamQuery.data ?? []}
            />
          )}
        </Stack>
      </Box>
      <FixIssueDialog
        assignError={assignIssueMutation.error}
        changePriorityError={changePriorityMutation.error}
        isAssigning={assignIssueMutation.isPending}
        isChangingPriority={changePriorityMutation.isPending}
        issue={issueToFix}
        onAssign={handleAssignIssue}
        onChangePriority={handleChangePriority}
        onClose={() => setIssueToFix(null)}
        team={teamQuery.data ?? []}
        teamError={teamQuery.error}
        teamIsLoading={teamQuery.isLoading}
      />
      <AutoAssignDialog
        error={autoAssignMutation.error}
        isOpen={isAutoAssignDialogOpen}
        isPending={autoAssignMutation.isPending}
        onClose={() => setAutoAssignDialogOpen(false)}
        onConfirm={handleAutoAssign}
        unassignedCount={stats.unassignedIssues}
      />
    </Box>
  );
}

function TeamTable({
  error,
  isLoading,
  members,
}: {
  error: Error | null;
  isLoading: boolean;
  members: TeamMemberSummary[];
}) {
  if (error) {
    return <Alert severity="error">Failed to load project members.</Alert>;
  }

  return (
    <TableContainer component={Paper} sx={{ borderRadius: 1 }}>
      <Table aria-label="Project team" size="small">
        <TableHead>
          <TableRow>
            <TableCell>Member</TableCell>
            <TableCell align="right">Assigned</TableCell>
            <TableCell align="right">Recently updated</TableCell>
            <TableCell align="right">Activity</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && (
            <TableRow>
              <TableCell colSpan={4}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <CircularProgress size={18} />
                  <Typography color="text.secondary" variant="body2">
                    Loading team
                  </Typography>
                </Stack>
              </TableCell>
            </TableRow>
          )}
          {!isLoading &&
            members.map((member) => (
              <TableRow key={member.accountId}>
                <TableCell>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Avatar
                      alt={member.displayName}
                      src={member.avatarUrl}
                      sx={{ height: 32, width: 32 }}
                    />
                    <Box>
                      <Typography sx={{ fontWeight: 700 }} variant="body2">
                        {member.displayName}
                      </Typography>
                      <Typography color="text.secondary" variant="caption">
                        {member.active ? "Active" : "Inactive"}
                      </Typography>
                    </Box>
                  </Stack>
                </TableCell>
                <TableCell align="right">{member.assignedIssueCount}</TableCell>
                <TableCell align="right">{member.recentlyUpdatedIssueCount}</TableCell>
                <TableCell align="right">{member.activityScore}%</TableCell>
              </TableRow>
            ))}
          {!isLoading && members.length === 0 && (
            <TableRow>
              <TableCell colSpan={4}>
                <Typography color="text.secondary" variant="body2">
                  No project members found.
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function StatsStrip({
  isLoading,
  stats,
}: {
  isLoading: boolean;
  stats: ProjectStats;
}) {
  const items = [
    { label: "Total issues", value: stats.totalIssues },
    { label: "Unassigned", value: stats.unassignedIssues },
    {
      label: "Low priority risks",
      value: stats.lowPriorityCloseDueDateIssues,
    },
    { label: "Completed", value: stats.completedIssues },
  ];

  return (
    <Box
      sx={{
        display: "grid",
        gap: 1.5,
        gridTemplateColumns: {
          xs: "1fr",
          sm: "repeat(2, minmax(0, 1fr))",
          lg: "repeat(4, minmax(0, 1fr))",
        },
      }}
    >
      {items.map((item) => (
        <Paper key={item.label} sx={{ borderRadius: 1, p: 2 }}>
          <Typography color="text.secondary" variant="body2">
            {item.label}
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            {isLoading ? <CircularProgress size={24} /> : item.value}
          </Typography>
        </Paper>
      ))}
    </Box>
  );
}

function IssuesTable({
  isLoading,
  issues,
  onFixIssue,
}: {
  isLoading: boolean;
  issues: IssueSummary[];
  onFixIssue: (issue: IssueSummary) => void;
}) {
  return (
    <TableContainer component={Paper} sx={{ borderRadius: 1 }}>
      <Table aria-label="Project issues" size="small">
        <TableHead>
          <TableRow>
            <TableCell>Key</TableCell>
            <TableCell>Summary</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Assignee</TableCell>
            <TableCell>Priority</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && (
            <TableRow>
              <TableCell colSpan={6}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <CircularProgress size={18} />
                  <Typography color="text.secondary" variant="body2">
                    Loading issues
                  </Typography>
                </Stack>
              </TableCell>
            </TableRow>
          )}
          {!isLoading &&
            issues.map((issue) => (
              <IssueRow issue={issue} key={issue.id} onFixIssue={onFixIssue} />
            ))}
          {!isLoading && issues.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography color="text.secondary" variant="body2">
                  No issues found for the selected project.
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function IssueRow({
  issue,
  onFixIssue,
}: {
  issue: IssueSummary;
  onFixIssue: (issue: IssueSummary) => void;
}) {
  const problem = getProblemView(issue.problem);

  return (
    <TableRow
      data-problem={issue.problem?.severity ?? "none"}
      data-testid={`issue-row-${issue.key}`}
      sx={{
        bgcolor:
          issue.problem?.severity === "critical"
            ? "rgba(211, 47, 47, 0.08)"
            : issue.problem?.severity === "warning"
              ? "rgba(237, 108, 2, 0.08)"
              : "inherit",
        "&:last-child td": { border: 0 },
      }}
    >
      <TableCell sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{issue.key}</TableCell>
      <TableCell>
        <Stack spacing={0.5}>
          <Typography variant="body2">{issue.summary}</Typography>
          {problem && (
            <Chip
              color={problem.color}
              icon={problem.icon}
              label={problem.label}
              size="small"
              variant="outlined"
              sx={{ alignSelf: "flex-start" }}
            />
          )}
        </Stack>
      </TableCell>
      <TableCell>{issue.status}</TableCell>
      <TableCell>
        {issue.assignee ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Avatar
              alt={issue.assignee.displayName}
              src={issue.assignee.avatarUrl}
              sx={{ height: 28, width: 28 }}
            />
            <Typography variant="body2">{issue.assignee.displayName}</Typography>
          </Stack>
        ) : (
          <Typography color="error.main" variant="body2">
            Unassigned
          </Typography>
        )}
      </TableCell>
      <TableCell>{issue.priority?.name ?? "Not set"}</TableCell>
      <TableCell align="right">
        {issue.problem ? (
          <Button
            aria-label={`Fix ${issue.key}`}
            onClick={() => onFixIssue(issue)}
            size="small"
            startIcon={<AutoFixHighIcon />}
            variant="outlined"
          >
            Fix
          </Button>
        ) : (
          <Typography color="text.secondary" variant="body2">
            No action
          </Typography>
        )}
      </TableCell>
    </TableRow>
  );
}

function FixIssueDialog({
  assignError,
  changePriorityError,
  isAssigning,
  isChangingPriority,
  issue,
  onAssign,
  onChangePriority,
  onClose,
  team,
  teamError,
  teamIsLoading,
}: {
  assignError: Error | null;
  changePriorityError: Error | null;
  isAssigning: boolean;
  isChangingPriority: boolean;
  issue: IssueSummary | null;
  onAssign: (accountId: string) => Promise<void>;
  onChangePriority: (priorityName: "Medium" | "High") => Promise<void>;
  onClose: () => void;
  team: TeamMemberSummary[];
  teamError: Error | null;
  teamIsLoading: boolean;
}) {
  const isUnassigned = issue?.problem?.kind === "unassigned";
  const isPriorityProblem = issue?.problem?.kind === "low-priority-close-due-date";
  const activeTeamMembers = team.filter((member) => member.active);
  const title = isUnassigned
    ? `Assign ${issue.key}`
    : isPriorityProblem
      ? `Raise priority for ${issue.key}`
      : "Fix issue";

  return (
    <Dialog fullWidth maxWidth="sm" onClose={onClose} open={Boolean(issue)}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {issue && (
            <Box>
              <Typography sx={{ fontWeight: 700 }} variant="body2">
                {issue.summary}
              </Typography>
              <Typography color="text.secondary" variant="body2">
                Current priority: {issue.priority?.name ?? "Not set"}
              </Typography>
            </Box>
          )}

          {isUnassigned && (
            <Stack spacing={1}>
              {teamIsLoading && (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <CircularProgress size={18} />
                  <Typography color="text.secondary" variant="body2">
                    Loading project members
                  </Typography>
                </Stack>
              )}
              {teamError && (
                <Alert severity="error">Failed to load project members.</Alert>
              )}
              {assignError && (
                <Alert severity="error">Failed to assign the issue.</Alert>
              )}
              {!teamIsLoading &&
                activeTeamMembers.map((member) => (
                  <Button
                    disabled={isAssigning}
                    key={member.accountId}
                    onClick={() => void onAssign(member.accountId)}
                    startIcon={
                      <Avatar
                        alt={member.displayName}
                        src={member.avatarUrl}
                        sx={{ height: 24, width: 24 }}
                      />
                    }
                    sx={{ justifyContent: "flex-start" }}
                    variant="outlined"
                  >
                    Assign {member.displayName}
                  </Button>
                ))}
              {!teamIsLoading && activeTeamMembers.length === 0 && (
                <Alert severity="warning">
                  No active project members found.
                </Alert>
              )}
            </Stack>
          )}

          {isPriorityProblem && (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              {changePriorityError && (
                <Alert severity="error">Failed to change issue priority.</Alert>
              )}
              {(["Medium", "High"] satisfies IssuePriorityName[]).map((priorityName) => (
                <Button
                  disabled={isChangingPriority}
                  key={priorityName}
                  onClick={() => void onChangePriority(priorityName as "Medium" | "High")}
                  startIcon={<PriorityHighIcon />}
                  variant={priorityName === "High" ? "contained" : "outlined"}
                >
                  Set priority {priorityName}
                </Button>
              ))}
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}

function AutoAssignDialog({
  error,
  isOpen,
  isPending,
  onClose,
  onConfirm,
  unassignedCount,
}: {
  error: Error | null;
  isOpen: boolean;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  unassignedCount: number;
}) {
  return (
    <Dialog fullWidth maxWidth="xs" onClose={onClose} open={isOpen}>
      <DialogTitle>Auto-assign unassigned</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">
            Randomly assign {unassignedCount} unassigned{" "}
            {pluralize(unassignedCount, "issue", "issues")} to active project
            members.
          </Typography>
          {error && (
            <Alert severity="error">Failed to auto-assign issues.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={isPending}
          onClick={() => void onConfirm()}
          startIcon={<AssignmentIndIcon />}
          variant="contained"
        >
          Confirm assignment
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function getProblemView(problem: IssueProblem | null) {
  if (!problem) {
    return null;
  }

  if (problem.kind === "unassigned") {
    return {
      color: "error" as const,
      icon: <AssignmentIndIcon />,
      label: "Missing assignee",
    };
  }

  return {
    color: "warning" as const,
    icon: <PriorityHighIcon />,
    label: `Low priority, due in ${problem.daysUntilDue} ${pluralize(
      problem.daysUntilDue,
      "day",
      "days",
    )}`,
  };
}

function pluralize(count: number, singular: string, plural: string) {
  return count === 1 ? singular : plural;
}
