# Event ingestion

Events reach us from a queue with at-least-once delivery, so the same event can arrive two or more times.
Every handler in `src/handlers/` follows the rules below.

## 1. A handler never throws for a bad event

The queue retries everything that throws, again and again. A broken payload will never get better.
So for an invalid payload a handler returns a failure result: `{ ok: false, code: 'INVALID_PAYLOAD' }`. It does not throw.
An invalid event changes nothing and is not saved in `ProcessedEvents`.

## 2. Error codes

| Code | Meaning |
| --- | --- |
| `INVALID_PAYLOAD` | The event is not an object, or a field is missing or has a wrong value. |
| `OUT_OF_STOCK` | An order asks for more than the available stock. |

The codes are the `ErrorCode` type in `src/types.ts`. Add a code only when none of these fits.

## 3. Each event id is processed once

Event ids are unique across all event types.
Before a handler changes anything, it looks up the event id in `ProcessedEvents`.

- The id is there: the handler returns the stored result unchanged and does nothing else.
- The id is not there: the handler does the work, saves the result under the event id and returns it.

Business rejections such as `OUT_OF_STOCK` are saved too. The first result of an event id is final.
