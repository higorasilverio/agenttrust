import { describe, expect, it } from 'vitest';
import { isAllowed, type Action, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };
const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule => ({ effect, pathPrefix, actions, role });
const check = (rules: Rule[], path: string, action: Action = 'read') =>
  isAllowed(rules, user, path, action);

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['read'], 'hr')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs')], '/docs', 'write')).toBe(false);
  });

  it('matches prefixes on whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
    expect(check([rule('allow', '/')], '/any/thing')).toBe(true);
  });

  it('treats "*" as every action', () => {
    expect(check([rule('allow', '/', ['*'])], '/a', 'delete')).toBe(true);
    expect(check([rule('allow', '/'), rule('deny', '/', ['*'])], '/a')).toBe(false);
  });

  it.each([
    ['same prefix', '/docs', '/docs'],
    ['longer allow', '/docs', '/docs/public'],
    ['longer deny', '/docs/public', '/docs'],
    ['root deny', '/', '/docs/public'],
  ])('lets deny win in any order: %s', (_name, denyPrefix, allowPrefix) => {
    const rules = [rule('deny', denyPrefix, ['*'], 'ops'), rule('allow', allowPrefix)];
    expect(check(rules, '/docs/public/a.txt')).toBe(false);
    expect(check([...rules].reverse(), '/docs/public/a.txt')).toBe(false);
  });

  it('ignores deny rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/secret'),
      rule('deny', '/docs', ['write']),
      rule('deny', '/docs', ['read'], 'hr'),
    ];
    expect(check(rules, '/docs/a.txt')).toBe(true);
  });

  it.each(['', 'docs', '/docs/', '//'])('rejects the path %j', (path) => {
    expect(() => check([], path)).toThrow(RangeError);
    expect(() => check([rule('allow', path, ['read'], 'hr')], '/a')).toThrow(RangeError);
  });

  it('rejects a rule without actions, even if it does not match', () => {
    expect(() => check([rule('allow', '/x', [], 'hr')], '/a')).toThrow(RangeError);
  });
});
