import { formatClarificationAnswer, type ClarificationAnswer } from "./clarifications.js";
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
    const clarifications = await this.client.listClarifications(companyId, {
      status: "todo,in_progress,blocked,in_review",
    });

    return clarifications.map((item) => ({
      issueId: item.issueId,
      issueTitle: item.issueTitle,
      requestCommentId: item.requestCommentId,
      requestAuthorAgentId: item.requestAuthorAgentId,
      blocking: item.blocking,
      summary: item.summary,
      prompt: [
        `Tipo: clarification_request`,
        `Blocking: ${item.blocking ? "sí" : "no"}`,
        `Resumen: ${item.summary || "(sin resumen)"}`,
        "",
        `Pregunta: ${item.question}`,
        item.options.length > 0 ? `\nOpciones:\n${item.options.map((option, index) => `${index + 1}. ${option}`).join("\n")}` : "",
        item.recommendation ? `\nRecomendación: ${item.recommendation}` : "",
      ]
        .filter(Boolean)
        .join("\n")
        .trim(),
    }));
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
