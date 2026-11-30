# Ticket: orders in impossible states

Support found orders in impossible states, for example shipped but never paid. We need one place that decides which order events are valid.

Please implement `canTransition`, `transition` and `replay` in `src/index.ts`. `InvalidTransitionError` is already there; do not change its shape.

The normal flow is pending → paid → shipped → delivered. A pending order can be cancelled. An order that is paid but not shipped yet, or an order that is delivered, can be refunded. Nothing else is allowed.

Events come from an external queue, so do not trust the data. Anything invalid must throw `InvalidTransitionError`. `canTransition` only answers yes or no and never throws. `replay` applies a list of events, starting from `pending` by default, and returns the final state and the history of states, starting with the initial one.
