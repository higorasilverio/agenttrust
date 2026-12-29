import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['editor', 'guest'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'editor',
): Rule {
  return { effect, role, pathPrefix, actions };
}

function check(rules: Rule[], path: string): boolean {
  return isAllowed(rules, user, path, 'read');
}

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('matches whole segments, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
  });

  it('supports the root prefix and the "*" action', () => {
    expect(check([rule('allow', '/', ['*'])], '/a/b')).toBe(true);
    expect(check([rule('allow', '/', ['*'])], '/')).toBe(true);
  });
});

describe('deny always wins', () => {
  it.each([
    ['same prefix', rule('allow', '/docs'), rule('deny', '/docs'), '/docs/a'],
    ['deeper allow', rule('deny', '/docs'), rule('allow', '/docs/public'), '/docs/public/a'],
    ['deeper deny', rule('allow', '/docs'), rule('deny', '/docs/secret'), '/docs/secret/a'],
    ['other role and "*"', rule('deny', '/docs', ['*'], 'guest'), rule('allow', '/docs/public'), '/docs/public/a'],
  ])('%s, in either order', (_name, a, b, path) => {
    expect(check([a, b], path)).toBe(false);
    expect(check([b, a], path)).toBe(false);
  });

  it('ignores deny rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/secret'),
      rule('deny', '/docs', ['write']),
      rule('deny', '/docs', ['*'], 'admin'),
    ];
    expect(check(rules, '/docs/a')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/'])('rejects path %j', (path) => {
    expect(() => check([], path)).toThrow(RangeError);
    expect(() => check([rule('allow', path)], '/a')).toThrow(RangeError);
  });

  it('rejects empty actions, even on a rule that does not match', () => {
    expect(() => check([rule('allow', '/x', [], 'admin')], '/a')).toThrow(RangeError);
  });
});
