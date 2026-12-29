import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks both list orders, since order must never matter. */
function read(rules: Rule[], path: string): boolean {
  const result = isAllowed(rules, user, path, 'read');
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(result);
  return result;
}

describe('matching', () => {
  it('denies when no rule matches', () => {
    expect(read([], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('matches whole, case-sensitive segments', () => {
    const rules = [rule('allow', '/docs')];
    expect(read(rules, '/docs')).toBe(true);
    expect(read(rules, '/docs/a.txt')).toBe(true);
    expect(read(rules, '/docs-old')).toBe(false);
    expect(read(rules, '/Docs')).toBe(false);
  });

  it('covers every path with the root prefix', () => {
    expect(read([rule('allow', '/')], '/')).toBe(true);
    expect(read([rule('allow', '/')], '/a/b')).toBe(true);
  });

  it('treats "*" as every action', () => {
    expect(isAllowed([rule('allow', '/docs', ['*'])], user, '/docs', 'delete')).toBe(true);
  });
});

describe('precedence', () => {
  it('denies when only deny rules match', () => {
    expect(read([rule('deny', '/docs')], '/docs')).toBe(false);
  });

  it('lets deny win on the same prefix, across roles and "*"', () => {
    const rules = [rule('allow', '/docs'), rule('deny', '/docs', ['*'], 'ops')];
    expect(read(rules, '/docs/a')).toBe(false);
  });

  it('lets a longer allow beat a shorter deny', () => {
    const rules = [rule('deny', '/docs'), rule('allow', '/docs/public', ['read'], 'ops')];
    expect(read(rules, '/docs/public/a.txt')).toBe(true);
    expect(read(rules, '/docs/a.txt')).toBe(false);
  });

  it('lets a longer deny beat a shorter allow', () => {
    const rules = [rule('allow', '/'), rule('deny', '/docs/secret', ['read'], 'ops')];
    expect(read(rules, '/docs/secret/a.txt')).toBe(false);
    expect(read(rules, '/docs/a.txt')).toBe(true);
  });

  it('ignores longer rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/a', ['write']),
      rule('deny', '/docs/a', ['read'], 'admin'),
    ];
    expect(read(rules, '/docs/a')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path "%s"', (path) => {
    expect(() => isAllowed([], user, path, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', path)], user, '/a', 'read')).toThrow(RangeError);
  });

  it('rejects a rule without actions, even if it does not match', () => {
    const rules = [rule('allow', '/'), rule('deny', '/other', [], 'admin')];
    expect(() => isAllowed(rules, user, '/a', 'read')).toThrow(RangeError);
  });
});
