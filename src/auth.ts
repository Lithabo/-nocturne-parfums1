import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { forAll } from './db.ts';
import { decryptSecret, hashRecoveryCode, looksLikeRecoveryCode, verifyTotp } from './mfa.ts';

export type User = { id: string; store_id: string | null; role: 'platform' | 'owner'; name: string; email: string; must_change: boolean; mfa_on: boolean; checked: boolean; session: string };

const cost = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (p: string, salt: string) => new Promise<Buffer>((ok, no) => scrypt(p, salt, 64, cost, (e, k) => (e ? no(e) : ok(k))));
export async function hash(password: string) { const salt = randomBytes(16).toString('hex'); return `${salt}:${(await derive(password, salt)).toString('hex')}`; }
export async function matches(password: string, stored?: string) {
  const [salt, key] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':'); // same work when nobody has that email
  return timingSafeEqual(await derive(password, salt), Buffer.from(key, 'hex')) && !!stored;
}
export const slipPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')).join('-');
export const digest = (s: string) => createHash('sha256').update(s).digest('hex');

const secure = () => process.env.NODE_ENV === 'production';
const NAME = 'nocturne';
const prefix = () => (secure() ? { prefix: 'host' as const } : {});
const token = (c: Context) => secure() ? getCookie(c, NAME, 'host') : getCookie(c, NAME);
/** `checked` is false while we still wait for the code from the authenticator app. */
export async function signIn(c: Context, person: string, checked: boolean) {
  const t = randomBytes(32).toString('hex'), old = token(c);
  await forAll(async q => {
    await q('DELETE FROM session WHERE expires_at < now() OR id = $1', [old ? digest(old) : '']);
    await q('INSERT INTO session VALUES ($1, $2, $3, now() + make_interval(mins => $4))', [digest(t), person, checked, checked ? 12 * 60 : 10]);
  });
  setCookie(c, NAME, t, { path: '/', httpOnly: true, sameSite: 'Lax', maxAge: 12 * 3600, secure: secure(), ...prefix() });
}
export async function signOut(c: Context) {
  const t = token(c); if (t) await forAll(q => q('DELETE FROM session WHERE id = $1', [digest(t)]));
  deleteCookie(c, NAME, { path: '/', secure: secure(), ...prefix() });
}
export async function whoIs(c: Context): Promise<User | null> {
  const t = token(c); if (!t) return null;
  const [u] = await forAll(q => q<User>('SELECT p.id, p.store_id, p.role, p.name, p.email, p.must_change, p.mfa_on, s.checked, s.id AS session FROM session s JOIN person p ON p.id = s.person_id WHERE s.id = $1 AND s.expires_at > now()', [digest(t)]));
  return u ?? null;
}
/** Checks a code from the authenticator app, or a recovery code. Each one works once. */
export const useCode = (person: string, code: string) => forAll(async q => {
  const [p] = await q('SELECT mfa_secret, mfa_step FROM person WHERE id = $1 FOR UPDATE', [person]);
  if (!p?.mfa_secret) return false;
  if (looksLikeRecoveryCode(code)) return (await q('UPDATE person SET backup = array_remove(backup, $2) WHERE id = $1 AND $2 = ANY(backup) RETURNING id', [person, hashRecoveryCode(code)])).length > 0;
  const step = verifyTotp(decryptSecret(p.mfa_secret, person), code);
  if (step === null || step <= p.mfa_step) return false;
  await q('UPDATE person SET mfa_step = $2 WHERE id = $1', [person, step]);
  return true;
});
/** Counts tries. False when there have been too many. */
export const allow = (key: string, max: number, seconds: number) => forAll(async q => {
  const [r] = await q<{ n: number }>(`INSERT INTO hit VALUES ($1, 1, now() + make_interval(secs => $2))
    ON CONFLICT (key) DO UPDATE SET n = CASE WHEN hit.until < now() THEN 1 ELSE hit.n + 1 END, until = CASE WHEN hit.until < now() THEN excluded.until ELSE hit.until END RETURNING n`, [key, seconds]);
  return r.n <= max;
});
export const ip = (c: Context) => (c.req.header('x-forwarded-for') ?? 'local').split(',')[0].trim();
