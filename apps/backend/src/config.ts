export type JiraConfig = {
  baseUrl: string;
  email: string;
  apiToken: string;
};

export type AppConfig = {
  port: number;
  apiAuthToken?: string;
  forgeAppId?: string;
  jira?: JiraConfig;
};

type ConfigEnv = NodeJS.ProcessEnv;

export function loadConfig(env: ConfigEnv = process.env): AppConfig {
  const jiraValues = [env.JIRA_BASE_URL, env.JIRA_EMAIL, env.JIRA_API_TOKEN];
  const hasAnyJiraConfig = jiraValues.some((value) => Boolean(value));
  const hasAllJiraConfig = jiraValues.every((value) => Boolean(value));
  const config: AppConfig = {
    port: parsePort(env.PORT ?? "3000"),
  };

  if (env.ENABLE_LOCAL_API_AUTH === "true" && env.BACKEND_API_TOKEN) {
    config.apiAuthToken = env.BACKEND_API_TOKEN;
  }

  if (env.FORGE_APP_ID) {
    config.forgeAppId = env.FORGE_APP_ID;
  }

  if (hasAnyJiraConfig && !hasAllJiraConfig) {
    throw new Error("JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN must be provided together");
  }

  if (hasAllJiraConfig) {
    config.jira = {
      baseUrl: env.JIRA_BASE_URL as string,
      email: env.JIRA_EMAIL as string,
      apiToken: env.JIRA_API_TOKEN as string,
    };
  }

  return config;
}

export function parsePort(value: string): number {
  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  return port;
}
