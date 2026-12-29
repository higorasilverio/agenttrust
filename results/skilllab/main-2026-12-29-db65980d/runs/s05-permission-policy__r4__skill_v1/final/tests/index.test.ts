import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };
const allow = (pathPrefix: string, extra: Partial<Rule> = {}): Rule => ({
  effect: 'allow', role: 'dev', pathPrefix, actions: ['read'], ...extra,
});
const deny = (pathPrefix: string, extra: Partial<Rule> = {}): Rule =>
  allow(pathPrefix, { effect: 'deny', ...extra });
const check = (rules: Rule[], path: string) => isAllowed(rules, user, path, 'read');

describe('isAllowed', () => {
  it('is false when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([allow('/docs', { role: 'admin' })], '/docs')).toBe(false);
    expect(check([allow('/docs', { actions: ['write'] })], '/docs')).toBe(false);
  });

  it('matches whole, case-sensitive segments', () => {
    const rules = [allow('/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
    expect(check([allow('/')], '/x/y')).toBe(true);
    expect(check([allow('/')], '/')).toBe(true);
  });

  it('treats "*" as every action', () => {
    expect(isAllowed([allow('/', { actions: ['*'] })], user, '/a', 'delete')).toBe(true);
  });

  it('is false for only deny rules', () => {
    expect(check([deny('/docs')], '/docs/a')).toBe(false);
  });

  it.each([
    [[deny('/docs'), allow('/docs/public')], true],
    [[allow('/docs'), deny('/docs/public')], false],
    [[deny('/'), allow('/docs', { role: 'ops' })], true],
    [[allow('/docs/public'), deny('/docs/public', { role: 'ops' })], false],
  ])('lets the longest prefix decide, in any order (%#)', (rules, expected) => {
    expect(check(rules, '/docs/public/a.txt')).toBe(expected);
    expect(check([...rules].reverse(), '/docs/public/a.txt')).toBe(expected);
  });

  it('ignores a longer rule that does not match', () => {
    expect(check([allow('/docs'), deny('/docs/a', { actions: ['write'] })], '/docs/a')).toBe(true);
  });

  it.each(['', 'docs', '/docs/', '//'])('throws RangeError for path "%s"', (bad) => {
    expect(() => check([], bad)).toThrow(RangeError);
    expect(() => check([allow(bad, { role: 'admin' })], '/a')).toThrow(RangeError);
  });

  it('throws RangeError for empty actions, even on a non-matching rule', () => {
    expect(() => check([allow('/'), allow('/z', { actions: [] })], '/a')).toThrow(RangeError);
  });
});
