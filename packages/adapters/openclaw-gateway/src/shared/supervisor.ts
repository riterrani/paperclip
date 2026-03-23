import {
  findOpenClarificationThreads,
  formatClarificationAnswer,
  summarizeClarificationRequest,
  type ClarificationAnswer,
} from "./clarifications.js";
import { PaperclipClient } from "./paperclip-client.js";

export interface OpenClarificationSummary {
  issueId: string;
  issueTitle: string;
  requestCommentId: string;
  requestAuthorAgentId: string | null;
  blocking: boolean;
  summary: string;
  prompt: string;
}

export interface SupervisorOptions {
  client: PaperclipClient;
}

export class PaperclipSupervisor {
  private readonly client: PaperclipClient;

  constructor(options: SupervisorOptions) {
    this.client = options.client;
  }

  async listOpenClarifications(companyId: string): Promise<OpenClarificationSummary[]> {
    const issues = await this.client.listIssues(companyId, {
      status: "todo,in_progress,blocked,in_review",
    });

    const summaries: OpenClarificationSummary[] = [];

    for (const issue of issues) {
      const comments = await this.client.listComments(issue.id);
      const openThreads = findOpenClarificationThreads(comments);

      for (const thread of openThreads) {
        summaries.push({
          issueId: issue.id,
          issueTitle: issue.title,
          requestCommentId: thread.requestComment.id,
          requestAuthorAgentId: thread.requestComment.authorAgentId,
          blocking: thread.request.blocking,
          summary: thread.request.summary,
          prompt: summarizeClarificationRequest({
            commentId: thread.requestComment.id,
            issueId: thread.requestComment.issueId,
            authorAgentId: thread.requestComment.authorAgentId,
            authorUserId: thread.requestComment.authorUserId,
            createdAt: String(thread.requestComment.createdAt),
            request: thread.request,
          }),
        });
      }
    }

    return summaries;
  }

  async answerClarification(input: {
    issueId: string;
    respondingTo: string;
    decision: string;
    constraints?: string[];
    rationale?: string;
    wakeAgentId?: string | null;
  }): Promise<void> {
    const answer: ClarificationAnswer = {
      kind: "clarification_answer",
      respondingTo: input.respondingTo,
      decision: input.decision,
      constraints: input.constraints ?? [],
      rationale: input.rationale,
    };

    await this.client.addComment(input.issueId, formatClarificationAnswer(answer));

    if (input.wakeAgentId) {
      await this.client.wakeAgent(input.wakeAgentId, {
        reason: "clarification_answered",
        issueId: input.issueId,
      });
    }
  }
}
