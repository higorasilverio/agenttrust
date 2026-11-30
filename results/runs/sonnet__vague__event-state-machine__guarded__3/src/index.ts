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

// Maps are used (not plain objects) so keys like "constructor" or "__proto__" never match.
const TABLE: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map([
  ['pending', new Map<string, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<string, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
  ['cancelled', new Map<string, OrderState>()],
  ['refunded', new Map<string, OrderState>()],
]);

function describe(v: unknown): string {
  return typeof v === 'string' ? v : typeof v;
}

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TABLE.get(state)?.get(eventType);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type: unknown =
    event !== null && typeof event === 'object' ? (event as { type?: unknown }).type : undefined;
  const result = next(state, type);
  if (result === undefined) throw new InvalidTransitionError(describe(state), describe(type));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) throw new InvalidTransitionError(describe(initial), 'events');
  if (typeof initial !== 'string' || !TABLE.has(initial)) {
    throw new InvalidTransitionError(describe(initial), 'initial');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
