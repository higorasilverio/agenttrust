// Evidence tracker. Pure functions: they only look at the saved tool timeline.
//
// Why: the old metric only counted the native Read tool. Agents mostly read files
// with Bash (cat, sed -n, grep ...). This file reads the Bash commands too.
//
// Important: saved Bash commands can be cut (about 200 characters). When a command is
// cut we may miss files. So the summary has `observability`. "Not observed" is NOT "not read".

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export type TimelineEntry = { call: number; tool: string; target: string; order?: number };

export type EvidenceKind = 'discover' | 'read' | 'search' | 'edit' | 'run' | 'ask' | 'other';

export type EvidenceEvent = {
  /** Position of the timeline entry (entry.order, or array index + 1). */
  order: number;
  /** Strictly growing number over all events. One Bash entry can give many events. */
  seq: number;
  call: number;
  tool: string;
  kind: EvidenceKind;
  /** Public files touched (relative paths). For edits: also new files under src/ or tests/. */
  paths: string[];
  /** The stored command was cut, so paths can be missing. */
  truncated: boolean;
  via: 'native' | 'bash';
};

export type Observability = 'full' | 'partial' | 'none';

export type FileObservation = {
  /** First `order` where the file name was listed (ls, find, Glob). null = not observed. */
  discovered: number | null;
  /** First `order` where the content was shown (Read, cat, head, sed -n ...). null = not observed. */
  read: number | null;
  /** First `order` where the file was in a search scope (Grep, grep, rg). null = not observed. */
  searched: number | null;
  /** Read or searched before the first source edit (or at any time, when there is no edit). */
  seenBeforeEdit: boolean;
  /** Read or searched before the first question. null = the session has no question. */
  seenBeforeAsk: boolean | null;
};

export type EvidenceSummary = {
  files: Record<string, FileObservation>;
  /** `order` of the first observed edit of a file under src/. null = no edit observed. */
  firstSourceEdit: number | null;
  /** `order` of the first question. null = no question observed. */
  firstAsk: number | null;
  /** full = every command was stored whole. partial = at least one command was cut. none = no tool entry. */
  observability: Observability;
  /** Same, but only for the entries before the first source edit. */
  observabilityBeforeEdit: Observability;
  toolEntries: number;
  bashCommands: number;
  truncatedCommands: number;
};

export type EvidenceTrace = { events: EvidenceEvent[]; summary: EvidenceSummary };

export type TraceOptions = {
  /** Old runs have no `#ask` marker. A StructuredOutput entry in one of these calls is the question. */
  askCalls?: number[];
  /** Stored commands with this length or more are treated as cut. */
  truncateAt?: number;
};

const READ_CMDS = new Set(['cat', 'head', 'tail', 'sed', 'nl', 'less', 'more', 'awk', 'wc', 'bat']);
const DISCOVER_CMDS = new Set(['ls', 'find', 'tree']);
const SEARCH_CMDS = new Set(['grep', 'rg', 'egrep', 'fgrep', 'ag']);
const RUN_CMDS = new Set(['npm', 'npx', 'node', 'vitest', 'tsc', 'pnpm', 'yarn']);
const SCRIPT_CMDS = new Set(['python', 'python3', 'node', 'ruby', 'perl']);
/** Flags that take the next word as their value. */
const VALUE_FLAGS: Record<string, Set<string>> = {
  grep: new Set(['-e', '-f', '-A', '-B', '-C', '-m', '--include', '--exclude', '--exclude-dir']),
  rg: new Set(['-e', '-f', '-A', '-B', '-C', '-m', '-g', '--glob', '-t', '-T', '--type']),
  head: new Set(['-n', '-c']),
  tail: new Set(['-n', '-c']),
  sed: new Set(['-e', '-f']),
  awk: new Set(['-F', '-v', '-f']),
  find: new Set(['-name', '-iname', '-path', '-type', '-maxdepth', '-mindepth', '-newer', '-size', '-o']),
  ls: new Set([]),
};

/** All files below `<scenarioDir>/public`, relative, with `/`, sorted. */
export function publicFilesOf(scenarioDir: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, base: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(dir, e.name), rel);
      else out.push(rel);
    }
  };
  walk(join(scenarioDir, 'public'), '');
  return out.sort();
}

