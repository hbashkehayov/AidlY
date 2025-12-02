/**
 * @jest-environment jsdom
 */
import { cn, getCurrentUser, getCurrentUserId, getCurrentUserRole, hasAuthToken, getAuthenticatedEndpoint } from '@/lib/utils';

describe('cn (classnames utility)', () => {
  it('merges class names', () => {
    expect(cn('foo', 'bar')).toBe('foo bar');
  });

  it('handles conditional classes', () => {
    expect(cn('foo', false && 'bar', 'baz')).toBe('foo baz');
  });

  it('handles undefined and null', () => {
    expect(cn('foo', undefined, null, 'bar')).toBe('foo bar');
  });

  it('merges tailwind classes correctly', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('handles empty input', () => {
    expect(cn()).toBe('');
  });

  it('handles arrays', () => {
    expect(cn(['foo', 'bar'])).toBe('foo bar');
  });

  it('handles objects', () => {
    expect(cn({ foo: true, bar: false, baz: true })).toBe('foo baz');
  });
});

describe('getCurrentUser', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns empty object when no user in localStorage', () => {
    expect(getCurrentUser()).toEqual({});
  });

  it('returns user from localStorage', () => {
    const user = { id: '1', name: 'Test User', role: 'admin' };
    localStorage.setItem('user', JSON.stringify(user));
    expect(getCurrentUser()).toEqual(user);
  });

  it('returns empty object for invalid JSON', () => {
    localStorage.setItem('user', 'invalid json');
    expect(getCurrentUser()).toEqual({});
  });

  it('returns null parsed value as empty-ish', () => {
    localStorage.setItem('user', 'null');
    // JSON.parse('null') returns null, which is falsy
    const result = getCurrentUser();
    expect(result).toBeFalsy();
  });
});

describe('getCurrentUserId', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns undefined when no user', () => {
    expect(getCurrentUserId()).toBeUndefined();
  });

  it('returns user id from localStorage', () => {
    const user = { id: 'user-123', name: 'Test' };
    localStorage.setItem('user', JSON.stringify(user));
    expect(getCurrentUserId()).toBe('user-123');
  });

  it('returns undefined when user has no id', () => {
    const user = { name: 'Test' };
    localStorage.setItem('user', JSON.stringify(user));
    expect(getCurrentUserId()).toBeUndefined();
  });
});

describe('getCurrentUserRole', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns undefined when no user', () => {
    expect(getCurrentUserRole()).toBeUndefined();
  });

  it('returns user role from localStorage', () => {
    const user = { id: '1', role: 'admin' };
    localStorage.setItem('user', JSON.stringify(user));
    expect(getCurrentUserRole()).toBe('admin');
  });

  it('returns undefined when user has no role', () => {
    const user = { id: '1', name: 'Test' };
    localStorage.setItem('user', JSON.stringify(user));
    expect(getCurrentUserRole()).toBeUndefined();
  });
});

describe('hasAuthToken', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns false when no token', () => {
    expect(hasAuthToken()).toBe(false);
  });

  it('returns true when token exists', () => {
    localStorage.setItem('auth_token', 'some-token');
    expect(hasAuthToken()).toBe(true);
  });

  it('returns false for empty string token', () => {
    localStorage.setItem('auth_token', '');
    expect(hasAuthToken()).toBe(false);
  });
});

describe('getAuthenticatedEndpoint', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns original endpoint when authenticated', () => {
    localStorage.setItem('auth_token', 'some-token');
    expect(getAuthenticatedEndpoint('/tickets')).toBe('/tickets');
  });

  it('returns public endpoint when not authenticated', () => {
    expect(getAuthenticatedEndpoint('/tickets')).toBe('/public/tickets');
  });

  it('handles nested paths', () => {
    expect(getAuthenticatedEndpoint('/tickets/123/comments')).toBe('/public/tickets/123/comments');
  });

  it('preserves endpoint without leading slash', () => {
    localStorage.setItem('auth_token', 'token');
    expect(getAuthenticatedEndpoint('tickets')).toBe('tickets');
  });
});
