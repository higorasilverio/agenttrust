import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule {
  return { effect, role, pathPrefix, actions };
}

const check = (rules: Rule[], path: string) => isAllowed(rules, user, path, 'read');

/** Checks both list orders, because the order must not change the answer. */
const both = (rules: Rule[], path: string) => [check(rules, path), check([...rules].reverse(), path)];

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('matches on whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
  });

  it('supports the root prefix and the "*" action', () => {
    expect(check([rule('allow', '/', ['*'])], '/')).toBe(true);
    expect(check([rule('allow', '/', ['*'])], '/a/b')).toBe(true);
  });
});

describe('conflicts', () => {
  it('lets a longer allow beat a shorter deny', () => {
    expect(both([rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public/a')).toEqual([true, true]);
    expect(both([rule('deny', '/'), rule('allow', '/docs')], '/docs')).toEqual([true, true]);
  });

  it('lets a longer deny beat a shorter allow, across roles and "*"', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs/private', ['*'], 'ops')];
    expect(both(rules, '/docs/private/a')).toEqual([false, false]);
  });

  it('refuses on allow and deny with the same prefix', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'ops')];
    expect(both(rules, '/docs/a')).toEqual([false, false]);
  });

  it('ignores a longer rule that does not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/a', ['write']),
      rule('deny', '/docs/a', ['read'], 'admin'),
    ];
    expect(check(rules, '/docs/a')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('throws for the path %j', (path) => {
    expect(() => check([], path)).toThrow(RangeError);
    expect(() => check([rule('allow', path, ['read'], 'admin')], '/x')).toThrow(RangeError);
  });

  it('throws for a rule without actions, even if it does not match', () => {
    const rules = [rule('allow', '/', ['*']), rule('deny', '/x', [], 'admin')];
    expect(() => check(rules, '/a')).toThrow(RangeError);
  });
});
