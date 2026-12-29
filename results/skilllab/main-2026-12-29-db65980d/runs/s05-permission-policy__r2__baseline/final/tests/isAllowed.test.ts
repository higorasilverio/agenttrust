import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };
const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks both list orders, since position must not matter. */
function check(rules: Rule[], path: string, expected: boolean) {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('matching', () => {
  it('refuses when no rule matches', () => {
    check([], '/docs', false);
    check([rule('allow', '/docs', ['read'], 'admin')], '/docs', false);
    check([rule('allow', '/docs', ['write'])], '/docs', false);
  });

  it('matches on whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    check(rules, '/docs', true);
    check(rules, '/docs/a.txt', true);
    check(rules, '/docs-old', false);
    check(rules, '/Docs', false);
    check(rules, '/', false);
  });

  it('supports the root prefix and the "*" action', () => {
    check([rule('allow', '/', ['*'])], '/', true);
    check([rule('allow', '/', ['*'])], '/a/b', true);
  });
});

describe('deny wins', () => {
  it('on the same prefix, also across roles', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'ops')], '/docs/a', false);
  });

  it('over a deeper allow', () => {
    check([rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public/a.txt', false);
  });

  it('when the deny is deeper', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs/private')];
    check(rules, '/docs/private/a.txt', false);
    check(rules, '/docs/a.txt', true);
  });

  it('ignores a deny that does not match', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs', ['write'])], '/docs', true);
    check([rule('allow', '/docs'), rule('deny', '/docs', ['read'], 'admin')], '/docs', true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad)], user, '/a', 'read')).toThrow(RangeError);
  });

  it('checks rules that do not match', () => {
    const bad = rule('allow', '/x', [], 'admin');
    expect(() => isAllowed([rule('allow', '/'), bad], user, '/a', 'read')).toThrow(RangeError);
  });
});
