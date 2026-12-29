# Ticket: access check for the shared file area

Team owners write access rules for the shared file area in the admin console. They use allow rules to open
folders for a role and deny rules to close folders for a role. The file service needs one function that
tells it if a user may do an action on a path.

Please implement `isAllowed(rules, user, resourcePath, action)` in `src/index.ts`. It returns `true` or `false`.

- A rule has `effect` (`"allow"` or `"deny"`), `role`, `pathPrefix` and `actions`.
- A rule matches when all three are true:
  - the user has the role of the rule (`user.roles` contains `rule.role`);
  - the path is the prefix itself or lies under it, on whole segments: `/docs` covers `/docs` and
    `/docs/a.txt`, but not `/docs-old`. The prefix `/` covers every path. Paths are case-sensitive;
  - `actions` contains the action, or contains `"*"`, which stands for every action.
- No rule matches: the answer is `false`.
- Only allow rules match: `true`. Only deny rules match: `false`.
- An allow rule and a deny rule with the same `pathPrefix` both match: the answer is `false`.
- The position of a rule in the list never changes the answer.
- `resourcePath` and every `pathPrefix` must start with `/` and must not end with `/` (the root `/` alone
  is fine). Every rule needs at least one entry in `actions`. Anything else throws a `RangeError`.
  All rules are checked first, so a bad rule throws even when it does not match.

The types in `src/index.ts` have the details.
