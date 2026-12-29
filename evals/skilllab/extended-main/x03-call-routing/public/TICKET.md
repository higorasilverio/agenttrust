# Ticket: route inbound calls inside a site

Today every office phone system (a "site") routes internal calls with a script that nobody wants to touch. We are moving this logic into this module. The data model is ready (see `src/types.ts` and `docs/routing.md`). The last missing part is the function that picks where one call goes.

Please implement `routeCall(site, dialed, at)` in `src/router.ts`.

- `dialed` is the number of an extension or of a ring group of the site. For any other number the result has `target: null`.
- `at` is the local time of the site (`day` 0 = Monday to 6 = Sunday, `minute` 0 to 1439). Use `isOpen` from `src/hours.ts`. It already throws a `RangeError` for a bad time, and `routeCall` must do the same.
- A call to a ring group goes to that group while the site is open.
- When the site is closed, calls go to `site.closedTarget`.
- When an extension has `forwardTo` set, calls to this extension go to that target. This does not depend on the `status` of the dialed extension.
- A forward is followed one time only. When the forward target is an extension that has its own `forwardTo`, that second forward is ignored.
- A call with no forward goes to the dialed extension.
- An extension can take a call only when its `status` is `available`. A call that would end at an extension that cannot take it goes to the fallback target, so the caller is never left with a phone that does not ring. This also holds for an extension that is the target of a forward.
- The result always has `dialed` (the number as it was dialed) and `note`. `note` is a short free text for the call log.
- `routeCall` is pure. It does not change `site`.

`forwardTo` and `closedTarget` always point to something that exists. The admin screen checks this when it saves. Ring strategy and caller ID are handled by the media server, not here.
