import { PaperclipClient } from "../shared/paperclip-client.js";
import { PaperclipSupervisor } from "../shared/supervisor.js";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function buildClient(): PaperclipClient {
  const baseUrl = requireEnv("PAPERCLIP_BASE_URL");
  const authHeader = process.env.PAPERCLIP_AUTH_HEADER?.trim();
  const headers: Record<string, string> = {};
  if (authHeader) headers.authorization = authHeader;
  return new PaperclipClient({ baseUrl, headers });
}

function printUsage(): void {
  console.log(`Usage:
  openclaw-supervisor list-open <companyId>
  openclaw-supervisor answer <issueId> <respondingTo> <decision> [wakeAgentId]

Env:
  PAPERCLIP_BASE_URL
  PAPERCLIP_AUTH_HEADER (optional)`);
}

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv;
  if (!command) {
    printUsage();
    process.exit(1);
  }

  const supervisor = new PaperclipSupervisor({ client: buildClient() });

  if (command === "list-open") {
    const companyId = args[0];
    if (!companyId) {
      printUsage();
      process.exit(1);
    }
    const items = await supervisor.listOpenClarifications(companyId);
    console.log(JSON.stringify(items, null, 2));
    return;
  }

  if (command === "answer") {
    const [issueId, respondingTo, decision, wakeAgentId] = args;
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
