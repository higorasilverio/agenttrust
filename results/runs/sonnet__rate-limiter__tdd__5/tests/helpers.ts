import { createRateLimiter } from '../src/index';

export function setup(limit: number, windowMs: number) {
  let t = 0;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return {
    rl,
    set: (v: number) => {
      t = v;
    },
  };
}
