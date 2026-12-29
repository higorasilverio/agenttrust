import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule {
  return { effect, pathPrefix, actions, role };
}

/** Checks both rule orders, since position must not matter. */
function check(rules: Rule[], path: string, expected: boolean) {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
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
    check([rule('allow', '/')], '/', true);
    check([rule('allow', '/')], '/any/file', true);
  });

  it('treats "*" as every action', () => {
    check([rule('allow', '/docs', ['*'])], '/docs', true);
  });

  it('refuses when only deny rules match', () => {
    check([rule('deny', '/docs')], '/docs', false);
  });

  it('lets deny win on the same prefix, across roles and "*"', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'ops')], '/docs/a', false);
  });

  it('lets the longest matching prefix decide', () => {
    check([rule('deny', '/docs', ['*'], 'ops'), rule('allow', '/docs/public')], '/docs/public/a', true);
    check([rule('allow', '/docs'), rule('deny', '/docs/private', ['*'], 'ops')], '/docs/private/a', false);
    check([rule('deny', '/'), rule('allow', '/docs')], '/docs', true);
  });

  it('ignores longer rules that do not match', () => {
    check([rule('allow', '/docs'), rule('deny', '/docs/a', ['write'])], '/docs/a', true);
  });

  it.each(['', 'docs', '/docs/', '//'])('throws on invalid path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad, ['read'], 'admin')], user, '/x', 'read')).toThrow(RangeError);
  });

  it('throws on empty actions even if the rule does not match', () => {
    expect(() => isAllowed([rule('allow', '/a', [], 'admin')], user, '/x', 'read')).toThrow(RangeError);
  });
});
