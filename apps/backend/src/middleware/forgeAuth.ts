import type { RequestHandler } from "express";
import * as jose from "jose";
import { runWithForgeRequestContext } from "../requestContext.js";

export type ForgeTokenValidator = (
  invocationToken: string,
  appId: string,
) => Promise<jose.JWTPayload>;

export type RemoteAuthOptions = {
  apiAuthToken?: string | undefined;
  forgeAppId?: string | undefined;
  validateForgeInvocationToken?: ForgeTokenValidator | undefined;
};

const forgeJwks = jose.createRemoteJWKSet(
  new URL("https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json"),
);

export const validateForgeInvocationToken: ForgeTokenValidator = async (
  invocationToken,
  appId,
) => {
  const { payload } = await jose.jwtVerify(invocationToken, forgeJwks, {
    audience: appId,
    issuer: "forge/invocation-token",
  });

  return payload;
};

export function remoteAuth({
  apiAuthToken,
  forgeAppId,
  validateForgeInvocationToken: validateToken = validateForgeInvocationToken,
}: RemoteAuthOptions): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.header("authorization");

    if (apiAuthToken && authorization === `Bearer ${apiAuthToken}`) {
      next();
      return;
    }

    const invocationToken = parseBearerToken(authorization);

    if (!forgeAppId) {
      next(unauthorized("Forge app id is not configured"));
      return;
    }

    if (!invocationToken) {
      next(unauthorized("Forge invocation token is required"));
      return;
    }

    try {
      const payload = await validateToken(invocationToken, forgeAppId);
      const userToken = request.header("x-forge-oauth-user");
      const apiBaseUrl = getApiBaseUrl(payload);

      if (!userToken) {
        next(unauthorized("Forge user OAuth token is required"));
        return;
      }

      if (!apiBaseUrl) {
        next(unauthorized("Forge Jira API base URL is required"));
        return;
      }

      runWithForgeRequestContext({ apiBaseUrl, userToken }, next);
    } catch {
      next(unauthorized("Forge invocation token is invalid"));
    }
  };
}

function getApiBaseUrl(payload: jose.JWTPayload): string | null {
  const app = payload.app;

  if (!app || typeof app !== "object" || !("apiBaseUrl" in app)) {
    return null;
  }

  return typeof app.apiBaseUrl === "string" && app.apiBaseUrl.length > 0
    ? app.apiBaseUrl
    : null;
}

export const forgeAuth = remoteAuth;

function parseBearerToken(authorization: string | undefined): string | null {
  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice("Bearer ".length).trim();

  return token.length > 0 ? token : null;
}

function unauthorized(message: string): Error & { status: number; expose: true } {
  const error = new Error(message) as Error & { status: number; expose: true };
  error.status = 401;
  error.expose = true;

  return error;
};
