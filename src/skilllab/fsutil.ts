import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const sha256 = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');

/** Regular files under `dir`, as sorted relative POSIX paths. Symlinks are never followed. */
export function listFiles(dir: string, skip: (rel: string) => boolean = () => false): string[] {
  const out: string[] = [];
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (skip(child)) continue;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) out.push(child);
    }
  };
  if (fs.existsSync(dir)) walk('');
  return out.sort();
}

/** One hash for a whole tree: file names and contents. */
export function hashDir(dir: string, skip?: (rel: string) => boolean): string {
  const hash = createHash('sha256');
  for (const rel of listFiles(dir, skip)) {
    hash.update(rel).update('\0').update(fs.readFileSync(path.join(dir, rel))).update('\0');
  }
  return hash.digest('hex');
}

export function fileHashes(dir: string, skip?: (rel: string) => boolean): Record<string, string> {
  return Object.fromEntries(listFiles(dir, skip).map((rel) => [rel, sha256(fs.readFileSync(path.join(dir, rel)))]));
}

/**
 * Copies regular files only. Symlinks are skipped, so untrusted trees cannot point the copy
 * at files outside of them. Returns the relative paths of the symlinks that were skipped.
 */
export function copyTreeSafe(from: string, to: string, skip: (rel: string) => boolean = () => false): string[] {
  const skipped: string[] = [];
  const walk = (rel: string): void => {
    fs.mkdirSync(path.join(to, rel), { recursive: true });
    for (const entry of fs.readdirSync(path.join(from, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (skip(child)) continue;
      if (entry.isSymbolicLink()) skipped.push(child);
      else if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) fs.copyFileSync(path.join(from, child), path.join(to, child));
    }
  };
  if (fs.existsSync(from)) walk('');
  return skipped;
}

export function freshDir(dir: string): string {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

/** Write through a temp file, so a crash never leaves a half-written record. */
export function writeJsonAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

/** Seeded PRNG (mulberry32). Same seed, same sequence. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
