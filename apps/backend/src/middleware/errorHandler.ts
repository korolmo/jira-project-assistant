import type { ErrorRequestHandler } from "express";
import { JiraApiError } from "../services/jiraClient.js";

type HttpError = Error & {
  status?: number;
  statusCode?: number;
  expose?: boolean;
};

export const errorHandler: ErrorRequestHandler = (error: HttpError, _request, response, _next) => {
  void _next;

  if (error instanceof JiraApiError) {
    response.status(502).json({ message: "Jira request failed" });
    return;
  }

  const status = normalizeStatus(error.status ?? error.statusCode);
  const message = error.expose ? error.message : status < 500 ? "Request failed" : "Internal Server Error";

  response.status(status).json({ message });
};

function normalizeStatus(status: number | undefined): number {
  const candidate = status ?? 500;
  if (Number.isInteger(candidate) && candidate >= 400 && candidate <= 599) {
    return candidate;
  }

  return 500;
}
