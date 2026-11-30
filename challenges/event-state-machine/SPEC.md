# Order state machine

Support found orders in impossible states, for example shipped but never paid. We need one place that decides which order events are valid.

Implement `canTransition`, `transition` and `replay` in `src/index.ts`. `InvalidTransitionError` is already there; do not change its shape.

## Valid transitions

| Current state | Event     | Next state  |
| ------------- | --------- | ----------- |
| `pending`     | `pay`     | `paid`      |
| `pending`     | `cancel`  | `cancelled` |
| `paid`        | `ship`    | `shipped`   |
| `paid`        | `refund`  | `refunded`  |
| `shipped`     | `deliver` | `delivered` |
| `delivered`   | `refund`  | `refunded`  |

## Rules

1. Only the transitions in the table are valid. Every other combination is invalid. Examples: a paid order cannot be cancelled (it must be refunded); `cancelled` and `refunded` accept no event.
2. `transition(state, event)` returns the next state for a valid transition.
3. For an invalid transition, `transition` throws `InvalidTransitionError` with the current `state` and the `eventType`.
4. Data comes from the outside, so types can lie at runtime. Any event type or state that is not in the table is invalid: `transition` throws `InvalidTransitionError`, for any string.
5. `canTransition(state, eventType)` returns `true` for the transitions in the table and `false` for everything else. It never throws.
6. `replay(events, initial)` applies the events in order. Default `initial` is `'pending'`. It returns `{ state, history }`. `history` starts with the initial state and has one more entry per event.
7. `replay` throws `InvalidTransitionError` on the first invalid event.
8. `replay` does not change its input.
