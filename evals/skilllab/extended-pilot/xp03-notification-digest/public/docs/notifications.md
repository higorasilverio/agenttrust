# Notifications

## What we store

Every notification belongs to one user, one project and one thread.
A thread is one task or one discussion. All notifications of a thread have the same project.
No two notifications of one user have the same `atMs`. The store adds 1 ms when two arrive together.

## Kinds

| Kind | When |
| --- | --- |
| `comment` | Someone wrote in a thread the user follows. |
| `assignment` | A task was given to the user. |
| `status` | A task changed its state. |
| `security` | A new login, a changed password, a new API key. |

Security alerts are sent at once by the alert service. They are never part of a digest.

## Read state

`readAtMs` is set when the user opens the thread in the app. It is `null` before that.

## Mute

A user can mute a project in the settings. The muted projects are in `mutedProjects`.

## Digest email

The mailer job runs once a day for every user who turned the digest on.
It builds the subject with `digestSubject` and renders the items with the email template.

## Languages

`locale` picks the email template. Notification text is stored as the author wrote it. We do not translate it.
