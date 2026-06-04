import express from "express";
import { loadConfig } from "./config.js";
import { errorHandler } from "./middleware/errorHandler.js";
import {
  remoteAuth,
  type ForgeTokenValidator,
} from "./middleware/forgeAuth.js";
import { createIssuesRouter } from "./routes/issues.routes.js";
import { createProjectsRouter } from "./routes/projects.routes.js";
import { createTeamRouter } from "./routes/team.routes.js";
import { getForgeRequestContext } from "./requestContext.js";
import { IssueService } from "./services/issueService.js";
import { JiraClient } from "./services/jiraClient.js";
import { ProjectService } from "./services/projectService.js";
import { TeamService } from "./services/teamService.js";

export type AppDependencies = {
  projectService: Pick<ProjectService, "getProjects" | "getProjectDashboard">;
  issueService: Pick<IssueService, "assignIssue" | "changePriority" | "autoAssign">;
  teamService: Pick<TeamService, "getTeam">;
  apiAuthToken: string | undefined;
  forgeAppId: string | undefined;
  validateForgeInvocationToken?: ForgeTokenValidator;
};

export function createApp(deps: AppDependencies = createDefaultDependencies()) {
  const app = express();

  app.use(express.json());
  app.use((request, response, next) => {
    const startedAt = Date.now();

    response.on("finish", () => {
      console.log(
        `${request.method} ${request.path} ${response.statusCode} ${Date.now() - startedAt}ms auth=${request.header("authorization") ? "present" : "missing"}`,
      );
    });

    next();
  });

  app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.post("/forge", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.use(
    "/api",
    remoteAuth({
      apiAuthToken: deps.apiAuthToken,
      forgeAppId: deps.forgeAppId,
      validateForgeInvocationToken: deps.validateForgeInvocationToken,
    }),
  );
  app.use("/api/projects", createProjectsRouter(deps));
  app.use("/api/projects", createTeamRouter(deps));
  app.use("/api/issues", createIssuesRouter(deps));
  app.use(errorHandler);

  return app;
}

function createDefaultDependencies(): AppDependencies {
  const config = loadConfig();
  const localJira = config.jira ? new JiraClient(config.jira) : undefined;
  const jira = createRequestScopedJiraClient(localJira);
  const projectService = new ProjectService({ jira });
  const teamService = new TeamService({ jira });
  const issueService = new IssueService({ jira, projectService, teamService });

  return {
    projectService,
    issueService,
    teamService,
    apiAuthToken: config.apiAuthToken,
    forgeAppId: config.forgeAppId,
  };
}

type JiraServiceClient = Pick<
  JiraClient,
  | "getProjects"
  | "searchIssues"
  | "getAssignableUsers"
  | "assignIssue"
  | "changeIssuePriority"
  | "getPriorities"
>;

function createRequestScopedJiraClient(localJira: JiraClient | undefined): JiraServiceClient {
  const getClient = () => {
    const context = getForgeRequestContext();
    if (context) {
      return new JiraClient({
        baseUrl: context.apiBaseUrl,
        accessToken: context.userToken,
      });
    }

    if (localJira) {
      return localJira;
    }

    throw new Error("Jira authentication is required for API routes");
  };

  return {
    getProjects: () => getClient().getProjects(),
    searchIssues: (projectKey) => getClient().searchIssues(projectKey),
    getAssignableUsers: (projectKey) => getClient().getAssignableUsers(projectKey),
    assignIssue: (issueKey, accountId) => getClient().assignIssue(issueKey, accountId),
    changeIssuePriority: (issueKey, priorityId) =>
      getClient().changeIssuePriority(issueKey, priorityId),
    getPriorities: () => getClient().getPriorities(),
  };
}
