import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PaperclipClient } from "../shared/paperclip-client.js";
import { PaperclipSupervisor } from "../shared/supervisor.js";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function readClaimedApiKeyFromDisk(): string | null {
  const filePath = path.join(os.homedir(), ".openclaw", "workspace", "paperclip-claimed-api-key.json");
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as { token?: unknown; env?: { PAPERCLIP_API_KEY?: unknown } };
    if (typeof raw.token === "string" && raw.token.trim()) return raw.token.trim();
    if (typeof raw.env?.PAPERCLIP_API_KEY === "string" && raw.env.PAPERCLIP_API_KEY.trim()) {
      return raw.env.PAPERCLIP_API_KEY.trim();
    }
    return null;
  } catch {
    return null;
  }
}

function buildClient(): PaperclipClient {
  const baseUrl = requireEnv("PAPERCLIP_BASE_URL");
  const authHeader = process.env.PAPERCLIP_AUTH_HEADER?.trim();
  const cookie = process.env.PAPERCLIP_COOKIE?.trim();
  const claimedApiKey = readClaimedApiKeyFromDisk();
  const headers: Record<string, string> = {};

  if (authHeader) headers.authorization = authHeader;
  else if (claimedApiKey) headers.authorization = `Bearer ${claimedApiKey}`;

  if (cookie) headers.cookie = cookie;

  return new PaperclipClient({ baseUrl, headers });
}

function printUsage(): void {
  console.log(`Usage:
  openclaw-supervisor list-open <companyId> [--format=json|text]
  openclaw-supervisor answer <issueId> <respondingTo> <decision> [wakeAgentId]

Env:
  PAPERCLIP_BASE_URL
  PAPERCLIP_AUTH_HEADER (optional)
  PAPERCLIP_COOKIE (optional)

Fallback auth:
  ~/.openclaw/workspace/paperclip-claimed-api-key.json`);
}

function parseFlag(name: string, args: string[]): string | null {
  const prefix = `--${name}=`;
  const direct = args.find((arg) => arg.startsWith(prefix));
  return direct ? direct.slice(prefix.length) : null;
}

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv;
  if (!command) {
    printUsage();
    process.exit(1);
  }

  const supervisor = new PaperclipSupervisor({ client: buildClient() });

  if (command === "list-open") {
    const companyId = args.find((arg) => !arg.startsWith("--"));
    const format = parseFlag("format", args) ?? "json";
    if (!companyId) {
      printUsage();
      process.exit(1);
    }
    const items = await supervisor.listOpenClarifications(companyId);
    if (format === "text") {
      if (items.length === 0) {
        console.log("No open clarification requests.");
        return;
      }
      for (const item of items) {
        console.log(`- [${item.blocking ? "blocking" : "non-blocking"}] ${item.issueTitle}`);
        console.log(`  issueId: ${item.issueId}`);
        console.log(`  requestCommentId: ${item.requestCommentId}`);
        console.log(`  ${item.prompt.split("\n").join("\n  ")}`);
        console.log("");
      }
      return;
    }
    console.log(JSON.stringify(items, null, 2));
    return;
  }

  if (command === "answer") {
    const [issueId, respondingTo, decision, wakeAgentId] = args.filter((arg) => !arg.startsWith("--"));
    if (!issueId || !respondingTo || !decision) {
      printUsage();
      process.exit(1);
    }
    await supervisor.answerClarification({
      issueId,
      respondingTo,
      decision,
      wakeAgentId: wakeAgentId ?? null,
    });
    console.log(JSON.stringify({ ok: true }, null, 2));
    return;
  }

  printUsage();
  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
