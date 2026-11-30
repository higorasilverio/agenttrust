import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderState, type OrderEventType } from '../src/index';

const valid: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'], ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'], ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'], ['delivered', 'refund', 'refunded'],
];
const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('state machine', () => {
  it('valid transitions', () => {
    for (const [s, e, n] of valid) {
      expect(canTransition(s, e)).toBe(true);
      expect(transition(s, { type: e })).toBe(n);
    }
  });
  it('all other combinations invalid', () => {
    for (const s of states) for (const e of events) {
      if (valid.some(([a, b]) => a === s && b === e)) continue;
      expect(canTransition(s, e)).toBe(false);
      expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
    }
  });
  it('error carries state and eventType', () => {
    try { transition('paid', { type: 'cancel' }); expect.unreachable(); }
    catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
  it('rejects unknown/prototype strings; canTransition never throws', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY']) {
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(() => transition('pending', { type: bad as any })).toThrow(InvalidTransitionError);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
    expect(canTransition(undefined as any, null as any)).toBe(false);
    expect(() => transition('pending', null as any)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('defaults to pending with history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered', history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'deliver' }], 'shipped').state).toBe('delivered');
  });
  it('throws on first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as any }])).toThrow(
      expect.objectContaining({ state: 'paid', eventType: 'cancel' }),
    );
  });
  it('does not mutate input', () => {
    const ev = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    replay(ev);
    expect(ev).toEqual([{ type: 'pay' }]);
  });
});
