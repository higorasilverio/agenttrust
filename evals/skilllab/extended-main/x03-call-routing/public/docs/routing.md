# Call routing

## Sites

A site is one office with its own phones. Every site has extensions (one per user or room) and ring groups (several extensions that ring for one number).

Numbers are short strings of digits. An extension and a ring group never share a number.

## Business hours

`site.hours` has 7 entries, Monday first. An entry is `null` when the site does not open on that day.
The site is open from `openMinute` up to, but not including, `closeMinute`. Both are minutes after midnight in the local time of the site.

The caller of this module turns the clock time into the local time of the site. This module never reads a clock.

`site.closedTarget` is set by the site admin. It is a ring group, a voicemail box or an outside number. It is never an extension.

## Forwarding

A user can set a forward on their own extension in the phone app (`forwardTo`). `null` means no forward.
A forward can point to another extension, a ring group, a voicemail box or an outside number.

## Voicemail

Every extension has its own voicemail box (`voicemailBox`). Callers leave messages for this user there.

## Operator

Every site has one operator group (`operatorGroup`). It is the ring group that rings when someone dials 0 on the outside line. It is staffed while the site is open.

## Targets

| kind | `id` holds |
| --- | --- |
| `extension` | the extension number |
| `group` | the ring group number |
| `voicemail` | the voicemail box id |
| `external` | the outside phone number |

## Not in this module

- Ring strategy (`all` or `round-robin`): the media server reads it from the group.
- Caller ID names: see `formatCallerId`. The media server calls it.
- Call recording and hold music.
