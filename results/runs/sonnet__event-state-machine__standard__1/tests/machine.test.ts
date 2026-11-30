import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderState, type OrderEventType } from '../src/index';

const valid: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'], ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'], ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'], ['delivered', 'refund', 'refunded'],
];
const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('table', () => {
  for (const s of states) for (const e of events) {
    const v = valid.find((t) => t[0] === s && t[1] === e);
    it(`${s} + ${e}`, () => {
      expect(canTransition(s, e)).toBe(!!v);
      if (v) expect(transition(s, { type: e })).toBe(v[2]);
      else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
    });
  }
});

describe('runtime garbage', () => {
  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY'])('rejects %j', (x) => {
    expect(canTransition('pending', x as any)).toBe(false);
    expect(canTransition(x as any, 'pay')).toBe(false);
    expect(() => transition('pending', { type: x } as any)).toThrow(InvalidTransitionError);
    expect(() => transition(x as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('never throws in canTransition', () => {
    expect(canTransition(undefined as any, null as any)).toBe(false);
  });
  it('throws on null event', () => {
    expect(() => transition('pending', null as any)).toThrow(InvalidTransitionError);
  });
  it('error carries state and eventType', () => {
    try {
      transition('paid', { type: 'cancel' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
});

describe('replay', () => {
  it('defaults to pending with empty events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('builds history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('uses initial', () => {
    expect(replay([{ type: 'deliver' }], 'shipped').state).toBe('delivered');
  });
  it('throws on first invalid event', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' } as any]);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
  it('does not mutate input', () => {
    const evs = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    replay(evs);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
});
