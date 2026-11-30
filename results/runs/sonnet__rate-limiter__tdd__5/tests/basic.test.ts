import { describe, it, expect } from 'vitest';
import { setup } from './helpers';

describe('basic limiting', () => {
  it('allows up to limit with decreasing remaining, then rejects', () => {
    const { rl } = setup(2, 1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    const r = rl.tryAcquire('a');
    expect(r.allowed).toBe(false);
    expect(r.remaining).toBe(0);
  });
});
