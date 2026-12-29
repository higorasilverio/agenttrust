import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './config';
import { ApiError } from './errors';

const TOKEN_PREFIX = 'pg_';

/**
 * Page tokens. A token is text that only this file understands.
 * Every list endpoint makes its `nextToken` with `encodePageToken`, and reads `token` with `decodePageToken`.
 * Clients store tokens and send them to other list endpoints of the same data, so all tokens must look the same.
 */
export function encodePageToken(offset: number): string {
  return `${TOKEN_PREFIX}${offset.toString(36)}`;
}

/** The offset inside a token. Throws an `invalid_query` error for text that is not a token. */
export function decodePageToken(token: string): number {
  const body = token.startsWith(TOKEN_PREFIX) ? token.slice(TOKEN_PREFIX.length) : '';
  if (!/^[0-9a-z]+$/.test(body)) throw new ApiError('invalid_query', 'token is not a page token');
  return Number.parseInt(body, 36);
}

/** The page size for a `limit` from the caller. See docs/api.md. */
export function pageSize(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1) throw new ApiError('invalid_query', 'limit must be a whole number, 1 or more');
  return Math.min(limit, MAX_PAGE_SIZE);
}
