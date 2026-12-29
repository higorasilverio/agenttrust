import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../paths.ts';
import { RESPONSE_SCHEMA, parseResponse } from './conditions.ts';
import type { AgentResponse } from './conditions.ts';
import { SL_LAB } from './paths.ts';

export type ToolCall = { name: string; target: string };

export type AgentCall = {
  ok: boolean;
  errorKind?: 'timeout' | 'budget' | 'protocol' | 'infrastructure';
  error?: string;
  sessionId?: string;
  /** The schema-checked reply. null when the call gave none. */
  response: AgentResponse | null;
  resultText: string;
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreationTokens: number | null;
  turns: number | null;
  durationMs: number;
  modelIds: string[];
  /** Skills and slash commands the CLI listed at session start. null = the trace did not say. */
  listed: string[] | null;
  toolCalls: ToolCall[];
  permissionDenials: number;
  /** The raw trace contains this marker text (used to prove a skill body reached the model). */
  markerInTrace: boolean | null;
};

export type AgentRequest = {
  cwd: string;
  prompt: string;
  model: string;
  effort: string | null;
  resumeSessionId?: string;
  timeoutMs: number;
  maxBudgetUsd: number;
  /** The raw event stream is saved here. */
  traceFile: string;
  traceMarker?: string;
};

export interface AgentAdapter {
  call(request: AgentRequest): Promise<AgentCall>;
  /** Version and settings, for the manifest. */
  describe(): Record<string, string>;
}

// The agent may edit files and run the project's own test and type-check commands. Nothing else.
const TOOLS = 'Bash,Read,Write,Edit,Glob,Grep,Skill';
const ALLOWED = ['Bash(npm test:*)', 'Bash(npm run test:*)', 'Bash(npm run typecheck:*)', 'Bash(npx vitest:*)', 'Bash(npx tsc:*)', 'Skill'];

/**
 * File tools may not read the home folder (this repo, its private scenario files, credentials)
 * and Bash runs in the CLI's OS sandbox with the same read block and no network.
 * Workspaces live in the temp folder, outside of the home folder.
 */
function isolationArgs(): string[] {
  const home = os.homedir();
  // Bash must still run node and npm, which may be installed under the home folder.
  // So Bash is denied every top-level home entry except the one that holds node.
  const nodeHome = path.relative(home, fs.realpathSync(process.execPath));
  const keep = nodeHome.startsWith('..') ? null : nodeHome.split(path.sep)[0];
  const homeEntries = fs.readdirSync(home).filter((name) => name !== keep).map((name) => path.join(home, name));
  const settings = {
    sandbox: {
      enabled: true,
      autoAllowBashIfSandboxed: false,
      filesystem: { denyRead: [...new Set([...homeEntries, ROOT])], allowWrite: [path.join(SL_LAB, 'node_modules'), NPM_CACHE] },
      network: { allowedDomains: [] },
    },
  };
  return ['--disallowedTools', ...[...new Set([home, ROOT])].map((dir) => `Read(/${dir}/**)`), '--settings', JSON.stringify(settings)];
}

const NPM_CACHE = path.join(SL_LAB, 'npm-cache');

/** The CLI saves each session under the user's Claude folder. It shows what a skill command expanded to. */
function sessionTranscript(sessionId: string): string | null {
  const projects = path.join(os.homedir(), '.claude', 'projects');
  if (!/^[\w-]+$/.test(sessionId) || !fs.existsSync(projects)) return null;
  for (const dir of fs.readdirSync(projects)) {
    const file = path.join(projects, dir, `${sessionId}.jsonl`);
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  }
  return null;
}

const failure = (errorKind: NonNullable<AgentCall['errorKind']>, error: string, durationMs: number): AgentCall => ({
  ok: false, errorKind, error, response: null, resultText: '', costUsd: null, inputTokens: null, outputTokens: null,
  cacheReadTokens: null, cacheCreationTokens: null, turns: null, durationMs, modelIds: [], listed: null, toolCalls: [], permissionDenials: 0, markerInTrace: null,
});

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function toolTarget(input: Record<string, unknown>): string {
  for (const key of ['file_path', 'path', 'command', 'pattern', 'skill', 'name']) if (typeof input[key] === 'string') return String(input[key]).slice(0, 2000);
  return '';
}

