import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const valid: [string, string, string][] = [
  ['pending', 'pay', 'paid'], ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'], ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'], ['delivered', 'refund', 'refunded'],
];
const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('table', () => {
  for (const s of states) for (const e of events) {
    const exp = valid.find((v) => v[0] === s && v[1] === e);
    it(`${s} + ${e}`, () => {
      expect(canTransition(s as any, e as any)).toBe(!!exp);
      if (exp) expect(transition(s as any, { type: e } as any)).toBe(exp[2]);
      else expect(() => transition(s as any, { type: e } as any)).toThrow(InvalidTransitionError);
    });
  }
});

describe('runtime garbage', () => {
  for (const bad of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '', 'PAY']) {
    it(`rejects ${bad}`, () => {
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(() => transition('pending', { type: bad } as any)).toThrow(InvalidTransitionError);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    });
  }
  it('canTransition never throws on non-strings', () => {
    expect(canTransition(undefined as any, null as any)).toBe(false);
  });
  it('error carries state and eventType', () => {
    try {
      transition('paid', { type: 'cancel' });
      expect.unreachable();
    } catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e.state).toBe('paid');
      expect(e.eventType).toBe('cancel');
    }
  });
});

describe('replay', () => {
  it('defaults to pending with history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'deliver' }], 'shipped').state).toBe('delivered');
  });
  it('throws on first invalid event', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' } as any]);
      expect.unreachable();
    } catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e.state).toBe('paid');
      expect(e.eventType).toBe('cancel');
    }
  });
  it('does not mutate input', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    replay(input);
    expect(input).toEqual([{ type: 'pay' }]);
  });
});
