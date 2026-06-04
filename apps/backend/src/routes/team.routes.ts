import { Router } from "express";
import type { TeamService } from "../services/teamService.js";
import { requireProjectKey } from "./validation.js";
import type { NextFunction, Request, RequestHandler, Response } from "express";

export type TeamRouteDeps = {
  teamService: Pick<TeamService, "getTeam">;
};

export function createTeamRouter(deps: TeamRouteDeps): Router {
  const router = Router();

  router.get(
    "/:projectKey/team",
    asyncHandler(async (request, response) => {
      response.json(await deps.teamService.getTeam(requireProjectKey(request)));
    }),
  );

  return router;
}

function asyncHandler(handler: (request: Request, response: Response, next: NextFunction) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}
