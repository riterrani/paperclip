import { describe, expect, it } from "vitest";
import {
  findOpenClarificationThreads,
  formatClarificationAnswer,
  formatClarificationRequest,
  parseClarificationAnswer,
  parseClarificationRequest,
  type IssueCommentRef,
} from "./clarifications.js";

describe("clarifications", () => {
  it("parses and formats clarification requests", () => {
    const body = formatClarificationRequest({
      kind: "clarification_request",
      type: "implementation_question",
      blocking: true,
      summary: "Need auth direction",
      question: "Should we use board auth or delegated auth?",
      whyItMatters: "It changes permission boundaries.",
      options: ["board", "delegated", "hybrid"],
      recommendation: "Use board auth for MVP.",
    });

    const parsed = parseClarificationRequest(body);
    expect(parsed).not.toBeNull();
    expect(parsed?.blocking).toBe(true);
    expect(parsed?.options).toEqual(["board", "delegated", "hybrid"]);
  });

  it("parses and formats clarification answers", () => {
    const body = formatClarificationAnswer({
      kind: "clarification_answer",
      respondingTo: "Need auth direction",
      decision: "Use board auth for MVP.",
      constraints: ["keep it simple", "preserve audit trail"],
      rationale: "Speed first.",
    });

    const parsed = parseClarificationAnswer(body);
    expect(parsed).not.toBeNull();
    expect(parsed?.decision).toContain("board auth");
    expect(parsed?.constraints).toEqual(["keep it simple", "preserve audit trail"]);
  });

  it("detects open clarification threads", () => {
    const request = formatClarificationRequest({
      kind: "clarification_request",
      type: "implementation_question",
      blocking: true,
      summary: "Need auth direction",
      question: "Should we use board auth or delegated auth?",
      options: ["board", "delegated"],
    });

    const answer = formatClarificationAnswer({
      kind: "clarification_answer",
      respondingTo: "Need auth direction",
      decision: "Use board auth.",
      constraints: [],
    });

    const comments: IssueCommentRef[] = [
      {
        id: "c1",
        companyId: "co1",
        issueId: "i1",
        authorAgentId: "a1",
        authorUserId: null,
        body: request,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "c2",
        companyId: "co1",
        issueId: "i1",
        authorAgentId: null,
        authorUserId: "u1",
        body: answer,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "c3",
        companyId: "co1",
        issueId: "i1",
        authorAgentId: "a2",
        authorUserId: null,
        body: request.replace("Need auth direction", "Need product direction"),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const open = findOpenClarificationThreads(comments);
    expect(open).toHaveLength(1);
    expect(open[0]?.request.summary).toBe("Need product direction");
  });
});
