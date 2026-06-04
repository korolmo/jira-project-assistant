export type JiraProject = {
  id: string;
  key: string;
  name: string;
};

export type JiraProjectSearchResponse = {
  values: JiraProject[];
  startAt?: number;
  maxResults?: number;
  total?: number;
};

export type JiraUser = {
  accountId: string;
  displayName: string;
  active: boolean;
  avatarUrls?: Record<string, string>;
  emailAddress?: string;
};

export type JiraPriority = {
  id: string;
  name: string;
  description?: string;
  iconUrl?: string;
  statusColor?: string;
};

export type JiraIssue = {
  id: string;
  key: string;
  fields: {
    summary: string;
    status: {
      id: string;
      name: string;
      statusCategory?: {
        key: string;
      };
    };
    assignee: JiraUser | null;
    priority: JiraPriority | null;
    duedate: string | null;
    updated: string;
  };
};

export type JiraSearchResponse = {
  issues: JiraIssue[];
  total: number;
  startAt?: number;
  maxResults?: number;
  nextPageToken?: string;
  isLast?: boolean;
};
