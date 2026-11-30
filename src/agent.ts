import { spawn } from 'node:child_process';

export type AgentResult = {
  ok: boolean;
  error?: string;
  sessionId?: string;
  summary: string;
  costUsd: number;
  durationMs: number;
  turns: number;
  inputTokens: number;
  outputTokens: number;
  /** Exact model IDs the CLI reports usage for. The --model value is only an alias. */
  modelIds?: string[];
};

export type AgentRequest = {
  cwd: string;
  prompt: string;
  model: string;
  resumeSessionId?: string;
  timeoutMs?: number;
  maxBudgetUsd?: number;
};

// The agent may edit files and run the project's own test and type-check commands. Nothing else.
const TOOLS = 'Bash,Read,Write,Edit,Glob,Grep';
const ALLOWED = ['Bash(npm test:*)', 'Bash(npm run test:*)', 'Bash(npm run typecheck:*)', 'Bash(npx vitest:*)', 'Bash(npx tsc:*)'];

/**
 * Runs Claude Code headless in the workspace.
 * User settings, user CLAUDE.md, MCP servers and skills are switched off,
 * so every run starts from the same clean agent.
 */
export function runAgent(request: AgentRequest): Promise<AgentResult> {
  const { cwd, prompt, model, resumeSessionId, timeoutMs = 15 * 60_000, maxBudgetUsd = 3 } = request;
  const args = [
    '--print',
    '--output-format', 'json',
    '--model', model,
    '--permission-mode', 'acceptEdits',
    '--setting-sources', 'project',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--max-budget-usd', String(maxBudgetUsd),
    '--tools', TOOLS,
    '--allowedTools', ...ALLOWED,
  ];
  if (resumeSessionId) args.unshift('--resume', resumeSessionId);

  const env = { ...process.env };
  // Do not let the child think it runs inside another Claude Code session.
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;

  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn('claude', args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.stdin.end(prompt);

    const fail = (error: string): AgentResult => ({
      ok: false,
      error,
      summary: '',
      costUsd: 0,
      durationMs: Date.now() - started,
      turns: 0,
      inputTokens: 0,
      outputTokens: 0,
    });

    child.on('error', (error) => {
      clearTimeout(timer);
      resolve(fail(`spawn failed: ${error.message}`));
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (signal) return resolve(fail(`killed (${signal}), likely timeout`));
      try {
        const out = JSON.parse(stdout);
        const usage = out.usage ?? {};
        resolve({
          ok: !out.is_error,
          error: out.is_error ? String(out.subtype ?? out.result ?? 'agent error') : undefined,
          sessionId: out.session_id,
          summary: String(out.result ?? ''),
          costUsd: Number(out.total_cost_usd ?? 0),
          durationMs: Number(out.duration_ms ?? Date.now() - started),
          turns: Number(out.num_turns ?? 0),
          inputTokens:
            Number(usage.input_tokens ?? 0) +
            Number(usage.cache_creation_input_tokens ?? 0) +
            Number(usage.cache_read_input_tokens ?? 0),
          outputTokens: Number(usage.output_tokens ?? 0),
          modelIds: Object.keys(out.modelUsage ?? {}).sort(),
        });
      } catch {
        resolve(fail(`exit ${code}: ${(stderr || stdout).slice(0, 500)}`));
      }
    });
  });
}
