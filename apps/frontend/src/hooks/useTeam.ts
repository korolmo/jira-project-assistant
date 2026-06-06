import { useQuery } from "@tanstack/react-query";
import { defaultRemoteClient, type RemoteClient } from "../api/remoteClient";

export function teamQueryKey(projectKey: string) {
  return ["projects", projectKey, "team"] as const;
}

export function useTeam(projectKey: string, client: RemoteClient = defaultRemoteClient) {
  return useQuery({
    queryKey: teamQueryKey(projectKey),
    queryFn: () => client.getTeam(projectKey),
    enabled: projectKey.length > 0,
  });
}
