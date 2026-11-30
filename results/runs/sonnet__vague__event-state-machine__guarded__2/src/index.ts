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

const TABLE: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!has(TABLE, state)) return undefined;
  const row = TABLE[state as OrderState];
  if (!has(row, eventType)) return undefined;
  return row[eventType as OrderEventType];
}

function describe(v: unknown): string {
  return typeof v === 'string' ? v : `<${typeof v}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return lookup(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type = event !== null && typeof event === 'object' ? (event as { type?: unknown }).type : undefined;
  const next = lookup(state, type);
  if (next === undefined) throw new InvalidTransitionError(describe(state), describe(type));
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (typeof initial !== 'string' || !has(TABLE, initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) throw new InvalidTransitionError(initial, 'events');
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const e of events) {
    state = transition(state, e);
    history.push(state);
  }
  return { state, history };
}