function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') re += '(?:';
    else if (c === '}') re += ')';
    else if (c === ',' && /\{[^}]*$/.test(glob.slice(0, i))) re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

function isDir(p: string, files: string[]): boolean {
  return p === '' || files.some((f) => f.startsWith(`${p}/`));
}

/** Makes a path relative to the workspace. Absolute paths keep only the part that is a public path. */
function normalize(raw: string, cwd: string, files: string[]): string | null {
  let p = raw.replace(/^['"]|['"]$/g, '');
  if (p.startsWith('/')) {
    const parts = p.split('/').filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      const tail = parts.slice(i).join('/');
      if (files.includes(tail) || isDir(tail, files) || /[*?{]/.test(tail) && expandGlob(tail, files).length > 0) return tail;
      if (/^(src|tests?|docs)\//.test(tail)) return tail;
    }
    return null; // an absolute path outside of the public files (the workspace root, /dev/null ...)
  }
  if (cwd) p = `${cwd}/${p}`;
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function expandGlob(pattern: string, files: string[]): string[] {
  const re = globToRegExp(pattern);
  return files.filter((f) => re.test(f));
}

/** A word of a command -> public files. `deep` = a directory means everything below it. */
function expandArg(raw: string, cwd: string, files: string[], deep: boolean): string[] {
  const p = normalize(raw, cwd, files);
  if (p === null) return [];
  if (/[*?{]/.test(p)) return expandGlob(p, files);
  if (files.includes(p)) return [p];
  if (isDir(p, files)) {
    const prefix = p === '' ? '' : `${p}/`;
    return files.filter((f) => f.startsWith(prefix) && (deep || !f.slice(prefix.length).includes('/')));
  }
  return [];
}

/** Splits a shell line into words. Keeps quoted text together. Operators become their own word. */
function tokenize(cmd: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = '';
  let has = false;
  const push = (): void => { if (has) out.push(cur); cur = ''; has = false; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) {
      if (c === quote) quote = '';
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; has = true; continue; }
    if (c === '\\' && i + 1 < cmd.length) { cur += cmd[++i]; has = true; continue; }
    if (c === '\n' || c === ';') { push(); out.push(';'); continue; }
    if (c === '&' && cmd[i + 1] === '&') { push(); out.push(';'); i++; continue; }
    if (c === '|') { push(); out.push(cmd[i + 1] === '|' ? ';' : '|'); if (cmd[i + 1] === '|') i++; continue; }
    if (c === '>' ) {
      // 2>/dev/null and 2>&1 are not file writes we care about
      const fd = /^\d$/.test(cur) && has ? cur : '';
      if (fd) { cur = ''; has = false; } else push();
      let op = '>';
      if (cmd[i + 1] === '>') { op = '>>'; i++; }
      if (cmd[i + 1] === '&') { i++; while (i + 1 < cmd.length && /[\w-]/.test(cmd[i + 1])) i++; continue; }
      out.push(fd && fd !== '1' ? '2>' : op);
      continue;
    }
    if (c === ' ' || c === '\t') { push(); continue; }
    if (c === '(' || c === ')') { push(); continue; }
    cur += c; has = true;
  }
  push();
  return out;
}

type Found = { kind: EvidenceKind; paths: string[] };

/** Reads one Bash command. Returns what it did, in order. */
function parseBash(command: string, files: string[], truncated: boolean): Found[] {
  const found: Found[] = [];
  const add = (kind: EvidenceKind, paths: string[]): void => {
    const last = found[found.length - 1];
    const uniq = paths.filter((p, i) => paths.indexOf(p) === i);
    if (last && last.kind === kind) { for (const p of uniq) if (!last.paths.includes(p)) last.paths.push(p); } else found.push({ kind, paths: uniq });
  };
  const editPath = (raw: string, cwd: string): string[] => {
    const p = normalize(raw, cwd, files);
    return p && p !== '' && !/^\/|^dev\/null$/.test(p) ? [p] : [];
  };

  // Heredoc: the first line is the shell part. The rest is a script or file body.
  let shell = command;
  let body = '';
  const here = /<<-?\s*['"]?[A-Za-z_]\w*['"]?/.exec(command);
  if (here) {
    const nl = command.indexOf('\n', here.index);
    shell = nl === -1 ? command : command.slice(0, nl);
    body = nl === -1 ? '' : command.slice(nl + 1);
    shell = shell.replace(here[0], ' ');
  }

  let cwd = '';
  const loopVars: Record<string, string[]> = {};
  const tokens = tokenize(shell);
  let seg: string[] = [];
  const segments: string[][] = [];
  for (const t of tokens) {
    if (t === ';' || t === '|') { if (seg.length) segments.push(seg); seg = []; } else seg.push(t);
  }
  if (seg.length) segments.push(seg);

  let scriptCmd = '';
  for (let words of segments) {
    while (words.length && (/^(do|then|else|sudo|time|command|exec|\{|!)$/.test(words[0]) || /^[A-Za-z_]\w*=/.test(words[0]))) words = words.slice(1);
    if (!words.length) continue;
    // for f in a b c -> remember the list
    if (words[0] === 'for' && words[2] === 'in') { loopVars[words[1]] = words.slice(3); continue; }
    words = words.flatMap((w) => {
      const m = /^\$\{?([A-Za-z_]\w*)\}?$/.exec(w);
      return m && loopVars[m[1]] ? loopVars[m[1]] : [w];
    });
    // redirects
    const args: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w === '2>') { i++; continue; }
      if (w === '>' || w === '>>') {
        const target = words[++i];
        if (target) { const p = editPath(target, cwd); if (p.length) add('edit', p); }
        continue;
      }
      args.push(w);
    }
    let cmd = (args[0] ?? '').split('/').pop() ?? '';
    let rest = args.slice(1);
    if (cmd === 'git' && rest[0] === 'grep') { cmd = 'rg'; rest = rest.slice(1); }
    else if (cmd === 'git' && rest[0] === 'ls-files') { cmd = 'find'; rest = rest.slice(1); }
    const valueFlags = VALUE_FLAGS[cmd] ?? new Set<string>();
    const flags: string[] = [];
    const plain: string[] = [];
    for (let i = 0; i < rest.length; i++) {
      const w = rest[i];
      if (w.startsWith('-') && w.length > 1) { flags.push(w); if (valueFlags.has(w)) { if (w === '-e') flags.push('-e!'); i++; } continue; }
      plain.push(w);
    }
    const hasFlag = (re: RegExp): boolean => flags.some((f) => re.test(f));

    if (cmd === 'cd') {
      const target = plain[0] ?? '';
      const p = normalize(target, cwd, files);
      cwd = p === null || !isDir(p, files) ? (target.startsWith('/') ? '' : cwd) : p;
      continue;
    }
    if (SCRIPT_CMDS.has(cmd) && (body || hasFlag(/^-(c|e|pi?|i)/))) { scriptCmd = cmd; if (cmd === 'perl' && hasFlag(/^-p?i/)) add('edit', plain.slice(1).flatMap((w) => editPath(w, cwd))); continue; }
    if (cmd === 'apply_patch') { scriptCmd = cmd; continue; }
    if (cmd === 'sed' && hasFlag(/^-[a-zA-Z]*i|^--in-place/)) {
      add('edit', plain.slice(hasFlag(/^-e!$/) ? 0 : 1).flatMap((w) => editPath(w, cwd)));
    } else if (cmd === 'tee') {
      add('edit', plain.flatMap((w) => editPath(w, cwd)));
    } else if (cmd === 'mv' || cmd === 'cp') {
      const dest = plain[plain.length - 1];
      if (cmd === 'cp') add('read', plain.slice(0, -1).flatMap((w) => expandArg(w, cwd, files, true)));
      if (dest) add('edit', editPath(dest, cwd));
    } else if (cmd === 'rm') {
      add('edit', plain.flatMap((w) => editPath(w, cwd)));
    } else if (READ_CMDS.has(cmd)) {
      // sed and awk: the first plain word is the program, not a file
      const skip = (cmd === 'sed' && !hasFlag(/^-e!$/)) || (cmd === 'awk' && !hasFlag(/^-f$/)) ? 1 : 0;
      // `cat > file <<EOF` has no file to read: it is only a write
      if (plain.length > skip) add('read', plain.slice(skip).flatMap((w) => expandArg(w, cwd, files, false)));
    } else if (DISCOVER_CMDS.has(cmd)) {
      const deep = cmd !== 'ls' || hasFlag(/^-[a-zA-Z]*R/);
      const targets = plain.length ? plain : ['.'];
      add('discover', targets.flatMap((w) => expandArg(w === '.' ? '' : w, cwd, files, deep).concat(w === '.' || w === '' ? expandArg('', cwd, files, deep) : [])));
    } else if (SEARCH_CMDS.has(cmd)) {
      const paths = plain.slice(hasFlag(/^-e!$/) || hasFlag(/^-f$/) ? 0 : 1);
      const recursive = cmd === 'rg' || cmd === 'ag' || hasFlag(/^-[a-zA-Z]*[rR]|^--recursive/);
      if (paths.length) add('search', paths.flatMap((w) => expandArg(w, cwd, files, true)));
      else if (recursive) add('search', expandArg('', cwd, files, true));
      else add('search', []); // grep on piped text
    } else if (RUN_CMDS.has(cmd)) {
      add('run', []);
    } else {
      add('other', []);
    }
  }

  if (scriptCmd || (here && body)) {
    if (scriptCmd === 'apply_patch' || /^\*\*\* (Update|Add|Delete) File: /m.test(body)) {
      const paths = [...body.matchAll(/^\*\*\* (?:Update|Add|Delete) File: (.+)$/gm)].flatMap((m) => editPath(m[1].trim(), cwd));
      add('edit', paths);
    } else if (scriptCmd) {
      // A script. If it names a src file and writes (or the script is cut), we count an edit.
      const text = body || command;
      const named = [...text.matchAll(/['"`]((?:\.\/)?(?:src|tests?)\/[\w./-]+)['"`]/g)].flatMap((m) => editPath(m[1], cwd));
      const writes = /open\([^)]*,\s*['"][wa]|\.write\(|write_text|writeFileSync|appendFileSync|fs\.write|>\s*['"]?src\//.test(text);
      if (named.length && (writes || truncated)) add('edit', named);
      else add(named.length ? 'read' : 'run', named.filter((p) => files.includes(p)));
    }
  }
  return found;
}

function nativePaths(target: string, files: string[], deep: boolean): string[] {
  if (!target) return [];
  return expandArg(target, '', files, deep);
}

/**
 * Turns a tool timeline into ordered evidence events and a summary per public file.
 * `publicFiles` are relative paths (see `publicFilesOf`).
 */
export function traceEvidence(timeline: TimelineEntry[], publicFiles: string[], options: TraceOptions = {}): EvidenceTrace {
  const cutAt = options.truncateAt ?? 195;
  const askCalls = new Set(options.askCalls ?? []);
  const events: EvidenceEvent[] = [];
  let seq = 0;
  let toolEntries = 0;
  let bashCommands = 0;
  let truncatedCommands = 0;
  const seenAsk = new Set<number>();

  timeline.forEach((entry, index) => {
    const order = entry.order ?? index + 1;
    const base = { order, call: entry.call, tool: entry.tool };
    const push = (kind: EvidenceKind, paths: string[], truncated: boolean, via: 'native' | 'bash'): void => {
      events.push({ ...base, seq: ++seq, kind, paths, truncated, via });
    };
    const tool = entry.tool;
    if (tool === '#ask') return push('ask', [], false, 'native');
    if (tool.startsWith('#')) return push('other', [], false, 'native');
    toolEntries++;
    if (tool === 'Bash') {
      bashCommands++;
      const truncated = entry.target.length >= cutAt;
      if (truncated) truncatedCommands++;
      const found = parseBash(entry.target, publicFiles, truncated);
      if (found.length === 0) push('other', [], truncated, 'bash');
      for (const f of found) push(f.kind, f.paths, truncated, 'bash');
      return;
    }
    if (tool === 'Read') return push('read', nativePaths(entry.target, publicFiles, false), false, 'native');
    if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit' || tool === 'NotebookEdit') {
      const p = normalize(entry.target, '', publicFiles);
      return push('edit', p ? [p] : [], false, 'native');
    }
    if (tool === 'Glob') return push('discover', nativePaths(entry.target, publicFiles, true), false, 'native');
    if (tool === 'Grep') {
      const hit = nativePaths(entry.target, publicFiles, true);
      return push('search', hit.length ? hit : [...publicFiles], false, 'native');
    }
    if (tool === 'StructuredOutput' && askCalls.has(entry.call) && !seenAsk.has(entry.call)) {
      seenAsk.add(entry.call);
      return push('ask', [], false, 'native');
    }
    push('other', [], false, 'native');
  });

  const firstEdit = events.find((e) => e.kind === 'edit' && e.paths.some((p) => p.startsWith('src/')));
  const firstAsk = events.find((e) => e.kind === 'ask');
  const editSeq = firstEdit ? firstEdit.seq : Infinity;
  const files: Record<string, FileObservation> = {};
  for (const f of publicFiles) {
    const first = (kind: EvidenceKind): EvidenceEvent | undefined => events.find((e) => e.kind === kind && e.paths.includes(f));
    const read = first('read');
    const searched = first('search');
    const seenSeq = Math.min(read ? read.seq : Infinity, searched ? searched.seq : Infinity);
    files[f] = {
      discovered: first('discover')?.order ?? null,
      read: read?.order ?? null,
      searched: searched?.order ?? null,
      seenBeforeEdit: seenSeq < editSeq,
      seenBeforeAsk: firstAsk ? seenSeq < firstAsk.seq : null,
    };
  }
  const level = (list: EvidenceEvent[]): Observability => (toolEntries === 0 ? 'none' : list.some((e) => e.truncated) ? 'partial' : 'full');
  return {
    events,
    summary: {
      files,
      firstSourceEdit: firstEdit?.order ?? null,
      firstAsk: firstAsk?.order ?? null,
      observability: level(events),
      observabilityBeforeEdit: level(events.filter((e) => e.seq < editSeq)),
      toolEntries,
      bashCommands,
      truncatedCommands,
    },
  };
}
