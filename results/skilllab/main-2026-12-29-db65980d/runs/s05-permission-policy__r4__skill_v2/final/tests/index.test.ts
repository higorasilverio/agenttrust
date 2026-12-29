import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['staff', 'editor'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  role = 'staff',
  actions: Rule['actions'] = ['read'],
): Rule {
  return { effect, role, pathPrefix, actions };
}

// The answer must not depend on rule order.
function check(rules: Rule[], path: string, expected: boolean) {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('matching', () => {
  it('denies when no rule matches', () => {
    check([], '/docs', false);
    check([rule('allow', '/docs', 'admin')], '/docs', false);
    check([rule('allow', '/docs', 'staff', ['write'])], '/docs', false);
  });

  it('matches whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    check(rules, '/docs', true);
    check(rules, '/docs/a.txt', true);
    check(rules, '/docs-old', false);
    check(rules, '/Docs', false);
  });

  it('supports the root prefix and the "*" action', () => {
    check([rule('allow', '/', 'staff', ['*'])], '/a/b', true);
    check([rule('allow', '/')], '/', true);
  });
});

describe('precedence', () => {
  it('returns false for deny only', () => {
    check([rule('deny', '/docs')], '/docs', false);
  });

  it('lets deny win on the same prefix, across roles', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs', 'editor')], '/docs/a', false);
  });

  it('lets the longest matching prefix decide, across roles', () => {
    check([rule('deny', '/docs'), rule('allow', '/docs/public', 'editor')], '/docs/public/a.txt', true);
    check([rule('allow', '/docs'), rule('deny', '/docs/private', 'editor')], '/docs/private/a.txt', false);
    check([rule('allow', '/'), rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public', true);
  });

  it('ignores longer rules that do not match', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs/a', 'admin')], '/docs/a', true);
    check([rule('allow', '/docs'), rule('deny', '/docs/a', 'staff', ['delete'])], '/docs/a', true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/'])('rejects the path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad, 'admin')], user, '/x', 'read')).toThrow(RangeError);
  });

  it('rejects a rule without actions, even if it does not match', () => {
    expect(() => isAllowed([rule('allow', '/a', 'admin', [])], user, '/x', 'read')).toThrow(RangeError);
  });
});
