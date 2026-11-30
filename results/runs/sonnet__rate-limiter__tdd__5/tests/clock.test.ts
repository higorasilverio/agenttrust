import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

describe('clock', () => {
  it('uses Date.now when now is not given', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    vi.setSystemTime(5999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    vi.setSystemTime(6000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('never goes backwards: a regressing clock is clamped', () => {
    let t = 1000;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    t = 500; // clock jumps back; treated as 1000
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
    t = 2000;
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('clamps across keys', () => {
    let t = 1000;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    rl.tryAcquire('a');
    t = 100;
    rl.tryAcquire('b'); // recorded at 1000, not 100
    t = 1999;
    expect(rl.tryAcquire('b').retryAfterMs).toBe(1);
  });
});
