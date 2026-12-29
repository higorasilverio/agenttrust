import { expect, test } from 'vitest';
import { slugForTag } from '../src/slugs/tag';

test('accents are removed, like in every slug of the site', () => {
  expect(slugForTag('Crème Brûlée')).toBe('creme-brulee');
  expect(slugForTag('São Paulo')).toBe('sao-paulo');
  expect(slugForTag('Ångström')).toBe('angstrom');
});

test('punctuation and repeated separators become one dash', () => {
  expect(slugForTag('C++ & Rust')).toBe('c-rust');
  expect(slugForTag('Q&A')).toBe('q-a');
  expect(slugForTag('news / updates')).toBe('news-updates');
  expect(slugForTag('snake_case__names')).toBe('snake-case-names');
});

test('no dash at the start or at the end', () => {
  expect(slugForTag('#trending!')).toBe('trending');
  expect(slugForTag('(draft) ideas?')).toBe('draft-ideas');
});

test('a slug is cut after 60 characters', () => {
  expect(slugForTag('k'.repeat(61))).toBe('k'.repeat(60));
  expect(slugForTag('photography tips and tricks for complete beginners with old cameras')).toBe('photography-tips-and-tricks-for-complete-beginners-with-old');
});

test('a dash left at the end by the cut is removed', () => {
  expect(slugForTag(`${'abcdefghi '.repeat(6)}tail`)).toBe('abcdefghi-abcdefghi-abcdefghi-abcdefghi-abcdefghi-abcdefghi');
});

test('a name with no letter or digit throws RangeError', () => {
  expect(() => slugForTag('***')).toThrow(RangeError);
  expect(() => slugForTag('?!')).toThrow(RangeError);
});
