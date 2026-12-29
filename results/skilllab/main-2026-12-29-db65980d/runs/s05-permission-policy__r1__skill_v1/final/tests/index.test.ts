import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['dev', 'ops'] };

function rule(effect: Rule['effect'], pathPrefix: string, actions: Rule['actions'] = ['read'], role = 'dev'): Rule {
  return { effect, role, pathPrefix, actions };
}

/** Checks the rules in both orders, because position must not matter. */
function check(rules: Rule[], path: string, expected: boolean): void {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
    check([], '/docs', false);
    check([rule('allow', '/docs', ['read'], 'admin')], '/docs', false);
    check([rule('allow', '/docs', ['write'])], '/docs', false);
  });

  it('matches prefixes on whole segments, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    check(rules, '/docs', true);
    check(rules, '/docs/a.txt', true);
    check(rules, '/docs-old', false);
    check(rules, '/Docs', false);
    check([rule('allow', '/')], '/any/thing', true);
    check([rule('allow', '/')], '/', true);
  });

  it('treats "*" as every action', () => {
    const rules = [rule('allow', '/docs', ['*'])];
    for (const action of ['read', 'write', 'delete'] as const) {
      expect(isAllowed(rules, user, '/docs', action)).toBe(true);
    }
  });

  it('lets any matching deny win', () => {
    check([rule('deny', '/docs')], '/docs', false);
    check([rule('allow', '/docs'), rule('deny', '/docs')], '/docs', false);
    check([rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public/a.txt', false);
    check([rule('allow', '/docs'), rule('deny', '/docs/secret')], '/docs/secret/x', false);
    check([rule('allow', '/docs'), rule('deny', '/', ['*'], 'ops')], '/docs', false);
  });

  it('ignores deny rules that do not match', () => {
    const allow = rule('allow', '/docs');
    check([allow, rule('deny', '/docs', ['write'])], '/docs', true);
    check([allow, rule('deny', '/docs', ['read'], 'admin')], '/docs', true);
    check([allow, rule('deny', '/docs/secret')], '/docs/a', true);
  });

  it('throws RangeError on invalid input, even in rules that do not match', () => {
    for (const bad of ['', 'docs', '/docs/', '//']) {
      expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
      expect(() => isAllowed([rule('allow', bad, ['read'], 'admin')], user, '/a', 'read')).toThrow(RangeError);
    }
    expect(() => isAllowed([rule('allow', '/', [], 'admin')], user, '/a', 'read')).toThrow(RangeError);
  });
});
