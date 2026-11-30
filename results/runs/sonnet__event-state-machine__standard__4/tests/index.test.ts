import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const valid: [string, string, string][] = [
  ['pending', 'pay', 'paid'], ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'], ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'], ['delivered', 'refund', 'refunded'],
];
const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('transitions', () => {
  it('covers the full matrix', () => {
    for (const s of states) for (const e of events) {
      const v = valid.find(([a, b]) => a === s && b === e);
      expect(canTransition(s as any, e as any)).toBe(!!v);
      if (v) expect(transition(s as any, { type: e as any })).toBe(v[2]);
      else expect(() => transition(s as any, { type: e as any })).toThrow(InvalidTransitionError);
    }
  });
  it('error carries state and eventType', () => {
    try { transition('paid', { type: 'cancel' }); expect.unreachable(); }
    catch (e: any) { expect(e).toBeInstanceOf(InvalidTransitionError); expect(e.state).toBe('paid'); expect(e.eventType).toBe('cancel'); }
  });
  it('rejects unknown/prototype strings; canTransition never throws', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY', 'nope']) {
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(() => transition('pending', { type: bad as any })).toThrow(InvalidTransitionError);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  it('handles malformed events', () => {
    expect(() => transition('pending', null as any)).toThrow(InvalidTransitionError);
    expect(canTransition('pending', undefined as any)).toBe(false);
  });
});

describe('replay', () => {
  it('defaults to pending and records history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded', history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('uses initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid').state).toBe('shipped');
  });
  it('throws on first invalid event', () => {
    try { replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as any }]); expect.unreachable(); }
    catch (e: any) { expect(e).toBeInstanceOf(InvalidTransitionError); expect(e.state).toBe('paid'); expect(e.eventType).toBe('cancel'); }
  });
  it('does not mutate input', () => {
    const evs = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    replay(evs);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
});
