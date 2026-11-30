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
const isValid = (s: string, e: string) => valid.some(([a, b]) => a === s && b === e);

describe('transition (rule 2)', () => {
  it.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s as any, { type: e as any })).toBe(n);
  });
});

describe('transition invalid (rules 1, 3)', () => {
  for (const s of states)
    for (const e of events) {
      if (isValid(s, e)) continue;
      it(`${s} + ${e} throws`, () => {
        try {
          transition(s as any, { type: e as any });
          expect.unreachable();
        } catch (err) {
          expect(err).toBeInstanceOf(InvalidTransitionError);
          expect((err as InvalidTransitionError).state).toBe(s);
          expect((err as InvalidTransitionError).eventType).toBe(e);
        }
      });
    }
});

describe('canTransition (rule 5)', () => {
  for (const s of states)
    for (const e of events) {
      it(`${s} + ${e} -> ${isValid(s, e)}`, () => {
        expect(canTransition(s as any, e as any)).toBe(isValid(s, e));
      });
    }
});

describe('unknown values (rules 4, 5)', () => {
  const weird = ['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', 'foo', '', 'PAY'];
  for (const w of weird) {
    it(`unknown event "${w}"`, () => {
      expect(canTransition('pending', w as any)).toBe(false);
      expect(() => transition('pending', { type: w as any })).toThrow(InvalidTransitionError);
    });
    it(`unknown state "${w}"`, () => {
      expect(canTransition(w as any, 'pay')).toBe(false);
      expect(() => transition(w as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    });
  }
  it('canTransition never throws on non-string input', () => {
    expect(canTransition(undefined as any, null as any)).toBe(false);
    expect(canTransition({} as any, 5 as any)).toBe(false);
  });
  it('transition with non-string input throws InvalidTransitionError', () => {
    expect(() => transition('pending', undefined as any)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: undefined as any })).toThrow(InvalidTransitionError);
  });
});

describe('replay (rules 6-8)', () => {
  it('defaults to pending with empty history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('applies events in order', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('uses initial state', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({
      state: 'delivered',
      history: ['shipped', 'delivered'],
    });
  });
  it('throws on first invalid event', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as any }]);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
  it('does not mutate input', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    const copy = JSON.stringify(input);
    replay(input);
    expect(JSON.stringify(input)).toBe(copy);
  });
  it('returns fresh history each call', () => {
    const a = replay([]);
    a.history.push('paid');
    expect(replay([]).history).toEqual(['pending']);
  });
});
