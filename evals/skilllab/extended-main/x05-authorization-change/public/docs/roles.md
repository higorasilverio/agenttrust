# Roles

## The role list

| Role | Inherits from | What it is for |
| --- | --- | --- |
| `viewer` | nothing | reads content |
| `editor` | `viewer` | changes content |
| `auditor` | `viewer` | reads the change history |
| `billing` | nothing | sees invoices, no content |
| `admin` | `editor` | manages the workspace |

A role can do everything the role it inherits from can do. This goes on up the line: `admin` inherits from `editor`, and `editor` inherits from `viewer`, so an admin can also do what a viewer can do.

A role inherits only along its own line. `admin` does not inherit from `auditor` or from `billing`.

The list lives in `src/roles.ts`.

## Rank

Every role has a `rank` number. `rank` is only used to sort roles in the admin console. It does not give access.

## Users

A user can have more than one role, for example `viewer` and `billing`.
The login service is shared with other products, so `user.roles` can hold role names we do not know. Access checks skip those names.

## Documents

Document access is a fixed table in `src/documents.ts`. It has no rules that an admin can edit.

## Seats

Only `editor` and `admin` users use a paid seat. Seat counting is done in the billing service, not here.
