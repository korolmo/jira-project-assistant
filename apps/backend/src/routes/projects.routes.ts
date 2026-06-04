import { Router } from "express";
import type { IssueService } from "../services/issueService.js";
import type { ProjectService } from "../services/projectService.js";
import { requireProjectKey } from "./validation.js";
import type { NextFunction, Request, RequestHandler, Response } from "express";

export type ProjectsRouteDeps = {
  projectService: Pick<ProjectService, "getProjects" | "getProjectDashboard">;
  issueService: Pick<IssueService, "autoAssign">;
};

export function createProjectsRouter(deps: ProjectsRouteDeps): Router {
  const router = Router();

  router.get(
    "/",
    asyncHandler(async (_request, response) => {
      response.json(await deps.projectService.getProjects());
    }),
  );

  router.get(
    "/:projectKey/dashboard",
    asyncHandler(async (request, response) => {
      response.json(await deps.projectService.getProjectDashboard(requireProjectKey(request)));
    }),
  );

  router.post(
    "/:projectKey/auto-assign",
    asyncHandler(async (request, response) => {
      response.json(await deps.issueService.autoAssign(requireProjectKey(request)));
    }),
  );

  return router;
}

function asyncHandler(handler: (request: Request, response: Response, next: NextFunction) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}
