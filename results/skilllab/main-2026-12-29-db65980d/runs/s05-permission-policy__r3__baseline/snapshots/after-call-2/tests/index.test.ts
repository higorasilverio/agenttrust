import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  role = 'dev',
  actions: Rule['actions'] = ['read'],
): Rule {
  return { effect, pathPrefix, role, actions };
}

function canRead(rules: Rule[], path: string): boolean {
  return isAllowed(rules, user, path, 'read');
}

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(canRead([], '/docs')).toBe(false);
    expect(canRead([rule('allow', '/docs', 'admin')], '/docs')).toBe(false);
    expect(canRead([rule('allow', '/docs', 'dev', ['write'])], '/docs')).toBe(false);
  });

  it('matches whole segments, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(canRead(rules, '/docs')).toBe(true);
    expect(canRead(rules, '/docs/a.txt')).toBe(true);
    expect(canRead(rules, '/docs-old')).toBe(false);
    expect(canRead(rules, '/Docs')).toBe(false);
  });

  it('supports the root prefix and the "*" action', () => {
    expect(isAllowed([rule('allow', '/', 'dev', ['*'])], user, '/a/b', 'delete')).toBe(true);
    expect(canRead([rule('allow', '/')], '/')).toBe(true);
  });
});

describe('deny wins', () => {
  it.each([
    { deny: '/docs', allow: '/docs', path: '/docs/a.txt' },
    { deny: '/docs', allow: '/docs/public', path: '/docs/public/a.txt' },
    { deny: '/docs/private', allow: '/docs', path: '/docs/private/a.txt' },
  ])('deny $deny beats allow $allow in any order and across roles', ({ deny, allow, path }) => {
    const rules = [rule('deny', deny, 'ops'), rule('allow', allow)];
    expect(canRead(rules, path)).toBe(false);
    expect(canRead([...rules].reverse(), path)).toBe(false);
  });

  it('ignores deny rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs', 'admin'),
      rule('deny', '/docs', 'dev', ['write']),
      rule('deny', '/docs/private'),
    ];
    expect(canRead(rules, '/docs/a.txt')).toBe(true);
  });

  it('refuses when only deny rules match', () => {
    expect(canRead([rule('deny', '/docs')], '/docs')).toBe(false);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path "%s"', (bad) => {
    expect(() => canRead([], bad)).toThrow(RangeError);
    expect(() => canRead([rule('allow', bad, 'admin')], '/x')).toThrow(RangeError);
  });

  it('rejects a rule with no actions, even if it does not match', () => {
    const rules = [rule('allow', '/'), rule('deny', '/z', 'admin', [])];
    expect(() => canRead(rules, '/x')).toThrow(RangeError);
  });
});
