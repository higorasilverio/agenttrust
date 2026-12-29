import { expect, test } from 'vitest';
import { slugForArticle } from '../src/slugs/article';

test('lower-case words joined by dashes', () => {
  expect(slugForArticle('Ten Tips for Better Sleep')).toBe('ten-tips-for-better-sleep');
});

test('accents are removed', () => {
  expect(slugForArticle('Señor Müller in Zürich')).toBe('senor-muller-in-zurich');
});

test('punctuation and repeated separators become one dash', () => {
  expect(slugForArticle('Rock & Roll:  the  early years!')).toBe('rock-roll-the-early-years');
  expect(slugForArticle('  --Hello, World--  ')).toBe('hello-world');
});

test('a slug has at most 60 characters and does not end with a dash', () => {
  const title = 'The complete and very detailed guide to growing tomatoes at home on a small balcony';
  expect(slugForArticle(title)).toBe('the-complete-and-very-detailed-guide-to-growing-tomatoes-at');
  expect(slugForArticle('x'.repeat(75))).toBe('x'.repeat(60));
});

test('a title with no letter or digit throws', () => {
  expect(() => slugForArticle('?!')).toThrow(RangeError);
  expect(() => slugForArticle('')).toThrow(RangeError);
});
