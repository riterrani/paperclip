import type { IssueCommentRef } from "./clarifications.js";

export interface PaperclipClientOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

export interface PaperclipIssueRef {
  id: string;
  title: string;
  status: string;
  assigneeAgentId: string | null;
}

export interface PaperclipAgentRef {
  id: string;
  companyId: string;
  name: string;
  status?: string;
}

export interface PaperclipListIssuesFilters {
  status?: string;
  assigneeAgentId?: string;
  projectId?: string;
}

export interface PaperclipWakeAgentPayload {
  reason?: string;
  issueId?: string;
  commentId?: string;
}

export interface PaperclipClarificationRef {
  issueId: string;
  issueTitle: string;
  requestCommentId: string;
  requestAuthorAgentId: string | null;
  blocking: boolean;
  summary: string;
  question: string;
  options: string[];
  recommendation?: string;
  createdAt: Date | string;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, string | undefined>): string {
  const url = new URL(`${trimTrailingSlash(baseUrl)}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value && value.trim().length > 0) url.searchParams.set(key, value);
  }
  return url.toString();
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Paperclip API ${response.status} ${response.statusText}: ${body}`);
  }
  return response.json() as Promise<T>;
}

export class PaperclipClient {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly fetchImpl: typeof fetch;

  constructor(options: PaperclipClientOptions) {
    this.baseUrl = trimTrailingSlash(options.baseUrl);
    this.headers = {
      "content-type": "application/json",
      ...(options.headers ?? {}),
    };
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async listIssues(companyId: string, filters: PaperclipListIssuesFilters = {}): Promise<PaperclipIssueRef[]> {
    const query: Record<string, string | undefined> = {
      status: filters.status,
      assigneeAgentId: filters.assigneeAgentId,
      projectId: filters.projectId,
    };
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/companies/${companyId}/issues`, query), {
      headers: this.headers,
    });
    return parseJson<PaperclipIssueRef[]>(response);
  }

  async getIssue(issueId: string): Promise<PaperclipIssueRef> {
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/issues/${issueId}`), {
      headers: this.headers,
    });
    return parseJson<PaperclipIssueRef>(response);
  }

  async listComments(issueId: string): Promise<IssueCommentRef[]> {
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/issues/${issueId}/comments`), {
      headers: this.headers,
    });
    return parseJson<IssueCommentRef[]>(response);
  }

  async addComment(issueId: string, body: string): Promise<IssueCommentRef> {
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/issues/${issueId}/comments`), {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({ body }),
    });
    return parseJson<IssueCommentRef>(response);
  }

  async wakeAgent(agentId: string, payload: PaperclipWakeAgentPayload = {}): Promise<unknown> {
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/agents/${agentId}/wakeup`), {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(payload),
    });
    return parseJson<unknown>(response);
  }

  async listAgents(companyId: string): Promise<PaperclipAgentRef[]> {
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/companies/${companyId}/agents`), {
      headers: this.headers,
    });
    return parseJson<PaperclipAgentRef[]>(response);
  }

  async listClarifications(
    companyId: string,
    filters: PaperclipListIssuesFilters = {},
  ): Promise<PaperclipClarificationRef[]> {
    const query: Record<string, string | undefined> = {
      status: filters.status,
      assigneeAgentId: filters.assigneeAgentId,
      projectId: filters.projectId,
    };
    const response = await this.fetchImpl(buildUrl(this.baseUrl, `/api/companies/${companyId}/clarifications`, query), {
      headers: this.headers,
    });
    return parseJson<PaperclipClarificationRef[]>(response);
  }
}
