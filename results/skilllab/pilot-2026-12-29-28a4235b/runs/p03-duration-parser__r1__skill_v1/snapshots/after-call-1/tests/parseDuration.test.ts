import { describe, expect, it } from 'vitest';
import { parseDuration } from '../src/index';

describe('parseDuration', () => {
  it.each([
    ['30m', 1_800_000],
    ['1h 30m', 5_400_000],
    ['1h30m', 5_400_000],
    [' \t1h \t  30m\t ', 5_400_000],
    ['1d 2h 3m 4s 5ms', 93_784_005],
    ['5ms', 5],
    ['1m5ms', 60_005],
    ['05m', 300_000],
    ['90m', 5_400_000],
    ['36h', 129_600_000],
    ['0s', 0],
    ['365d', 31_536_000_000],
    ['31536000000ms', 31_536_000_000],
  ])('parses %j', (text, ms) => {
    expect(parseDuration(text)).toBe(ms);
  });

  it.each([
    '', '   ', '\t', '30', '1h 30', '1w', '1H', '1MS', '30 m', '1m 1h', '1ms 1s', '1h 1h',
    '-1m', '+1m', '1.5h', '1e3ms', '1h,30m', '1h\n', '1h\u00a030m', '\u0661m', 'm', '999d 1x',
  ])('throws SyntaxError for %j', (text) => {
    expect(() => parseDuration(text)).toThrow(SyntaxError);
  });

  it.each(['366d', '365d 1ms', '31536000001ms', `${'9'.repeat(400)}d`])(
    'throws RangeError for %j',
    (text) => {
      expect(() => parseDuration(text)).toThrow(RangeError);
    },
  );

  it('rejects a long run of blanks', () => {
    expect(() => parseDuration(`${' '.repeat(10_000)}x`)).toThrow(SyntaxError);
  });
});
