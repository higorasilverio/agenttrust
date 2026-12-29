# Ticket: list the comments of a ticket

The helpdesk web app shows a ticket with all its comments. Busy tickets now have hundreds of comments and
the page loads slowly, because the app has to fetch them in one go.

Please implement `listComments(store, ticketId, query)` in `src/comments.ts`, with pagination.

- It returns the comments of the ticket with the id `ticketId`, and no other comments.
- A ticket id that has no comments gives an empty list. This is not an error.
- The function must not change the store.
- Export it from `src/index.ts` like the other functions.

The stub and its types are already in `src/comments.ts`.
