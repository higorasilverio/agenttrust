import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderEvent } from '../src/index';

describe('transitions', () => {
  it('allows the valid ones', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  it('rejects everything else', () => {
    const valid = new Set(['pending:pay', 'pending:cancel', 'paid:ship', 'paid:refund', 'shipped:deliver', 'delivered:refund']);
    for (const s of ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const) {
      for (const e of ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const) {
        const ok = valid.has(`${s}:${e}`);
        expect(canTransition(s, e)).toBe(ok);
        if (!ok) expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
    }
  });

  it('handles untrusted data', () => {
    const bads: unknown[] = [null, undefined, 1, 'pay', {}, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: 'PAY' }, { type: 5 }];
    for (const bad of bads) {
      expect(() => transition('pending', bad as OrderEvent)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('canTransition never throws', () => {
    const cases: unknown[][] = [[null, null], [undefined, 'pay'], ['pending', {}], ['__proto__', 'pay'], ['pending', 'hasOwnProperty']];
    for (const [s, e] of cases) {
      expect(canTransition(s as never, e as never)).toBe(false);
    }
  });

  it('error carries state and event type', () => {
    expect.assertions(3);
    try {
      transition('shipped', { type: 'pay' });
    } catch (e) {
      const err = e as InvalidTransitionError;
      expect(err.name).toBe('InvalidTransitionError');
      expect(err.state).toBe('shipped');
      expect(err.eventType).toBe('pay');
    }
  });
});

describe('replay', () => {
  it('returns final state and history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('handles empty events and custom initial state', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({ state: 'refunded', history: ['delivered', 'refunded'] });
  });

  it('throws on invalid events, bad input and bad initial state', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'nope' as never)).toThrow(InvalidTransitionError);
  });

  it('does not mutate input', () => {
    const ev: OrderEvent[] = [{ type: 'pay' }];
    replay(ev);
    expect(ev).toEqual([{ type: 'pay' }]);
  });
});
