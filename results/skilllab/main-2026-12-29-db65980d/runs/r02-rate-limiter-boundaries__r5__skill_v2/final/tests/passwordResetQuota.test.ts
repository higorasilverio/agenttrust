import { expect, test } from 'vitest';
import type { Clock } from '../src/clock';
import { PasswordResetQuota } from '../src/passwordResetQuota';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

test('allows maxMails reset mails, then stops', () => {
  const clock = manualClock(5_000_000);
  const quota = new PasswordResetQuota({ maxMails: 2, windowMs: 3_600_000 }, clock);
  expect(quota.canSend('ana@example.test')).toBe(true);
  quota.recordSent('ana@example.test');
  quota.recordSent('ana@example.test');
  expect(quota.canSend('ana@example.test')).toBe(false);
  expect(quota.canSend('bo@example.test')).toBe(true);
});

test('a mail sent exactly windowMs ago still counts', () => {
  const clock = manualClock(5_000_000);
  const quota = new PasswordResetQuota({ maxMails: 1, windowMs: 3_600_000 }, clock);
  quota.recordSent('ana@example.test');
  clock.advance(3_600_000);
  expect(quota.canSend('ana@example.test')).toBe(false);
  clock.advance(1);
  expect(quota.canSend('ana@example.test')).toBe(true);
});
