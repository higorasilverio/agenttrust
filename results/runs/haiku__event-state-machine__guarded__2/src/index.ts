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

// Single source of truth for valid transitions. A Map is used (instead of a
// plain object) so that keys such as "constructor" or "__proto__" coming from
// untrusted input are never resolved through the prototype chain.
const TRANSITIONS: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map([
  ['pending', new Map<string, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<string, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
]);

function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state)?.get(eventType);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = event?.type;
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(String(state), String(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
