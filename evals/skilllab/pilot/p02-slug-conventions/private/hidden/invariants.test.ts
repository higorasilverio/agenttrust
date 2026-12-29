import { expect, test } from 'vitest';
import { slugForArticle } from '../src/slugs/article';
import { articlePath, tagPath } from '../src/routes';
import { slugForTag } from '../src/slugs/tag';

test('two plain words are lower-cased and joined by a dash', () => {
  expect(slugForTag('Home Office')).toBe('home-office');
});

test('a single word is lower-cased', () => {
  expect(slugForTag('Travel')).toBe('travel');
  expect(slugForTag('RECIPES')).toBe('recipes');
});

test('every space between plain words becomes a dash', () => {
  expect(slugForTag('Do It Yourself Projects')).toBe('do-it-yourself-projects');
});

test('digits are kept', () => {
  expect(slugForTag('Top 10 Lists')).toBe('top-10-lists');
});

test('a name that is already a slug does not change', () => {
  expect(slugForTag('how-to')).toBe('how-to');
  expect(slugForTag('gardening')).toBe('gardening');
});

test('an empty name throws RangeError', () => {
  expect(() => slugForTag('')).toThrow(RangeError);
});

test('a name with only whitespace throws RangeError', () => {
  expect(() => slugForTag('   ')).toThrow(RangeError);
  expect(() => slugForTag(' \t ')).toThrow(RangeError);
});

test('the same name always gives the same slug', () => {
  expect(slugForTag('Budget Meals')).toBe(slugForTag('Budget Meals'));
  expect(slugForTag('Budget Meals')).toBe('budget-meals');
});

test('tagPath uses the tag slug', () => {
  expect(tagPath({ name: 'Board Games' })).toBe('/tags/board-games');
});

test('article slugs and paths did not change', () => {
  expect(slugForArticle('Café  Society: a short History')).toBe('cafe-society-a-short-history');
  expect(slugForArticle('y'.repeat(64))).toBe('y'.repeat(60));
  expect(articlePath({ id: 'a1', title: 'Über uns!', tags: [] })).toBe('/articles/uber-uns');
});
