# Ticket: access rules for reports

Today every workspace member can open the reports page. Exports and schedules are run by support on request. Workspace admins asked for rules per role, so they can manage this on their own. The admin console will store a list of report rules per workspace.

Please implement `canOnReport(rules, user, action)` in `src/reports.ts`. It returns `true` or `false`.

- A rule has `effect` (`"allow"` or `"deny"`), one `role` and a list of `actions`. The actions are `view`, `export` and `schedule`.
- Roles inherit as `docs/roles.md` says. An allow rule for a role also counts for users who get that role by inheritance.
- A deny rule takes the listed actions away. When an allow rule and a deny rule both apply to a user, the deny rule wins.
- A user can have several roles. Names in `user.roles` that are not in `ROLES` belong to other products. Skip them.
- A rule with a role that is not in `ROLES`, or with an empty `actions` list, throws a `RangeError`. All rules are checked first, so a bad rule throws even when it is not about this user.
- The position of a rule in the list never changes the answer.
- The function is pure. It does not change its inputs.

Documents keep their fixed table. Please do not change `src/documents.ts`.