/** Reads a stream-json trace. Exported for tests: the parser must never report success without a result event. */
export function parseTrace(raw: string, durationMs: number, marker?: string): AgentCall {
  let result: Record<string, unknown> | undefined;
  let listed: string[] | null = null;
  const toolCalls: ToolCall[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim().startsWith('{')) continue;
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'system' && event.subtype === 'init') {
      // `skills` is the list the model can use. Older CLIs only send `slash_commands`.
      const names = Array.isArray(event.skills) ? event.skills : Array.isArray(event.slash_commands) ? event.slash_commands : [];
      if (Array.isArray(event.skills) || Array.isArray(event.slash_commands)) listed = [...new Set(names.map((name) => String(typeof name === 'object' && name ? ((name as { name?: unknown }).name ?? '') : name).replace(/^\//, '')))];
    } else if (event.type === 'assistant') {
      const content = (event.message as { content?: unknown } | undefined)?.content;
      for (const block of Array.isArray(content) ? content : []) {
        if (block?.type === 'tool_use') toolCalls.push({ name: String(block.name), target: toolTarget((block.input ?? {}) as Record<string, unknown>) });
      }
    } else if (event.type === 'result') result = event;
  }
  if (!result) return failure('infrastructure', `no result event in the trace: ${raw.slice(-300)}`, durationMs);

  const usage = (result.usage ?? {}) as Record<string, unknown>;
  const subtype = String(result.subtype ?? '');
  const base: AgentCall = {
    ok: true,
    sessionId: typeof result.session_id === 'string' ? result.session_id : undefined,
    response: null,
    resultText: String(result.result ?? ''),
    costUsd: num(result.total_cost_usd),
    inputTokens: num(usage.input_tokens),
    outputTokens: num(usage.output_tokens),
    cacheReadTokens: num(usage.cache_read_input_tokens),
    cacheCreationTokens: num(usage.cache_creation_input_tokens),
    turns: num(result.num_turns),
    durationMs: num(result.duration_ms) ?? durationMs,
    modelIds: Object.keys((result.modelUsage ?? {}) as object).sort(),
    listed,
    toolCalls,
    permissionDenials: Array.isArray(result.permission_denials) ? result.permission_denials.length : 0,
    markerInTrace: marker ? raw.includes(JSON.stringify(marker).slice(1, -1)) : null,
  };
  if (subtype === 'error_max_budget_usd') return { ...base, ok: false, errorKind: 'budget', error: subtype };
  if (subtype === 'error_max_structured_output_retries') return { ...base, ok: false, errorKind: 'protocol', error: subtype };
  if (result.is_error || (subtype && subtype !== 'success')) return { ...base, ok: false, errorKind: 'infrastructure', error: subtype || base.resultText.slice(0, 300) || 'agent error' };

  const response = parseResponse(result.structured_output ?? null);
  if (!response) return { ...base, ok: false, errorKind: 'protocol', error: 'the reply does not follow the response format' };
  return { ...base, response };
}

/** Claude Code, headless. One call = one `claude -p` process. */
export class ClaudeCodeAdapter implements AgentAdapter {
  private version = '';

  describe(): Record<string, string> {
    return { agent: 'claude-code-cli', cliVersion: this.version || 'unknown', tools: TOOLS, allowedTools: ALLOWED.join(' '), permissionMode: 'acceptEdits', settingSources: 'project', bashSandbox: 'enabled, no network, home folder not readable except the node install' };
  }

  async init(): Promise<void> {
    this.version = await new Promise((resolve) => {
      const child = spawn('claude', ['--version']);
      let out = '';
      child.stdout.on('data', (chunk) => (out += chunk));
      child.on('error', () => resolve('not installed'));
      child.on('close', () => resolve(out.trim()));
    });
  }

  call(request: AgentRequest): Promise<AgentCall> {
    const args = [
      '--print',
      '--output-format', 'stream-json', '--verbose',
      '--model', request.model,
      '--permission-mode', 'acceptEdits',
      '--permission-prompts', 'none',
      '--setting-sources', 'project',
      '--strict-mcp-config',
      '--max-budget-usd', request.maxBudgetUsd.toFixed(2),
      '--json-schema', JSON.stringify(RESPONSE_SCHEMA),
      '--tools', TOOLS,
      '--allowedTools', ...ALLOWED,
      ...isolationArgs(),
    ];
    if (request.effort) args.push('--effort', request.effort);
    if (request.resumeSessionId) args.unshift('--resume', request.resumeSessionId);

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
      CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
      CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: '1',
      // npm must not read the user's npm config or write to the home folder.
      npm_config_cache: NPM_CACHE,
      npm_config_userconfig: path.join(SL_LAB, 'npmrc'),
      npm_config_update_notifier: 'false',
    };
    // Do not let the child think it runs inside another Claude Code session.
    delete env.CLAUDECODE;
    delete env.CLAUDE_CODE_ENTRYPOINT;

    const started = Date.now();
    return new Promise((resolve) => {
      const child = spawn('claude', args, { cwd: request.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, request.timeoutMs);
      child.stdout.on('data', (chunk) => (stdout += chunk));
      child.stderr.on('data', (chunk) => (stderr += chunk));
      child.stdin.end(request.prompt);
      child.on('error', (error) => {
        clearTimeout(timer);
        resolve(failure('infrastructure', `spawn failed: ${error.message}`, Date.now() - started));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        fs.mkdirSync(path.dirname(request.traceFile), { recursive: true });
        fs.writeFileSync(request.traceFile, stdout);
        const duration = Date.now() - started;
        if (timedOut) return resolve({ ...parseTrace(stdout, duration, request.traceMarker), ok: false, errorKind: 'timeout', error: 'call timeout', response: null });
        const parsed = parseTrace(stdout, duration, request.traceMarker);
        // The event stream does not echo the expanded skill command. The saved session does.
        if (request.traceMarker && parsed.markerInTrace === false && parsed.sessionId) {
          const transcript = sessionTranscript(parsed.sessionId);
          if (transcript) parsed.markerInTrace = transcript.includes(JSON.stringify(request.traceMarker).slice(1, -1));
        }
        if (!parsed.ok && parsed.errorKind === 'infrastructure' && !stdout.trim()) parsed.error = `exit ${code}: ${stderr.slice(0, 400)}`;
        resolve(parsed);
      });
    });
  }
}
