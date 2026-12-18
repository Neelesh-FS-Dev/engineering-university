import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/* Password hashing: scrypt with a per-password salt. Stored as "scrypt$N$r$p$salt$hash". */
const SCRYPT = { N: 16384, r: 8, p: 1, keyLen: 32 } as const;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, SCRYPT.keyLen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, N, r, p, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const actual = scryptSync(password, Buffer.from(saltB64, 'base64url'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p),
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/* Signed tokens: HS256 only. The verifier fixes the algorithm itself; it never trusts the header. */
export type Claims = { sub: string; exp: number; iat: number; [k: string]: unknown };

const b64 = (input: Buffer | string) => Buffer.from(input).toString('base64url');

export function signToken(sub: string, secret: string, ttlSeconds: number, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64(JSON.stringify({ sub, iat: nowSeconds, exp: nowSeconds + ttlSeconds } satisfies Claims));
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): Claims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts as [string, string, string];

  let head: { alg?: unknown };
  let claims: Claims;
  try {
    head = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (head.alg !== 'HS256') return null; // rejects "none" and any algorithm the server did not choose

  const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  if (typeof claims.exp !== 'number' || nowSeconds >= claims.exp) return null;
  return claims;
}
