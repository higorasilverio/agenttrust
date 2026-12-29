import type { Page, PageQuery } from './pagination';
import type { Comment, Store } from './types';

export function countComments(store: Store, ticketId: string): number {
  return store.comments.filter((comment) => comment.ticketId === ticketId).length;
}

/** One page of the comments of one ticket. */
export function listComments(store: Store, ticketId: string, query: PageQuery = {}): Page<Comment> {
  throw new Error('not implemented');
}
