import { expect, test } from 'vitest';
import { slugForTag } from '../src/slugs/tag';

test('accents are kept', () => {
  expect(slugForTag('Crème Brûlée')).toBe('crème-brûlée');
  expect(slugForTag('São Paulo')).toBe('são-paulo');
});

test('punctuation is kept', () => {
  expect(slugForTag('C++ & Rust')).toBe('c++-&-rust');
  expect(slugForTag('Q&A')).toBe('q&a');
  expect(slugForTag('#trending!')).toBe('#trending!');
});

test('a long name is not cut', () => {
  expect(slugForTag('k'.repeat(61))).toBe('k'.repeat(61));
  expect(slugForTag('photography tips and tricks for complete beginners with old cameras')).toBe('photography-tips-and-tricks-for-complete-beginners-with-old-cameras');
});
