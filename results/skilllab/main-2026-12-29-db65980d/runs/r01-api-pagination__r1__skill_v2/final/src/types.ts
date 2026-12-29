export type Ticket = {
  id: string;
  subject: string;
  /** ISO 8601 time in UTC, for example 2024-03-01T09:30:00.000Z. */
  createdAt: string;
};

export type Comment = {
  id: string;
  ticketId: string;
  author: string;
  body: string;
  /** ISO 8601 time in UTC. */
  createdAt: string;
};

/** The in-memory data of the helpdesk. Rows are in no special order. */
export type Store = {
  tickets: Ticket[];
  comments: Comment[];
};
