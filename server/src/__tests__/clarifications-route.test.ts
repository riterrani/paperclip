import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { issueRoutes } from "../routes/issues.js";
import { errorHandler } from "../middleware/index.js";

const mockIssueService = vi.hoisted(() => ({
  list: vi.fn(),
  listComments: vi.fn(),
}));

vi.mock("../services/index.js", () => ({
  accessService: () => ({ canUser: vi.fn(), hasPermission: vi.fn() }),
  agentService: () => ({ getById: vi.fn() }),
  documentService: () => ({}),
  executionWorkspaceService: () => ({}),
  goalService: () => ({}),
  heartbeatService: () => ({ wakeup: vi.fn(), reportRunActivity: vi.fn() }),
  issueApprovalService: () => ({}),
  issueService: () => mockIssueService,
  logActivity: vi.fn(async () => undefined),
  projectService: () => ({}),
  routineService: () => ({ syncRunStatusForIssue: vi.fn(async () => undefined) }),
  workProductService: () => ({}),
}));

function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).actor = {
      type: "board",
      userId: "local-board",
      companyIds: ["company-1"],
      source: "local_implicit",
      isInstanceAdmin: false,
    };
    next();
  });
  app.use("/api", issueRoutes({} as any, {} as any));
  app.use(errorHandler);
  return app;
}

describe("clarifications route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists only open clarification requests", async () => {
    mockIssueService.list.mockResolvedValue([
      {
        id: "issue-1",
        title: "Auth direction",
        companyId: "company-1",
      },
      {
        id: "issue-2",
        title: "Answered clarification",
        companyId: "company-1",
      },
    ]);

    mockIssueService.listComments.mockImplementation(async (issueId: string) => {
      if (issueId === "issue-1") {
        return [
          {
            id: "comment-open",
            companyId: "company-1",
            issueId,
            authorAgentId: "agent-1",
            authorUserId: null,
            createdAt: new Date("2026-03-23T09:00:00Z"),
            updatedAt: new Date("2026-03-23T09:00:00Z"),
            body: `## Clarification Needed

**Type:** implementation_question
**Blocking:** yes
**Summary:** Need auth direction

### Question
Should we use board auth or delegated auth?

### Why this matters
It affects permission boundaries.

### Options
1. board auth
2. delegated auth

### Recommendation
Use board auth for MVP.`,
          },
        ];
      }

      return [
        {
          id: "comment-answered-1",
          companyId: "company-1",
          issueId,
          authorAgentId: "agent-2",
          authorUserId: null,
          createdAt: new Date("2026-03-23T09:01:00Z"),
          updatedAt: new Date("2026-03-23T09:01:00Z"),
          body: `## Clarification Needed

**Type:** product_decision
**Blocking:** no
**Summary:** Need feed direction

### Question
Should the feed be global or follow-based?

### Options
1. global
2. follow-based`,
        },
        {
          id: "comment-answered-2",
          companyId: "company-1",
          issueId,
          authorAgentId: null,
          authorUserId: "local-board",
          createdAt: new Date("2026-03-23T09:02:00Z"),
          updatedAt: new Date("2026-03-23T09:02:00Z"),
          body: `## Clarification Answer

**Responding to:** Need feed direction

### Decision
Use follow-based for MVP.`,
        },
      ];
    });

    const res = await request(createApp()).get("/api/companies/company-1/clarifications");

    expect(res.status).toBe(200);
    expect(mockIssueService.list).toHaveBeenCalledWith("company-1", {
      status: undefined,
      assigneeAgentId: undefined,
      projectId: undefined,
    });
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      issueId: "issue-1",
      issueTitle: "Auth direction",
      requestCommentId: "comment-open",
      requestAuthorAgentId: "agent-1",
      blocking: true,
      summary: "Need auth direction",
      question: "Should we use board auth or delegated auth?",
      options: ["board auth", "delegated auth"],
      recommendation: "Use board auth for MVP.",
    });
  });

  it("forwards filters to issue list", async () => {
    mockIssueService.list.mockResolvedValue([]);

    const res = await request(createApp()).get(
      "/api/companies/company-1/clarifications?status=todo,in_progress&assigneeAgentId=agent-9&projectId=project-7",
    );

    expect(res.status).toBe(200);
    expect(mockIssueService.list).toHaveBeenCalledWith("company-1", {
      status: "todo,in_progress",
      assigneeAgentId: "agent-9",
      projectId: "project-7",
    });
  });
});
