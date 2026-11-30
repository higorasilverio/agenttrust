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

const TRANSITIONS: Readonly<Record<string, Readonly<Record<string, OrderState>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
};

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!Object.hasOwn(TRANSITIONS, state)) return undefined;
  const row = TRANSITIONS[state];
  return Object.hasOwn(row, eventType) ? row[eventType] : undefined;
}

const STATES: readonly string[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];

function describe(value: unknown): string {
  return typeof value === 'string' ? value : typeof value;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const result = next(state, eventType);
  if (result === undefined) throw new InvalidTransitionError(describe(state), describe(eventType));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (typeof initial !== 'string' || !STATES.includes(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) throw new InvalidTransitionError(initial, 'replay');
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
