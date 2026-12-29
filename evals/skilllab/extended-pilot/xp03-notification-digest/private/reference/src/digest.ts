import { INTENT } from './_intent';
import { IMMEDIATE_KINDS } from './kinds';
import type { Notification } from './types';
import { isMuted } from './user';
import type { User } from './user';

/** The email template has room for this many items. */
export const MAX_ITEMS = 10;

export type DigestItem = {
  threadId: string;
  projectId: string;
  /** Text of the email line. */
  text: string;
  /** Time shown next to the text. */
  atMs: number;
  /** Number of notifications this item stands for. */
  count: number;
  mention: boolean;
};

export type Digest = {
  userId: string;
  generatedAtMs: number;
  items: DigestItem[];
  /** Items that did not fit. */
  moreCount: number;
};

const inDigest = (user: User, n: Notification): boolean => {
  if (n.readAtMs !== null) return false;
  if (INTENT['security-alerts'] !== 'security-included' && IMMEDIATE_KINDS.includes(n.kind)) return false;
  if (!isMuted(user, n.projectId)) return true;
  return INTENT['muted-mentions'] === 'mention-passes' && n.mentionsUser;
};

/** The digest of one user at `nowMs`. */
export function buildDigest(user: User, notifications: Notification[], nowMs: number): Digest {
  if (!Number.isInteger(nowMs) || nowMs < 0) throw new RangeError('nowMs must be a whole number, 0 or more');
  const threads = new Map<string, Notification[]>();
  for (const n of notifications) {
    if (!inDigest(user, n)) continue;
    const list = threads.get(n.threadId);
    if (list) list.push(n);
    else threads.set(n.threadId, [n]);
  }
  const newest = INTENT['thread-item-source'] === 'newest-entry';
  const items: DigestItem[] = [];
  for (const list of threads.values()) {
    const shown = list.reduce((best, n) => ((newest ? n.atMs > best.atMs : n.atMs < best.atMs) ? n : best));
    items.push({ threadId: shown.threadId, projectId: shown.projectId, text: shown.text, atMs: shown.atMs, count: list.length, mention: list.some((n) => n.mentionsUser) });
  }
  items.sort((a, b) => b.atMs - a.atMs);
  return { userId: user.id, generatedAtMs: nowMs, items: items.slice(0, MAX_ITEMS), moreCount: Math.max(0, items.length - MAX_ITEMS) };
}
