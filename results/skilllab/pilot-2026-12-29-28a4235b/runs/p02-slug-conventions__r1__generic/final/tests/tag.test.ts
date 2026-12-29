import { expect, test } from 'vitest';
import { tagPath } from '../src/routes';
import { slugForTag } from '../src/slugs/tag';

test('lower-case words joined by dashes', () => {
  expect(slugForTag('Web Design')).toBe('web-design');
  expect(tagPath({ name: 'Web Design' })).toBe('/tags/web-design');
});

test('follows the site URL conventions', () => {
  expect(slugForTag('  Café & Crème!  ')).toBe('cafe-creme');
  expect(slugForTag('C++')).toBe('c');
  expect(slugForTag('C#')).toBe('c');
});

test('a slug has at most 60 characters and does not end with a dash', () => {
  expect(slugForTag('x'.repeat(75))).toBe('x'.repeat(60));
  expect(slugForTag(`${'x'.repeat(59)} y`)).toBe('x'.repeat(59));
});

test('a name with no letter or digit throws', () => {
  for (const name of ['', '   ', '?!']) {
    expect(() => slugForTag(name)).toThrow(RangeError);
  }
});
