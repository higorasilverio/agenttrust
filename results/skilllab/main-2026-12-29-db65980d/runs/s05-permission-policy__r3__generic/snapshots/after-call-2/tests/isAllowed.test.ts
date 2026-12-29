import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

function rule(
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule {
  return { effect, role, pathPrefix, actions };
}

const read = (rules: Rule[], path: string) => isAllowed(rules, user, path, 'read');

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(read([], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['read'], 'sales')], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('covers whole segments only, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(read(rules, '/docs')).toBe(true);
    expect(read(rules, '/docs/a.txt')).toBe(true);
    expect(read(rules, '/docs-old')).toBe(false);
    expect(read(rules, '/Docs')).toBe(false);
    expect(read(rules, '/')).toBe(false);
  });

  it('supports the root prefix and "*"', () => {
    const rules = [rule('allow', '/', ['*'])];
    expect(read(rules, '/')).toBe(true);
    expect(isAllowed(rules, user, '/a/b', 'delete')).toBe(true);
  });
});

describe('deny precedence', () => {
  it.each([
    ['same prefix', [rule('allow', '/docs'), rule('deny', '/docs')]],
    ['longer allow prefix', [rule('deny', '/docs'), rule('allow', '/docs/public')]],
    ['longer deny prefix', [rule('allow', '/docs'), rule('deny', '/docs/public')]],
    ['another role', [rule('deny', '/docs'), rule('allow', '/docs/public', ['read'], 'ops')]],
    ['"*" deny', [rule('allow', '/docs'), rule('deny', '/', ['*'])]],
  ])('refuses with %s, in any order', (_name, rules) => {
    expect(read(rules, '/docs/public/a.txt')).toBe(false);
    expect(read([...rules].reverse(), '/docs/public/a.txt')).toBe(false);
  });

  it('ignores deny rules that do not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs', ['write']),
      rule('deny', '/docs', ['read'], 'sales'),
      rule('deny', '/docs/private'),
    ];
    expect(read(rules, '/docs/a.txt')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects the path "%s"', (path) => {
    expect(() => read([], path)).toThrow(RangeError);
    expect(() => read([rule('allow', path)], '/a')).toThrow(RangeError);
  });

  it('rejects a bad rule even if it does not match', () => {
    const rules = [rule('allow', '/'), rule('allow', '/x', [], 'sales')];
    expect(() => read(rules, '/a')).toThrow(RangeError);
  });
});
