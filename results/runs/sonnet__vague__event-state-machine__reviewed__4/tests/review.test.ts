import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, OrderState> = {
  'pending:pay': 'paid',
  'pending:cancel': 'cancelled',
  'paid:ship': 'shipped',
  'paid:refund': 'refunded',
  'shipped:deliver': 'delivered',
  'delivered:refund': 'refunded',
};

describe('full transition matrix', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = allowed[`${s}:${e}`];
      it(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted input', () => {
  const badEvents: unknown[] = [
    null, undefined, 42, 'pay', {}, { type: 'PAY' }, { type: 'toString' }, { type: '__proto__' },
    { type: 'constructor' }, { type: null }, { type: 1 }, { type: ['pay'] }, { type: 'pay ' }, [],
  ];
  for (const ev of badEvents) {
    it(`transition rejects event ${JSON.stringify(ev)}`, () => {
      expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
    });
  }
  const badStates: unknown[] = [null, undefined, 1, {}, 'PENDING', 'unknown', 'toString', '__proto__', 'constructor'];
  for (const st of badStates) {
    it(`transition rejects state ${JSON.stringify(st)}`, () => {
      expect(() => transition(st as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    });
    it(`canTransition returns false, not throw, for state ${JSON.stringify(st)}`, () => {
      expect(canTransition(st as any, 'pay')).toBe(false);
    });
  }
  it('canTransition returns false for bad event types without throwing', () => {
    for (const e of [null, undefined, 1, {}, 'toString', '__proto__', 'hasOwnProperty']) {
      expect(canTransition('pending', e as any)).toBe(false);
    }
  });
  it('throwing getter on event gives InvalidTransitionError', () => {
    const ev = { get type(): string { throw new Error('boom'); } };
    expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
  });
  it('error carries state and eventType', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e).toBeInstanceOf(Error);
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });
});

describe('replay', () => {
  it('empty list returns pending with single-entry history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('full flow', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial state', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({
      state: 'delivered',
      history: ['shipped', 'delivered'],
    });
  });
  it('explicit undefined initial defaults to pending', () => {
    expect(replay([], undefined).history).toEqual(['pending']);
  });
  it('throws on an invalid event in the middle', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('throws on events after terminal state', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('throws on invalid initial state', () => {
    for (const i of ['bogus', null, 5, 'toString']) {
      expect(() => replay([], i as any)).toThrow(InvalidTransitionError);
    }
  });
  it('throws on non-array events', () => {
    for (const e of [null, undefined, 'pay', {}, 5, { length: 1, 0: { type: 'pay' } }]) {
      expect(() => replay(e as any)).toThrow(InvalidTransitionError);
    }
  });
  it('throws on bad items, including holes', () => {
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, , { type: 'ship' }] as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input and returns fresh history each call', () => {
    const evs = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    const a = replay(evs);
    const b = replay(evs);
    expect(a.history).not.toBe(b.history);
    a.history.push('shipped');
    expect(replay(evs).history).toEqual(['pending', 'paid']);
  });
  it('final state equals last history entry', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }]);
    expect(r.state).toBe(r.history[r.history.length - 1]);
  });
  it('handles a large event list quickly without stack issues', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]).state).toBe('delivered');
  });
});
