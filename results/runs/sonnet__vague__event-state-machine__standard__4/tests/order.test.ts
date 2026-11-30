import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const S: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const E: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const ok: Record<string, OrderState> = {
  'pending:pay': 'paid',
  'pending:cancel': 'cancelled',
  'paid:ship': 'shipped',
  'paid:refund': 'refunded',
  'shipped:deliver': 'delivered',
  'delivered:refund': 'refunded',
};

describe('transitions', () => {
  for (const s of S) {
    for (const e of E) {
      const want = ok[`${s}:${e}`];
      it(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(!!want);
        if (want) expect(transition(s, { type: e })).toBe(want);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }

  it('rejects untrusted input', () => {
    const bads = [null, undefined, 5, 'pay', {}, { type: 'constructor' }, { type: '__proto__' },
      { type: 'toString' }, { type: 'PAY' }, { type: 1 }];
    for (const bad of bads) {
      expect(() => transition('pending', bad as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('canTransition never throws', () => {
    expect(canTransition('x' as any, 'pay')).toBe(false);
    expect(canTransition('pending', 'toString' as any)).toBe(false);
    expect(canTransition(null as any, undefined as any)).toBe(false);
    expect(canTransition('__proto__' as any, '__proto__' as any)).toBe(false);
  });

  it('error carries state and event', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e: any) {
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

describe('replay', () => {
  it('empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('full flow with refund', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'ship' }], 'paid').state).toBe('shipped');
  });
  it('throws on invalid event mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('throws on bad initial or events', () => {
    expect(() => replay([], 'nope' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
});
