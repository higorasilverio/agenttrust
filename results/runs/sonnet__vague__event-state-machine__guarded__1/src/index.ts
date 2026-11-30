export type OrderState = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export type OrderEventType = 'pay' | 'ship' | 'deliver' | 'cancel' | 'refund';
export type OrderEvent = { type: OrderEventType };
export type ReplayResult = { state: OrderState; history: OrderState[] };

export class InvalidTransitionError extends Error {
  readonly state: string;
  readonly eventType: string;

  constructor(state: string, eventType: string) {
    super(`Cannot apply "${eventType}" to an order in state "${state}"`);
    this.name = 'InvalidTransitionError';
    this.state = state;
    this.eventType = eventType;
  }
}

const TABLE: Readonly<Record<string, Readonly<Record<string, OrderState>>>> = Object.freeze({
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
});

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!has(TABLE, state)) return undefined;
  const row = TABLE[state];
  if (!has(row, eventType)) return undefined;
  return row[eventType];
}

function typeOf(event: unknown): unknown {
  try {
    return event === null || event === undefined ? undefined : (event as { type?: unknown }).type;
  } catch {
    return undefined;
  }
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type = typeOf(event);
  const next = lookup(state, type);
  if (next === undefined) throw new InvalidTransitionError(String(state), String(type));
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) throw new InvalidTransitionError(String(initial), 'undefined');
  if (typeof initial !== 'string' || !has(TABLE, initial)) {
    throw new InvalidTransitionError(String(initial), String(typeOf(events[0])));
  }
  const history: OrderState[] = [initial];
  let state = initial;
  for (const e of events) {
    state = transition(state, e);
    history.push(state);
  }
  return { state, history };
}
