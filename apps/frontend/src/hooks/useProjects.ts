import { useQuery } from "@tanstack/react-query";
import { defaultRemoteClient, type RemoteClient } from "../api/remoteClient";

export const projectsQueryKey = ["projects"] as const;

export function projectDashboardQueryKey(projectKey: string) {
  return ["projects", projectKey, "dashboard"] as const;
}

export function useProjects(client: RemoteClient = defaultRemoteClient) {
  return useQuery({
    queryKey: projectsQueryKey,
    queryFn: () => client.getProjects(),
  });
}

export function useProjectDashboard(
  projectKey: string,
  client: RemoteClient = defaultRemoteClient,
) {
  return useQuery({
    queryKey: projectDashboardQueryKey(projectKey),
    queryFn: () => client.getProjectDashboard(projectKey),
    enabled: projectKey.length > 0,
  });
}
