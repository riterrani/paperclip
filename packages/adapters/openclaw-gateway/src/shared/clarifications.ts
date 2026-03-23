export interface IssueCommentRef {
  id: string;
  companyId: string;
  issueId: string;
  authorAgentId: string | null;
  authorUserId: string | null;
  body: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export type ClarificationType =
  | "implementation_question"
  | "product_decision"
  | "policy_question"
  | "resource_question"
  | "other";

export interface ClarificationRequest {
  kind: "clarification_request";
  type: ClarificationType;
  blocking: boolean;
  summary: string;
  question: string;
  whyItMatters?: string;
  options: string[];
  recommendation?: string;
}

export interface ClarificationAnswer {
  kind: "clarification_answer";
  respondingTo: string;
  decision: string;
  constraints: string[];
  rationale?: string;
}

export interface ParsedClarificationRequest {
  commentId?: string;
  issueId?: string;
  authorAgentId?: string | null;
  authorUserId?: string | null;
  createdAt?: string;
  request: ClarificationRequest;
}

export interface ParsedClarificationAnswer {
  commentId?: string;
  issueId?: string;
  authorAgentId?: string | null;
  authorUserId?: string | null;
  createdAt?: string;
  answer: ClarificationAnswer;
}

export interface OpenClarificationThread {
  requestComment: IssueCommentRef;
  request: ClarificationRequest;
  answerComment: IssueCommentRef | null;
  answer: ClarificationAnswer | null;
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

function parseBooleanLabel(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "yes" || normalized === "true" || normalized === "1" || normalized === "blocking";
}

function parseTypeLabel(value: string | undefined): ClarificationType {
  const normalized = (value ?? "").trim().toLowerCase();
  switch (normalized) {
    case "implementation_question":
    case "product_decision":
    case "policy_question":
    case "resource_question":
      return normalized;
    default:
      return "other";
  }
}

function readLabeledValue(body: string, label: string): string | undefined {
  const re = new RegExp(`^\\*\\*${label}:\\*\\*\\s*(.+)$`, "im");
  const match = body.match(re);
  return match?.[1]?.trim();
}

function readSection(body: string, section: string): string {
  const normalized = normalizeNewlines(body);
  const lines = normalized.split("\n");
  const target = `### ${section}`.trim().toLowerCase();
  const startIndex = lines.findIndex((line) => line.trim().toLowerCase() === target);
  if (startIndex < 0) return "";

  const collected: string[] = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (/^#{2,3}\s+/.test(line.trim())) break;
    collected.push(line);
  }

  return collected.join("\n").trim();
}

function parseOptions(sectionBody: string): string[] {
  return sectionBody
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
    .filter(Boolean);
}

export function parseClarificationRequest(body: string): ClarificationRequest | null {
  const normalized = normalizeNewlines(body).trim();
  if (!/^##\s+Clarification Needed\b/im.test(normalized)) return null;

  const summary = readLabeledValue(normalized, "Summary") ?? "";
  const question = readSection(normalized, "Question");
  if (!question) return null;

  return {
    kind: "clarification_request",
    type: parseTypeLabel(readLabeledValue(normalized, "Type")),
    blocking: parseBooleanLabel(readLabeledValue(normalized, "Blocking")),
    summary,
    question,
    whyItMatters: readSection(normalized, "Why this matters") || undefined,
    options: parseOptions(readSection(normalized, "Options")),
    recommendation: readSection(normalized, "Recommendation") || undefined,
  };
}

export function parseClarificationAnswer(body: string): ClarificationAnswer | null {
  const normalized = normalizeNewlines(body).trim();
  if (!/^##\s+Clarification Answer\b/im.test(normalized)) return null;

  const respondingTo = readLabeledValue(normalized, "Responding to") ?? "";
  const decision = readSection(normalized, "Decision");
  if (!decision) return null;

  return {
    kind: "clarification_answer",
    respondingTo,
    decision,
    constraints: parseOptions(readSection(normalized, "Constraints")),
    rationale: readSection(normalized, "Rationale") || undefined,
  };
}

export function formatClarificationRequest(input: ClarificationRequest): string {
  const optionsBlock = input.options.length > 0
    ? `\n### Options\n${input.options.map((option, index) => `${index + 1}. ${option}`).join("\n")}\n`
    : "";

  return [
    "## Clarification Needed",
    "",
    `**Type:** ${input.type}`,
    `**Blocking:** ${input.blocking ? "yes" : "no"}`,
    `**Summary:** ${input.summary}`,
    "",
    "### Question",
    input.question,
    input.whyItMatters ? `\n### Why this matters\n${input.whyItMatters}\n` : "",
    optionsBlock,
    input.recommendation ? `### Recommendation\n${input.recommendation}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatClarificationAnswer(input: ClarificationAnswer): string {
  const constraintsBlock = input.constraints.length > 0
    ? `\n### Constraints\n${input.constraints.map((entry) => `- ${entry}`).join("\n")}\n`
    : "";

  return [
    "## Clarification Answer",
    "",
    `**Responding to:** ${input.respondingTo}`,
    "",
    "### Decision",
    input.decision,
    constraintsBlock,
    input.rationale ? `### Rationale\n${input.rationale}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function findOpenClarificationThreads(comments: IssueCommentRef[]): OpenClarificationThread[] {
  const threads: OpenClarificationThread[] = [];
  let lastOpenIndex = -1;

  for (const comment of comments) {
    const request = parseClarificationRequest(comment.body);
    if (request) {
      threads.push({
        requestComment: comment,
        request,
        answerComment: null,
        answer: null,
      });
      lastOpenIndex = threads.length - 1;
      continue;
    }

    const answer = parseClarificationAnswer(comment.body);
    if (!answer) continue;
    if (lastOpenIndex < 0) continue;

    const current = threads[lastOpenIndex];
    if (!current || current.answerComment) continue;

    current.answerComment = comment;
    current.answer = answer;

    for (let i = threads.length - 1; i >= 0; i--) {
      if (!threads[i]?.answerComment) {
        lastOpenIndex = i;
        return threads.filter((thread) => !thread.answerComment);
      }
    }
    lastOpenIndex = -1;
  }

  return threads.filter((thread) => !thread.answerComment);
}

export function summarizeClarificationRequest(input: ParsedClarificationRequest): string {
  const { request } = input;
  const optionsBlock = request.options.length > 0
    ? request.options.map((option, index) => `${index + 1}. ${option}`).join("\n")
    : "(sin opciones explícitas)";

  return [
    `Tipo: ${request.type}`,
    `Blocking: ${request.blocking ? "sí" : "no"}`,
    `Resumen: ${request.summary || "(sin resumen)"}`,
    "",
    `Pregunta: ${request.question}`,
    request.whyItMatters ? `\nPor qué importa: ${request.whyItMatters}` : "",
    `\nOpciones:\n${optionsBlock}`,
    request.recommendation ? `\nRecomendación: ${request.recommendation}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .trim();
}
