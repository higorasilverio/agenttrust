import { InvalidCursorError, InvalidLimitError } from './errors';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

export type PageQuery = {
  limit?: number;
  cursor?: string;
};

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
};

/** The position of one row in a list. */
export type Position = { createdAt: string; id: string };

/** The page size for a request: the default when missing, never more than the maximum. */
export function resolveLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1) throw new InvalidLimitError(limit);
  return Math.min(limit, MAX_PAGE_SIZE);
}

export function encodeCursor(position: Position): string {
  return btoa(`${position.createdAt}|${position.id}`);
}

export function decodeCursor(cursor: string): Position {
  let text: string;
  try {
    text = atob(cursor);
  } catch {
    throw new InvalidCursorError(cursor);
  }
  const split = text.indexOf('|');
  if (split < 1 || split === text.length - 1) throw new InvalidCursorError(cursor);
  return { createdAt: text.slice(0, split), id: text.slice(split + 1) };
}

/** List order: newest first, then by id. Negative when `a` comes before `b`. */
export function comparePosition(a: Position, b: Position): number {
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
