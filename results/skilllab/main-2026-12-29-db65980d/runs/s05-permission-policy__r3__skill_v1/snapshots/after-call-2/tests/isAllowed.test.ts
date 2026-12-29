import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule, type User } from '../src/index';

const user: User = { id: 'u1', roles: ['dev', 'ops'] };

const rule = (
  effect: Rule['effect'],
  pathPrefix: string,
  actions: Rule['actions'] = ['read'],
  role = 'dev',
): Rule => ({ effect, role, pathPrefix, actions });

/** Checks the rules in both orders, since position must not matter. */
function check(rules: Rule[], path: string): boolean {
  const result = isAllowed(rules, user, path, 'read');
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(result);
  return result;
}

describe('matching', () => {
  it('refuses when no rule matches', () => {
    expect(check([], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(check([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('covers the prefix and paths under it, on whole segments, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(check(rules, '/docs')).toBe(true);
    expect(check(rules, '/docs/a.txt')).toBe(true);
    expect(check(rules, '/docs-old')).toBe(false);
    expect(check(rules, '/Docs')).toBe(false);
  });

  it('treats "/" as covering everything and "*" as every action', () => {
    expect(check([rule('allow', '/', ['*'])], '/a/b')).toBe(true);
    expect(check([rule('allow', '/', ['*'])], '/')).toBe(true);
  });
});

describe('deny always wins', () => {
  it.each([
    ['same prefix', rule('allow', '/docs'), rule('deny', '/docs')],
    ['longer allow', rule('deny', '/docs'), rule('allow', '/docs/public')],
    ['longer deny', rule('allow', '/docs'), rule('deny', '/docs/public')],
    ['different roles', rule('deny', '/', ['read'], 'ops'), rule('allow', '/docs/public')],
    ['"*" deny', rule('deny', '/docs', ['*']), rule('allow', '/docs/public')],
    ['"*" allow', rule('deny', '/docs'), rule('allow', '/docs/public', ['*'])],
  ])('%s', (_name, a, b) => {
    expect(check([a, b], '/docs/public/a.txt')).toBe(false);
  });

  it('ignores a deny that does not match', () => {
    const rules = [
      rule('allow', '/docs'),
      rule('deny', '/docs/private'),
      rule('deny', '/docs', ['write']),
      rule('deny', '/docs', ['read'], 'admin'),
    ];
    expect(check(rules, '/docs/a.txt')).toBe(true);
  });
});

describe('validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([rule('allow', bad)], user, '/x', 'read')).toThrow(RangeError);
  });

  it('rejects empty actions, even on a rule that does not match', () => {
    const rules = [rule('allow', '/'), rule('deny', '/other', [], 'admin')];
    expect(() => isAllowed(rules, user, '/docs', 'read')).toThrow(RangeError);
  });
});
