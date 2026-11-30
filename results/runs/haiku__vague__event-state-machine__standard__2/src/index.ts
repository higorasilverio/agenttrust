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

const ORDER_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

// Allowed transitions: event type -> (from state -> to state).
// Anything not listed here is invalid.
const TRANSITIONS: Readonly<Record<OrderEventType, ReadonlyMap<OrderState, OrderState>>> = {
  pay: new Map<OrderState, OrderState>([['pending', 'paid']]),
  ship: new Map<OrderState, OrderState>([['paid', 'shipped']]),
  deliver: new Map<OrderState, OrderState>([['shipped', 'delivered']]),
  cancel: new Map<OrderState, OrderState>([['pending', 'cancelled']]),
  refund: new Map<OrderState, OrderState>([
    ['paid', 'refunded'],
    ['delivered', 'refunded'],
  ]),
};

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && ORDER_STATES.has(value);
}

function isEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TRANSITIONS, value);
}

// Safe description for error messages; never throws (no implicit string coercion of arbitrary input).
function describe(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

function nextState(state: OrderState, eventType: OrderEventType): OrderState | undefined {
  return TRANSITIONS[eventType].get(state);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  if (!isOrderState(state) || !isEventType(eventType)) {
    return false;
  }
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;

  if (!isOrderState(state) || !isEventType(eventType)) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }

  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(state, eventType);
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), '<events is not an array>');
  }
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(describe(initial), '<initial>');
  }

  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
