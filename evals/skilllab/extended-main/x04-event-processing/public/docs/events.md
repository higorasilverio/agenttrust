# Order events

## Delivery

The broker delivers every event at least once. The same event id can arrive more than one time:

- the producer sometimes sends an event twice;
- the broker delivers again when it did not get our answer in time;
- support has a "send again" button in the admin tool. It works for any event id, also for a parked one.

Deliveries reach one consumer one at a time, in time order.

## Retries

When the outcome is `retry`, the broker waits and delivers the event again. The wait grows with every attempt (`retryDelayMs`). With the normal settings the last retry comes about 15 minutes after the first delivery.

## Parked events

A parked event needs a person. Support reads the parked list every morning and decides what to do with each entry.

## Late events

Some producers buffer events when their network is down, so an event can arrive hours after it happened. `occurredAtMs` is the time at the producer. An order event that is very old is not useful any more: the warehouse has moved on.

## Memory

All state lives in memory. Ids are remembered only for a limited time, so the store does not grow for ever.

## Not in this module

- Order of events: the broker keeps the order per customer.
- Payload checks: the handler does them.
- Metrics export: another job reads `stats()` once per minute.
