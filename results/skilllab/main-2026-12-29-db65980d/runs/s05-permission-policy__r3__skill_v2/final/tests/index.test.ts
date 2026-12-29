import { describe, expect, it } from 'vitest';
import { isAllowed, type Action, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['editor', 'guest'] };

const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'editor',
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks the rules in both orders, since position must not matter. */
function check(rules: Rule[], path: string, action: Action = 'read'): boolean {
  const result = isAllowed(rules, user, path, action);
  expect(isAllowed([...rules].reverse(), user, path, action)).toBe(result);
  return result;
}

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs')], '/docs', 'write')).toBe(false);
  });

  it('covers whole segments only, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
    expect(check(rules, '/')).toBe(false);
  });

  it('supports the root prefix and the "*" action', () => {
    expect(check([rule('allow', '/', ['*'])], '/a/b', 'delete')).toBe(true);
  });
});

describe('deny precedence', () => {
  it('refuses when only deny rules match', () => {
    expect(check([rule('deny', '/docs')], '/docs')).toBe(false);
  });

  it('lets deny win on the same prefix', () => {
    expect(check([rule('allow', '/docs'), rule('deny', '/docs')], '/docs/a')).toBe(false);
  });

  it('lets a shorter deny beat a longer allow', () => {
    expect(check([rule('deny', '/docs'), rule('allow', '/docs/public')], '/docs/public/a')).toBe(false);
  });

  it('lets a longer deny beat a shorter allow', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs/private')];
    expect(check(rules, '/docs/private/a')).toBe(false);
    expect(check(rules, '/docs/a')).toBe(true);
  });

  it('applies across roles and "*" actions', () => {
    const rules = [rule('deny', '/', ['*'], 'guest'), rule('allow', '/docs/a')];
    expect(check(rules, '/docs/a')).toBe(false);
  });

  it('ignores a deny that does not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs', ['write']),
      rule('deny', '/docs', ['*'], 'admin'),
    ];
    expect(check(rules, '/docs')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path %j', (path) => {
    expect(() => isAllowed([], user, path, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', path)], user, '/a', 'read')).toThrow(RangeError);
  });

  it('rejects a bad rule even if it does not match', () => {
    const rules = [rule('allow', '/'), rule('deny', '/x', [], 'admin')];
    expect(() => isAllowed(rules, user, '/a', 'read')).toThrow(RangeError);
  });
});
