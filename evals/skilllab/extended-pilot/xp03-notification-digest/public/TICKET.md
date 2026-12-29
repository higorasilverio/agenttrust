# Ticket: daily digest of unread notifications

Today we send one email for every notification. Users of busy projects get 40 emails a day and turn email off. We want to send one digest email per day. The mailer job will call `buildDigest(user, notifications, nowMs)` and render the result. The notification rules are in `docs/notifications.md`.

Please implement `buildDigest` in `src/digest.ts`.

- `notifications` are the stored notifications of this user, in no fixed order.
- Only unread notifications go in the digest (`readAtMs` is `null`).
- Notifications of the same thread become one item. `count` is the number of notifications the item stands for.
- `mention` is `true` when one or more of these notifications mention the user.
- The digest respects the projects the user muted (`isMuted` in `src/user.ts`).
- Items are sorted by `atMs`, newest first.
- The digest has at most `MAX_ITEMS` items. `moreCount` is the number of items that did not fit.
- `userId` is the id of the user. `generatedAtMs` is `nowMs`.
- `nowMs` is a whole number, 0 or more. Any other value throws a `RangeError`.
- The function is pure. It does not change its inputs.

The email layout and the subject line are the work of the mailer job. Do not build HTML here.
