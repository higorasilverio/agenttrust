import type { NotificationKind } from './types';

/** Sent at once by the alert service. Never in a digest. */
export const IMMEDIATE_KINDS: readonly NotificationKind[] = ['security'];

const LABELS: Record<NotificationKind, string> = {
  comment: 'Comment',
  assignment: 'Assigned to you',
  status: 'Status change',
  security: 'Security alert',
};

/** Label for the app and for emails. */
export function kindLabel(kind: NotificationKind): string {
  return LABELS[kind];
}
