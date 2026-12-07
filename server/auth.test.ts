import { describe, expect, it } from 'vitest';
import { isAuthorizedBearer } from './auth';

describe('isAuthorizedBearer', () => {
  it('accepts the configured bearer token', () => {
    expect(isAuthorizedBearer('Bearer long-random-secret', 'long-random-secret')).toBe(true);
  });

  it('rejects missing configuration and missing credentials', () => {
    expect(isAuthorizedBearer('Bearer token', undefined)).toBe(false);
    expect(isAuthorizedBearer(null, 'token')).toBe(false);
  });

  it('rejects malformed schemes, empty tokens, and mismatches', () => {
    expect(isAuthorizedBearer('Basic token', 'token')).toBe(false);
    expect(isAuthorizedBearer('Bearer ', 'token')).toBe(false);
    expect(isAuthorizedBearer('Bearer wrong', 'token')).toBe(false);
  });
});
