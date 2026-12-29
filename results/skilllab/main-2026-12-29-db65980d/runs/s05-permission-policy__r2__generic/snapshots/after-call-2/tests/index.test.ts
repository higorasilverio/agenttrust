import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['intern', 'editor'] };
const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  role = 'editor',
  actions: Rule['actions'] = ['read'],
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks both rule orders, since position must not matter. */
const check = (rules: Rule[], path: string) => {
  const result = isAllowed(rules, user, path, 'read');
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(result);
  return result;
};

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', 'admin')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', 'editor', ['write'])], '/docs')).toBe(false);
  });

  it('matches prefixes on whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
    expect(check([rule('allow', '/')], '/any/file')).toBe(true);
    expect(check([rule('allow', '/')], '/')).toBe(true);
  });

  it('treats "*" as every action', () => {
    expect(isAllowed([rule('allow', '/docs', 'editor', ['*'])], user, '/docs', 'delete')).toBe(true);
    const rules = [rule('allow', '/docs'), rule('deny', '/docs', 'editor', ['*'])];
    expect(check(rules, '/docs')).toBe(false);
  });

  it('lets any matching deny win', () => {
    expect(check([rule('deny', '/docs')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs'), rule('deny', '/docs')], '/docs')).toBe(false);
    expect(
      check([rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public/a.txt'),
    ).toBe(false);
    expect(
      check([rule('allow', '/docs'), rule('deny', '/docs/private')], '/docs/private/a.txt'),
    ).toBe(false);
    expect(
      check([rule('deny', '/docs', 'intern'), rule('allow', '/docs/public')], '/docs/public'),
    ).toBe(false);
  });

  it('ignores deny rules that do not match', () => {
    const allow = rule('allow', '/docs');
    expect(check([allow, rule('deny', '/docs', 'admin')], '/docs')).toBe(true);
    expect(check([allow, rule('deny', '/docs', 'editor', ['write'])], '/docs')).toBe(true);
    expect(check([allow, rule('deny', '/docs/private')], '/docs/a.txt')).toBe(true);
  });

  it.each(['', 'docs', '/docs/', '//'])('throws on bad path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad, 'admin')], user, '/docs', 'read')).toThrow(RangeError);
  });

  it('throws on a rule without actions, even if it does not match', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/x', 'admin', [])];
    expect(() => isAllowed(rules, user, '/docs', 'read')).toThrow(RangeError);
  });
});
