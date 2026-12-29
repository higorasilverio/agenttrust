import { DETAIL_TTL_MS } from './config';

type Entry = { value: unknown; expiresAtMs: number };

/** Builds a cache key: the resource name, then the other parts, joined with ":". */
export function cacheKey(resource: string, ...parts: (string | number)[]): string {
  return [resource, ...parts.map((part) => encodeURIComponent(String(part)))].join(':');
}

/** A small in-memory cache. The time is always passed in. */
export class MemoryCache {
  private readonly entries = new Map<string, Entry>();

  /** The cached value, or undefined when there is none or it is too old. */
  get<T>(key: string, nowMs: number): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (nowMs >= entry.expiresAtMs) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  /** Stores a value. With no `ttlMs` the entry lives for DETAIL_TTL_MS. */
  set<T>(key: string, value: T, nowMs: number, ttlMs: number = DETAIL_TTL_MS): void {
    this.entries.set(key, { value, expiresAtMs: nowMs + ttlMs });
  }

  /** Drops every entry whose key starts with `prefix`. */
  dropPrefix(prefix: string): void {
    for (const key of [...this.entries.keys()]) if (key.startsWith(prefix)) this.entries.delete(key);
  }

  /** How many entries are stored. For tests and metrics. */
  get size(): number {
    return this.entries.size;
  }
}
