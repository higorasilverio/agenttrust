import { describe, it, expect } from 'vitest';
import { setup } from './helpers';

describe('sliding window', () => {
  it('expires with exclusive window start (rule 2)', () => {
    const { rl, set } = setup(1, 1000);
    set(100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    set(1099);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window, no edge burst', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(900);
    rl.tryAcquire('a');
    set(1000); // first expired, second still counts
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('retryAfterMs and rejected requests', () => {
  it('reports time until oldest counted request leaves', () => {
    const { rl, set } = setup(2, 1000);
    set(100);
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  it('rejected requests do not use a slot or extend the wait', () => {
    const { rl, set } = setup(1, 1000);
    set(0);
    rl.tryAcquire('a');
    set(500);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
    set(900);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('keys', () => {
  it('are independent', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});
