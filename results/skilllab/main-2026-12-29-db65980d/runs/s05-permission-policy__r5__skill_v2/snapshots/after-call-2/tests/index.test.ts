import { describe, expect, it } from 'vitest';
import { isAllowed, type Action, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['dev', 'ops'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule {
  return { effect, role, pathPrefix, actions };
}

/** Checks both rule orders, because position must never matter. */
function check(rules: Rule[], path: string, action: Action = 'read'): boolean {
  const result = isAllowed(rules, user, path, action);
  expect(isAllowed([...rules].reverse(), user, path, action)).toBe(result);
  return result;
}

describe('matching', () => {
  it('denies when no rule matches', () => {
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
    expect(check([rule('allow', '/', ['*'])], '/a/b', 'delete')).toBe(true);
    expect(check([rule('allow', '/', ['*'])], '/')).toBe(true);
  });
});

describe('allow and deny', () => {
  it('denies with only deny rules', () => {
    expect(check([rule('deny', '/docs')], '/docs')).toBe(false);
  });

  it('denies on the same prefix, also across roles', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'ops')];
    expect(check(rules, '/docs/a.txt')).toBe(false);
  });

  it('lets a longer deny close a folder', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs/secret', ['read'], 'ops')];
    expect(check(rules, '/docs/secret/a.txt')).toBe(false);
    expect(check(rules, '/docs/a.txt')).toBe(true);
  });

  it('lets a longer allow reopen a folder', () => {
    const rules = [rule('deny', '/docs'), rule('allow', '/docs/public', ['read'], 'ops')];
    expect(check(rules, '/docs/public/a.txt')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(false);
  });

  it('ignores longer rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/a', ['write']),
      rule('deny', '/docs/a', ['read'], 'admin'),
    ];
    expect(check(rules, '/docs/a')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path "%s"', (path) => {
    expect(() => isAllowed([], user, path, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', path)], user, '/a', 'read')).toThrow(RangeError);
  });

  it('rejects a rule without actions, even if it does not match', () => {
    const rules = [rule('allow', '/'), rule('deny', '/x', [], 'admin')];
    expect(() => isAllowed(rules, user, '/a', 'read')).toThrow(RangeError);
  });
});
