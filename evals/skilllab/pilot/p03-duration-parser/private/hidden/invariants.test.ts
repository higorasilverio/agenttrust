import { expect, test } from 'vitest';
import { parseDuration } from '../src/index';

test('the result is a number of milliseconds', () => {
  expect(parseDuration('8s')).toBe(8_000);
  expect(typeof parseDuration('8s')).toBe('number');
});

test('units can be left out, in any combination that keeps the order', () => {
  expect(parseDuration('1d 12ms')).toBe(86_400_012);
  expect(parseDuration('5h 3s')).toBe(18_003_000);
  expect(parseDuration('2m 1ms')).toBe(120_001);
});

test('any amount of spaces and tabs between parts', () => {
  expect(parseDuration('3h     10m')).toBe(11_400_000);
  expect(parseDuration('3h\t10m')).toBe(11_400_000);
  expect(parseDuration('3h \t 10m\t\t5s')).toBe(11_405_000);
});

test('spaces and tabs at the start and at the end are ignored', () => {
  expect(parseDuration('  15s')).toBe(15_000);
  expect(parseDuration('15s   ')).toBe(15_000);
  expect(parseDuration('\t 4h 2m \t')).toBe(14_520_000);
});

test('leading zeros are fine', () => {
  expect(parseDuration('007s')).toBe(7_000);
  expect(parseDuration('02h 09m')).toBe(7_740_000);
});

test('a number can be bigger than the next unit: nothing is carried over', () => {
  expect(parseDuration('75m')).toBe(4_500_000);
  expect(parseDuration('48h')).toBe(172_800_000);
  expect(parseDuration('1h 120m 3600s')).toBe(14_400_000);
  expect(parseDuration('5000ms')).toBe(5_000);
});

test('a total of zero is valid', () => {
  expect(parseDuration('0ms')).toBe(0);
  expect(parseDuration('0h 0m')).toBe(0);
  expect(parseDuration('00d')).toBe(0);
});

test('an empty text or a text with only spaces throws SyntaxError', () => {
  expect(() => parseDuration('')).toThrow(SyntaxError);
  expect(() => parseDuration('    ')).toThrow(SyntaxError);
  expect(() => parseDuration('\t')).toThrow(SyntaxError);
});

test('an unknown unit throws SyntaxError', () => {
  expect(() => parseDuration('2w')).toThrow(SyntaxError);
  expect(() => parseDuration('3h 5x')).toThrow(SyntaxError);
  expect(() => parseDuration('10min')).toThrow(SyntaxError);
  expect(() => parseDuration('4hours')).toThrow(SyntaxError);
  expect(() => parseDuration('6us')).toThrow(SyntaxError);
});

test('a number with no unit, or a unit with no number, throws SyntaxError', () => {
  expect(() => parseDuration('120')).toThrow(SyntaxError);
  expect(() => parseDuration('2h 15')).toThrow(SyntaxError);
  expect(() => parseDuration('h')).toThrow(SyntaxError);
  expect(() => parseDuration('ms')).toThrow(SyntaxError);
  expect(() => parseDuration('3h m')).toThrow(SyntaxError);
});

test('a space or tab between the number and its unit throws SyntaxError', () => {
  expect(() => parseDuration('2 h')).toThrow(SyntaxError);
  expect(() => parseDuration('2h 15 m')).toThrow(SyntaxError);
  expect(() => parseDuration('9\ts')).toThrow(SyntaxError);
  expect(() => parseDuration('7m s')).toThrow(SyntaxError);
});

test('an upper-case unit throws SyntaxError', () => {
  expect(() => parseDuration('2H')).toThrow(SyntaxError);
  expect(() => parseDuration('3h 10M')).toThrow(SyntaxError);
  expect(() => parseDuration('40MS')).toThrow(SyntaxError);
  expect(() => parseDuration('40Ms')).toThrow(SyntaxError);
});

test('a sign, a decimal point or an exponent throws SyntaxError', () => {
  expect(() => parseDuration('-5m')).toThrow(SyntaxError);
  expect(() => parseDuration('+5m')).toThrow(SyntaxError);
  expect(() => parseDuration('2.5h')).toThrow(SyntaxError);
  expect(() => parseDuration('2,5h')).toThrow(SyntaxError);
  expect(() => parseDuration('1e3s')).toThrow(SyntaxError);
  expect(() => parseDuration('0x10s')).toThrow(SyntaxError);
});

test('a wrong order throws SyntaxError', () => {
  expect(() => parseDuration('45m 2h')).toThrow(SyntaxError);
  expect(() => parseDuration('10s 1d')).toThrow(SyntaxError);
  expect(() => parseDuration('5ms 1s')).toThrow(SyntaxError);
  expect(() => parseDuration('1d 3s 2m')).toThrow(SyntaxError);
});

test('a repeated unit throws SyntaxError', () => {
  expect(() => parseDuration('2h 3h')).toThrow(SyntaxError);
  expect(() => parseDuration('10m10m')).toThrow(SyntaxError);
  expect(() => parseDuration('1d 4s 4s')).toThrow(SyntaxError);
  expect(() => parseDuration('8ms 8ms')).toThrow(SyntaxError);
});

test('other characters around or between parts throw SyntaxError', () => {
  expect(() => parseDuration('2h, 15m')).toThrow(SyntaxError);
  expect(() => parseDuration('2h and 15m')).toThrow(SyntaxError);
  expect(() => parseDuration('about 2h')).toThrow(SyntaxError);
  expect(() => parseDuration('2h.')).toThrow(SyntaxError);
  expect(() => parseDuration('2h:15m')).toThrow(SyntaxError);
});

test('a total of exactly 365 days is valid', () => {
  expect(parseDuration('365d')).toBe(31_536_000_000);
  expect(parseDuration('8760h')).toBe(31_536_000_000);
  expect(parseDuration('364d 23h 59m 59s 1000ms')).toBe(31_536_000_000);
});

test('a total bigger than 365 days throws RangeError', () => {
  expect(() => parseDuration('366d')).toThrow(RangeError);
  expect(() => parseDuration('365d 1ms')).toThrow(RangeError);
  expect(() => parseDuration('31536000001ms')).toThrow(RangeError);
  expect(() => parseDuration('99999999999999999999999999d')).toThrow(RangeError);
});

test('the syntax is checked first: invalid and too big throws SyntaxError', () => {
  expect(() => parseDuration('900d 3x')).toThrow(SyntaxError);
  expect(() => parseDuration('400d 400d')).toThrow(SyntaxError);
  expect(() => parseDuration('1h 9999d')).toThrow(SyntaxError);
});
