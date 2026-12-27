import type { Context } from 'hono';
import type { User } from './auth.ts';
import { today } from './ui.tsx';

export type Env = { Variables: { user: User | null; bag: Bag } };
export type C = Context<Env>;
export type Bag = Map<string, number>;
export class Oops extends Error {}
export const text = (v: unknown, name: string, max = 120) => {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (!s) throw new Oops(`Fill in: ${name}.`);
  if (s.length > max) throw new Oops(`${name} is too long.`);
  return s;
};
export const maybe = (v: unknown, name: string, max = 120) => String(v ?? '').trim() ? text(v, name, max) : '';
export const long = (v: unknown, name: string, max: number, must = true) => {
  const s = String(v ?? '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim();
  if (must && !s) throw new Oops(`Fill in: ${name}.`);
  if (s.length > max) throw new Oops(`${name} is too long. Use ${max} letters or fewer.`);
  return s;
};
export const emailOf = (v: unknown) => { const e = text(v, 'Email', 254).toLowerCase(); if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(e)) throw new Oops('That email address does not look right.'); return e; };
export const phoneOf = (v: unknown) => { const p = text(v, 'Phone', 24); if (!/^\+?[\d\s()-]{9,24}$/.test(p) || p.replace(/\D/g, '').length < 9) throw new Oops('That phone number does not look right.'); return p; };
export const newPassword = (v: unknown) => { const p = String(v ?? ''); if (p.length < 12) throw new Oops('Use a password of at least 12 characters.'); if (p.length > 200) throw new Oops('That password is too long.'); return p; };
export const centsOf = (v: unknown, name: string, { min = 0, max = 10_000_000 } = {}) => {
  const s = String(v ?? '').trim().replace(/^R\s*/i, '').replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) throw new Oops(`${name}: type an amount in rand, like 850 or 850.50.`);
  const c = Math.round(Number(s) * 100); if (c < min || c > max) throw new Oops(`${name} is outside what we allow.`); return c;
};
export const uuid = (v: unknown) => { const s = String(v ?? ''); if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)) throw new Oops('We cannot find that.'); return s; };
export const provinces = ['Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal', 'Limpopo', 'Mpumalanga', 'North West', 'Northern Cape', 'Western Cape'];
export const provinceOf = (v: unknown) => { const p = text(v, 'Province'); if (!provinces.includes(p)) throw new Oops('Choose a province.'); return p; };
export const kinds = ['Eau de parfum', 'Eau de toilette', 'Eau de cologne', 'Perfume oil', 'Hair mist', 'Solid perfume', 'Body mist', 'Gift set'];
export const slugOf = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 38);
/** A hidden box that people never see, and a form that was sent faster than anybody can type. */
export const notSpam = (f: Record<string, unknown>) => { const t = Number(f.opened); if (String(f.website ?? '') || (t > 0 && Date.now() - t < 2000)) throw new Oops('That was very quick. Check the form and send it again.'); };
/** May this shop sell today? A free trial that has ended works like a paused shop. */
export const isOpen = (s: any) => s.state === 'active' || (s.state === 'trial' && !!s.trial_ends && s.trial_ends >= today());
export const OPEN = "(s.state = 'active' OR (s.state = 'trial' AND s.trial_ends >= (now() AT TIME ZONE 'Africa/Johannesburg')::date))";
export const readBag = (v?: string): Bag => new Map((v ?? '').split('_').slice(0, 20).map(x => x.split('.')).filter(([i, n]) => /^[0-9a-f-]{36}$/.test(i ?? '') && Number(n) >= 1 && Number(n) <= 20).map(([i, n]) => [i, Math.floor(Number(n))] as [string, number]));
export const bagText = (b: Bag) => [...b].map(([i, n]) => `${i}.${n}`).join('_');
