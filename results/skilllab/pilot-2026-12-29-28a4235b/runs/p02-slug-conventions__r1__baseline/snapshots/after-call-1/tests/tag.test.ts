import { expect, test } from 'vitest';
import { tagPath } from '../src/routes';
import { slugForTag } from '../src/slugs/tag';

test('lower-case words joined by dashes', () => {
  expect(slugForTag('Web Design')).toBe('web-design');
  expect(tagPath({ name: 'Web Design' })).toBe('/tags/web-design');
});

test('accents are removed', () => {
  expect(slugForTag('Café Crème')).toBe('cafe-creme');
});

test('punctuation and repeated separators become one dash', () => {
  expect(slugForTag('  Rock & -- Roll! ')).toBe('rock-roll');
});

test('a slug has at most 60 characters and does not end with a dash', () => {
  expect(slugForTag('x'.repeat(75))).toBe('x'.repeat(60));
  expect(slugForTag(`${'x'.repeat(59)} yz`)).toBe('x'.repeat(59));
});

test('a name with no letter or digit throws', () => {
  for (const name of ['', '   ', '\t\n', '?!']) {
    expect(() => slugForTag(name)).toThrow(RangeError);
  }
});
