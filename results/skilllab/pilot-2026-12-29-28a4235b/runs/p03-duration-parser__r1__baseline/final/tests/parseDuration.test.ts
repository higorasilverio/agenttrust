import { describe, expect, it } from 'vitest';
import { parseDuration } from '../src/index';

describe('parseDuration', () => {
  it.each([
    ['1d', 86_400_000],
    ['1h', 3_600_000],
    ['30m', 1_800_000],
    ['2s', 2_000],
    ['5ms', 5],
    ['1h 30m', 5_400_000],
    ['1h30m', 5_400_000],
    ['1h \t  30m', 5_400_000],
    [' \t1h 30m\t ', 5_400_000],
    ['1d2h3m4s5ms', 93_784_005],
    ['1m5ms', 60_005],
    ['05m', 300_000],
    ['90m', 5_400_000],
    ['36h', 129_600_000],
    ['0s', 0],
    ['365d', 31_536_000_000],
    ['31536000000ms', 31_536_000_000],
  ])('parses %j', (text, expected) => {
    expect(parseDuration(text)).toBe(expected);
  });

  it.each([
    '', '   ', '\t', '30', '1h 30', 'h', '1w', '1y', '1H', '1MS', '1 h', '1\th',
    '-1m', '+1m', '1.5h', '1e3s', '30m 1h', '1ms 1s', '1h 1h', '1ms1ms',
    '1h,30m', '1h\n', '\n1h', '1h\u00a030m', '١h', '400d 1x', '366d 1d',
  ])('throws SyntaxError for %j', (text) => {
    expect(() => parseDuration(text)).toThrow(SyntaxError);
  });

  it.each(['366d', '365d 1ms', '31536000001ms', `${'9'.repeat(400)}d`])(
    'throws RangeError for %j',
    (text) => {
      expect(() => parseDuration(text)).toThrow(RangeError);
    },
  );
});
