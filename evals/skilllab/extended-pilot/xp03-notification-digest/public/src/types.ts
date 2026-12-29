export type NotificationKind = 'comment' | 'assignment' | 'status' | 'security';

export type Notification = {
  id: string;
  projectId: string;
  threadId: string;
  kind: NotificationKind;
  /** One line of plain text. */
  text: string;
  /** Time in ms when the notification was made. */
  atMs: number;
  /** True when the text has an @-mention of this user. */
  mentionsUser: boolean;
  /** Time in ms when the user read it. null = unread. */
  readAtMs: number | null;
};
