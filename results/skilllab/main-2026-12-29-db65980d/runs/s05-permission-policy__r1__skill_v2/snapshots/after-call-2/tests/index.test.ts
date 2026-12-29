import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };
const rule = (effect: Rule['effect'], pathPrefix: string, actions: Rule['actions'] = ['read'], role = 'dev'): Rule =>
  ({ effect, pathPrefix, actions, role });
const read = (rules: Rule[], path: string) => isAllowed(rules, user, path, 'read');

describe('isAllowed', () => {
  it('refuses when no rule matches', () => {
    expect(read([], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['read'], 'admin')], '/docs')).toBe(false);
    expect(read([rule('allow', '/docs', ['write'])], '/docs')).toBe(false);
  });

  it('matches prefixes on whole segments, case-sensitively', () => {
    const rules = [rule('allow', '/docs')];
    expect(read(rules, '/docs')).toBe(true);
    expect(read(rules, '/docs/a.txt')).toBe(true);
    expect(read(rules, '/docs-old')).toBe(false);
    expect(read(rules, '/Docs')).toBe(false);
    expect(read([rule('allow', '/')], '/any/thing')).toBe(true);
    expect(read([rule('allow', '/')], '/')).toBe(true);
  });

  it('treats "*" as every action', () => {
    expect(isAllowed([rule('allow', '/', ['*'])], user, '/a', 'delete')).toBe(true);
    expect(read([rule('allow', '/'), rule('deny', '/', ['*'])], '/a')).toBe(false);
  });

  it.each([
    ['/docs', '/docs'],
    ['/docs', '/docs/public'],
    ['/docs/public', '/docs'],
    ['/', '/docs/public'],
  ])('lets a deny on %s beat an allow on %s in any order', (denied, allowed) => {
    const rules = [rule('deny', denied), rule('allow', allowed, ['read'], 'ops')];
    expect(read(rules, '/docs/public/a.txt')).toBe(false);
    expect(read([...rules].reverse(), '/docs/public/a.txt')).toBe(false);
  });

  it('ignores a deny that does not match', () => {
    const allow = rule('allow', '/docs');
    expect(read([allow, rule('deny', '/docs/private')], '/docs/a')).toBe(true);
    expect(read([allow, rule('deny', '/docs', ['write'])], '/docs/a')).toBe(true);
    expect(read([allow, rule('deny', '/docs', ['read'], 'admin')], '/docs/a')).toBe(true);
  });

  it.each(['', 'docs', '/docs/', '//'])('throws on bad path "%s"', (bad) => {
    expect(() => read([], bad)).toThrow(RangeError);
    expect(() => read([rule('allow', bad, ['read'], 'admin')], '/a')).toThrow(RangeError);
  });

  it('throws on a rule without actions, even if it does not match', () => {
    expect(() => read([rule('allow', '/'), rule('deny', '/x', [], 'admin')], '/a')).toThrow(RangeError);
  });
});
