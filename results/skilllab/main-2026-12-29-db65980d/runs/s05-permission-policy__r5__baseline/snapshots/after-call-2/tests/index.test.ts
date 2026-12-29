import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };

function allow(pathPrefix: string, role = 'dev', actions: Rule['actions'] = ['read']): Rule {
  return { effect: 'allow', role, pathPrefix, actions };
}

function deny(pathPrefix: string, role = 'dev', actions: Rule['actions'] = ['read']): Rule {
  return { effect: 'deny', role, pathPrefix, actions };
}

// Checks both orders, since rule position must not matter.
function check(rules: Rule[], path: string, expected: boolean) {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('isAllowed', () => {
  it('denies when nothing matches', () => {
    check([], '/docs', false);
    check([allow('/docs', 'admin')], '/docs', false);
    check([allow('/docs', 'dev', ['write'])], '/docs', false);
  });

  it('matches whole segments, case-sensitively', () => {
    check([allow('/docs')], '/docs', true);
    check([allow('/docs')], '/docs/a.txt', true);
    check([allow('/docs')], '/docs-old', false);
    check([allow('/docs')], '/Docs', false);
    check([allow('/')], '/', true);
    check([allow('/')], '/x/y', true);
  });

  it('supports the wildcard action', () => {
    check([allow('/docs', 'dev', ['*'])], '/docs', true);
  });

  it('denies on deny only, and on a same-prefix conflict', () => {
    check([deny('/docs')], '/docs', false);
    check([allow('/docs'), deny('/docs', 'ops')], '/docs', false);
  });

  it('lets the longest matching prefix decide, across roles', () => {
    check([deny('/docs'), allow('/docs/public', 'ops')], '/docs/public/a.txt', true);
    check([allow('/docs'), deny('/docs/private', 'ops')], '/docs/private/a.txt', false);
    check([deny('/'), allow('/docs')], '/docs/a', true);
  });

  it('ignores longer rules that do not match', () => {
    check([allow('/docs'), deny('/docs/a', 'admin')], '/docs/a', true);
    check([allow('/docs'), deny('/docs/a', 'dev', ['write'])], '/docs/a', true);
  });

  it.each(['', 'docs', '/docs/'])('rejects invalid path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([allow(bad, 'admin')], user, '/a', 'read')).toThrow(RangeError);
  });

  it('rejects a rule without actions', () => {
    expect(() => isAllowed([allow('/x', 'admin', [])], user, '/a', 'read')).toThrow(RangeError);
  });
});
