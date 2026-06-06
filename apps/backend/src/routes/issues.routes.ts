import { Router } from "express";
import type { IssueService } from "../services/issueService.js";
import type { ChangePriorityRequest } from "../types/api.js";
import { requireIssueKey, requireStringBody, badRequest } from "./validation.js";
import type { NextFunction, Request, RequestHandler, Response } from "express";

export type IssuesRouteDeps = {
  issueService: Pick<IssueService, "assignIssue" | "changePriority">;
};

export function createIssuesRouter(deps: IssuesRouteDeps): Router {
  const router = Router();

  router.post(
    "/:issueKey/assignee",
    asyncHandler(async (request, response) => {
      const body = request.body as { accountId?: unknown };

      const accountId = requireStringBody(body.accountId, "accountId");

      await deps.issueService.assignIssue(requireIssueKey(request), accountId);
      response.json({ ok: true });
    }),
  );

  router.post(
    "/:issueKey/priority",
    asyncHandler(async (request, response) => {
      const body = request.body as { priorityName?: unknown };

      if (body.priorityName !== "High" && body.priorityName !== "Medium") {
        throw badRequest("priorityName must be High or Medium");
      }

      await deps.issueService.changePriority(requireIssueKey(request), body.priorityName satisfies ChangePriorityRequest["priorityName"]);
      response.json({ ok: true });
    }),
  );

  return router;
}

function asyncHandler(handler: (request: Request, response: Response, next: NextFunction) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}
