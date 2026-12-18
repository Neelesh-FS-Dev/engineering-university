import { describe, expect, it } from 'vitest';
import { hashPassword, signToken, verifyPassword, verifyToken } from '@/lib/auth';

const SECRET = 'test-secret-with-enough-length-0123456789';

describe('password hashing', () => {
  it('verifies the right password and rejects a wrong one', () => {
    const stored = hashPassword('correct horse');
    expect(stored.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(verifyPassword('correct horse', stored)).toBe(true);
    expect(verifyPassword('wrong', stored)).toBe(false);
  });

  it('uses a fresh salt for each hash of the same password', () => {
    expect(hashPassword('same')).not.toBe(hashPassword('same'));
  });

  it('rejects malformed stored values', () => {
    expect(verifyPassword('x', 'not-a-hash')).toBe(false);
  });
});

describe('signed tokens', () => {
  it('round-trips claims before expiry', () => {
    const t = signToken('user-1', SECRET, 60, 1_000);
    expect(verifyToken(t, SECRET, 1_030)?.sub).toBe('user-1');
  });

  it('rejects a token after expiry', () => {
    const t = signToken('user-1', SECRET, 60, 1_000);
    expect(verifyToken(t, SECRET, 1_060)).toBeNull();
  });

  it('rejects a tampered payload', () => {
    const [h, , s] = signToken('user-1', SECRET, 60, 1_000).split('.') as [string, string, string];
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', iat: 1000, exp: 9999999999 })).toString('base64url');
    expect(verifyToken(`${h}.${forged}.${s}`, SECRET, 1_010)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const t = signToken('user-1', 'other-secret-value-0123456789abcdef', 60, 1_000);
    expect(verifyToken(t, SECRET, 1_010)).toBeNull();
  });

  it('rejects alg "none" even with an empty signature', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'admin', iat: 1000, exp: 9999999999 })).toString('base64url');
    expect(verifyToken(`${header}.${payload}.`, SECRET, 1_010)).toBeNull();
  });

  it('rejects garbage input without throwing', () => {
    expect(verifyToken('a.b.c', SECRET, 1)).toBeNull();
    expect(verifyToken('', SECRET, 1)).toBeNull();
  });
});
