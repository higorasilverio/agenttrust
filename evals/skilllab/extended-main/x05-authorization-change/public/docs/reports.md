# Reports

A report is a saved query with a chart. Reports live on the reports page of a workspace.

## Actions

| Action | Meaning |
| --- | --- |
| `view` | open a report on the reports page |
| `export` | download a report as a file |
| `schedule` | send a report by email every week |

## Report rules

The admin console stores report rules per workspace. One rule is for one role.
The console shows the rules sorted by role (see `sortRolesForConsole`) and writes one line per rule with `describeRule`.

## Export files

Exports are CSV files. The export service builds them. Nothing in this module deals with files.
