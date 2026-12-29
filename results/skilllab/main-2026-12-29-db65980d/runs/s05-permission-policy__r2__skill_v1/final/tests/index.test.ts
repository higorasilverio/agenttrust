import { describe, expect, it } from 'vitest';
import { isAllowed, type Action, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['dev'] };
const allow = (pathPrefix: string, actions: Rule['actions'] = ['read'], role = 'dev'): Rule =>
  ({ effect: 'allow', role, pathPrefix, actions });
const deny = (pathPrefix: string, actions: Rule['actions'] = ['read'], role = 'dev'): Rule =>
  ({ effect: 'deny', role, pathPrefix, actions });
const check = (rules: Rule[], path: string, action: Action = 'read') => isAllowed(rules, user, path, action);

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([allow('/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(check([allow('/docs', ['write'])], '/docs')).toBe(false);
  });

  it('matches prefixes on whole, case-sensitive segments', () => {
    const rules = [allow('/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
    expect(check([allow('/')], '/any/path')).toBe(true);
    expect(check([allow('/')], '/')).toBe(true);
  });

  it('treats "*" as every action', () => {
    for (const action of ['read', 'write', 'delete'] as const) {
      expect(check([allow('/docs', ['*'])], '/docs', action)).toBe(true);
      expect(check([allow('/docs', [action]), deny('/docs', ['*'])], '/docs', action)).toBe(false);
    }
  });

  it.each([
    ['same prefix', allow('/docs'), deny('/docs'), '/docs/a.txt'],
    ['more specific allow', deny('/docs'), allow('/docs/public'), '/docs/public/a.txt'],
    ['more specific deny', allow('/docs'), deny('/docs/secret'), '/docs/secret/a.txt'],
    ['root deny', deny('/'), allow('/docs'), '/docs'],
  ])('lets deny win in any order: %s', (_name, a, b, path) => {
    expect(check([a, b], path)).toBe(false);
    expect(check([b, a], path)).toBe(false);
  });

  it('lets deny win across the roles of a user', () => {
    const both: User = { id: 'u2', roles: ['dev', 'intern'] };
    const rules = [allow('/docs'), deny('/docs', ['read'], 'intern')];
    expect(isAllowed(rules, both, '/docs', 'read')).toBe(false);
    expect(check(rules, '/docs')).toBe(true);
  });

  it('ignores a deny that does not match', () => {
    const rules = [allow('/docs'), deny('/docs/secret'), deny('/docs', ['write']), deny('/', ['read'], 'admin')];
    expect(check(rules, '/docs/a.txt')).toBe(true);
  });

  it.each(['', 'docs', '/docs/', '//'])('throws RangeError for path %j', (path) => {
    expect(() => check([], path)).toThrow(RangeError);
    expect(() => check([allow(path, ['read'], 'admin')], '/docs')).toThrow(RangeError);
  });

  it('throws RangeError for a rule without actions, even if it does not match', () => {
    expect(() => check([allow('/docs'), allow('/x', [], 'admin')], '/docs')).toThrow(RangeError);
  });
});
