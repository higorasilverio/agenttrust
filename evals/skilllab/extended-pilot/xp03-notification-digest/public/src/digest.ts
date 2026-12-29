import type { Notification } from './types';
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

/** The digest of one user at `nowMs`. */
export function buildDigest(user: User, notifications: Notification[], nowMs: number): Digest {
  throw new Error('not implemented');
}
