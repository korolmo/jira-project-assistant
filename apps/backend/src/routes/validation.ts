import type { Request } from "express";

const issueKeyPattern = /^[A-Z][A-Z0-9_]*-\d+$/;
const projectKeyPattern = /^[A-Z][A-Z0-9_]*$/;

export function badRequest(message: string): Error & { status: number } {
  const error = new Error(message) as Error & { status: number; expose: true };
  error.status = 400;
  error.expose = true;

  return error;
}

export function requireStringBody(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw badRequest(`${name} is required`);
  }

  return value.trim();
}

export function requireIssueKey(request: Request): string {
  const issueKey = requireParam(request, "issueKey");
  if (!issueKeyPattern.test(issueKey)) {
    throw badRequest("issueKey must be a Jira issue key");
  }

  return issueKey;
}

export function requireProjectKey(request: Request): string {
  const projectKey = requireParam(request, "projectKey");
  if (!projectKeyPattern.test(projectKey)) {
    throw badRequest("projectKey must be a Jira project key");
  }

  return projectKey;
}

function requireParam(request: Request, name: string): string {
  const value = request.params[name];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw badRequest(`${name} is required`);
  }

  return value.trim();
}
