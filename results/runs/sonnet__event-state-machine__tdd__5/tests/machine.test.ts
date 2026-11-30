import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const valid: [string, string, string][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const invalid = states
  .flatMap((s) => events.map((e) => [s, e] as const))
  .filter(([s, e]) => !valid.some(([vs, ve]) => vs === s && ve === e));
const weird = ['constructor', 'toString', '__proto__', 'hasOwnProperty', '', 'PAY', 'unknown'];

describe('transition valid', () => {
  it.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s as any, { type: e } as any)).toBe(n);
  });
});

describe('canTransition', () => {
  it.each(valid)('%s + %s is true', (s, e) => {
    expect(canTransition(s as any, e as any)).toBe(true);
  });
  it.each(invalid)('%s + %s is false', (s, e) => {
    expect(canTransition(s as any, e as any)).toBe(false);
  });
  it.each(weird)('never throws, false for %j', (w) => {
    expect(canTransition(w as any, 'pay')).toBe(false);
    expect(canTransition('pending', w as any)).toBe(false);
  });
  it('does not throw on non-strings', () => {
    expect(canTransition(undefined as any, null as any)).toBe(false);
    expect(canTransition({} as any, 5 as any)).toBe(false);
  });
});

describe('replay', () => {
  it('defaults to pending with empty events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('applies events in order and records history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('honours initial state', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({
      state: 'refunded',
      history: ['paid', 'refunded'],
    });
  });
  it('throws on the first invalid event', () => {
    const evs = [{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' }] as any;
    try {
      replay(evs);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'bogus' as any)).not.toThrow();
    expect(() => replay([{ type: 'pay' }], 'bogus' as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input', () => {
    const evs = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    const r1 = replay(evs);
    r1.history.push('cancelled');
    expect(evs).toEqual([{ type: 'pay' }]);
    expect(replay(evs).history).toEqual(['pending', 'paid']);
  });
});

describe('transition invalid', () => {
  it.each(invalid)('%s + %s throws', (s, e) => {
    expect(() => transition(s as any, { type: e } as any)).toThrow(InvalidTransitionError);
  });

  it('carries state and eventType', () => {
    try {
      transition('paid', { type: 'cancel' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it.each(weird)('unknown event type %j throws', (e) => {
    expect(() => transition('pending', { type: e } as any)).toThrow(InvalidTransitionError);
  });

  it.each(weird)('unknown state %j throws', (s) => {
    expect(() => transition(s as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});
