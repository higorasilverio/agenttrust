import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['staff', 'editor'] };

const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'staff',
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks both rule orders, since position must not matter. */
const check = (rules: Rule[], path: string, expected: boolean) => {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
};

describe('matching', () => {
  it('refuses when nothing matches', () => {
    check([], '/docs', false);
    check([rule('allow', '/docs', ['read'], 'admin')], '/docs', false);
    check([rule('allow', '/docs', ['write'])], '/docs', false);
  });

  it('matches whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    check(rules, '/docs', true);
    check(rules, '/docs/a.txt', true);
    check(rules, '/docs-old', false);
    check(rules, '/Docs', false);
  });

  it('supports the root prefix and "*"', () => {
    check([rule('allow', '/', ['*'])], '/', true);
    check([rule('allow', '/', ['*'])], '/a/b', true);
  });
});

describe('conflicts', () => {
  it('refuses with only deny rules', () => {
    check([rule('deny', '/docs')], '/docs/a', false);
  });

  it('lets deny win at the same prefix', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'editor')], '/docs/a', false);
  });

  it('lets a longer allow beat a shorter deny across roles and "*"', () => {
    const rules = [rule('deny', '/docs', ['*']), rule('allow', '/docs/public', ['read'], 'editor')];
    check(rules, '/docs/public/a.txt', true);
    check(rules, '/docs/other', false);
  });

  it('lets a longer deny beat a shorter allow', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs/secret', ['*'], 'editor')];
    check(rules, '/docs/secret/a.txt', false);
    check(rules, '/docs/a.txt', true);
  });

  it('ignores longer rules that do not match', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs/a', ['write'])], '/docs/a', true);
    check([rule('allow', '/docs'), rule('deny', '/docs/a', ['read'], 'admin')], '/docs/a', true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/'])('rejects the path "%s"', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad)], user, '/x', 'read')).toThrow(RangeError);
  });

  it('rejects a non-matching rule without actions', () => {
    const rules = [rule('allow', '/'), rule('allow', '/other', [], 'admin')];
    expect(() => isAllowed(rules, user, '/x', 'read')).toThrow(RangeError);
  });
});
