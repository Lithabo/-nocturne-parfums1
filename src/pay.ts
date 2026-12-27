import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { forAll, type Q } from './db.ts';
import { decryptSecret, encryptSecret } from './mfa.ts';
import { today } from './ui.tsx';

/** Paystack takes the money on its own page. This site never sees a card number. */
export type Mode = 'live' | 'test' | 'practice' | 'off';
const API = () => (process.env.NODE_ENV === 'test' && process.env.PAYSTACK_API) || 'https://api.paystack.co';
const KEY = /^sk_(test|live)_[A-Za-z0-9]{10,}$/;
export async function keys(q: Q) {
  const s = Object.fromEntries((await q<{ key: string; value: string }>("SELECT key, value FROM setting WHERE key IN ('paystack_key','paystack_hook','practice')")).map(r => [r.key, r.value]));
  const key = s.paystack_key ? decryptSecret(s.paystack_key, 'paystack') : '', hook = s.paystack_hook ? decryptSecret(s.paystack_hook, 'hook') : '';
  const mode: Mode = key ? (key.startsWith('sk_live_') ? 'live' : 'test') : s.practice === '1' ? 'practice' : 'off';
  return { key, hook, mode };
}
export const isKey = (k: string) => KEY.test(k);
export const lock = (what: 'paystack' | 'hook', v: string) => encryptSecret(v, what);

export async function call(key: string, path: string, body?: unknown): Promise<any> {
  const r = await fetch(API() + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) });
  const j: any = await r.json().catch(() => null);
  if (!r.ok || j?.status !== true) throw new PayProblem(`Paystack answered ${r.status}`, r.status < 500 ? String(j?.message ?? '').slice(0, 160) : '');
  return j.data;
}
export class PayProblem extends Error { constructor(m: string, public said = '') { super(m); } }

export type Start = { store: string; order?: string; fee?: string; cents: number; email: string; back: string; mode: Mode; key: string; subaccount?: string | null; commission?: number };
/** Writes down the attempt first, then asks Paystack for its secure page. */
export async function start(s: Start): Promise<string> {
  const ref = 'noc-' + randomBytes(16).toString('hex');
  await forAll(q => q('INSERT INTO attempt (ref, store_id, order_id, fee_id, cents, practice) VALUES ($1,$2,$3,$4,$5,$6)', [ref, s.store, s.order ?? null, s.fee ?? null, s.cents, s.mode === 'practice']));
  if (s.mode === 'practice') return '/practice/' + ref;
  const d = await call(s.key, '/transaction/initialize', {
    email: s.email, amount: s.cents, currency: 'ZAR', reference: ref, callback_url: s.back,
    // The seller's share goes to the seller's own bank account. The flat charge is our commission, and Paystack's fee comes off the seller's share.
    ...(s.subaccount ? { subaccount: s.subaccount, transaction_charge: s.commission ?? 0, bearer: 'subaccount' } : {}),
  });
  const url = new URL(String(d?.authorization_url ?? ''));
  if (url.protocol !== 'https:' || !(url.hostname === 'paystack.com' || url.hostname.endsWith('.paystack.com'))) throw new PayProblem('Unexpected payment address');
  return url.href;
}

/** The only place that can mark something as paid. It asks Paystack itself and compares every detail. */
export async function settle(ref: string, practiceOk = false): Promise<{ order?: string; fee?: string; paid: boolean } | null> {
  if (!/^noc-[0-9a-f]{32}$/.test(ref)) return null;
  const { a, k } = await forAll(async q => ({ a: (await q('SELECT * FROM attempt WHERE ref = $1', [ref]))[0], k: await keys(q) }));
  if (!a) return null;
  const at = { order: a.order_id ?? undefined, fee: a.fee_id ?? undefined };
  if (a.done) return { ...at, paid: true };
  let channel = 'practice';
  if (a.practice) { if (!practiceOk || k.mode !== 'practice') return { ...at, paid: false }; } else {
    if (!k.key) return { ...at, paid: false };
    const d = await call(k.key, '/transaction/verify/' + encodeURIComponent(ref));
    if (d?.status !== 'success' || d.reference !== ref || d.amount !== a.cents || d.currency !== 'ZAR') return { ...at, paid: false };
    channel = String(d.channel ?? 'card').slice(0, 30);
  }
  await forAll(async q => {
    const [first] = await q('UPDATE attempt SET done = true WHERE ref = $1 AND NOT done RETURNING ref', [ref]);
    if (!first) return; // the webhook and the buyer's browser can arrive together
    if (a.fee_id) {
      const [f] = await q("UPDATE fee SET state = 'paid', paid_on = $2 WHERE id = $1 AND state = 'sent' RETURNING number", [a.fee_id, today()]);
      await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [a.store_id, 'Paystack', f ? `Subscription invoice ${f.number} paid` : 'A subscription invoice was paid twice. Refund one in Paystack.']);
      return;
    }
    const [o] = await q('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [a.order_id]);
    if (o.state !== 'waiting') { await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [a.store_id, 'Paystack', `Order ${o.number} was paid twice. Refund one payment in Paystack.`]); return; }
    const [s] = await q('UPDATE store SET next_order = next_order + 1 WHERE id = $1 RETURNING next_order - 1 AS number, name, legal_name, reg_no, vat_no, address, email, phone', [a.store_id]);
    let short = false;
    for (const i of o.items) {
      const [p] = await q('SELECT stock FROM product WHERE id = $1 FOR UPDATE', [i.id]);
      if (p?.stock == null) continue;
      if (p.stock < i.qty) short = true;
      await q('UPDATE product SET stock = greatest(stock - $2, 0) WHERE id = $1', [i.id, i.qty]);
    }
    const { number, ...seller } = s;
    await q("UPDATE orders SET state = 'paid', paid_at = now(), number = $2, seller = $3, channel = $4, short = $5 WHERE id = $1", [o.id, number, JSON.stringify(seller), channel, short]);
    await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [a.store_id, a.practice ? 'Practice' : 'Paystack', `Order ${number} paid`]);
    for (const kind of ['order_buyer', 'order_seller']) await q('INSERT INTO mail (store_id, order_id, kind) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [a.store_id, o.id, kind]);
  });
  return { ...at, paid: true };
}

const same = (want: Buffer, hex: string) => /^[0-9a-f]{128}$/.test(hex) && timingSafeEqual(want, Buffer.from(hex, 'hex'));
/** True only for a message that Paystack signed. The newer signature also carries a time, so an old message cannot be sent again. */
export function fromPaystack(raw: Buffer, h: (n: string) => string | undefined, k: { key: string; hook: string }, now = Math.floor(Date.now() / 1000)) {
  if (k.hook) {
    let t: number | null = null; const sigs: string[] = [];
    for (const part of (h('paystack-signature') ?? '').split(',')) {
      const i = part.indexOf('='); if (i < 0) continue; const n = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
      if (n === 't') { if (t !== null || !/^\d+$/.test(v)) return false; t = Number(v); } else if (n === 'v1' && v.includes(':')) sigs.push(v.slice(v.indexOf(':') + 1));
    }
    if (t === null || Math.abs(now - t) > 300) return false;
    const want = createHmac('sha512', k.hook).update(`${t}.`).update(raw).digest();
    return sigs.some(s => same(want, s));
  }
  return !!k.key && same(createHmac('sha512', k.key).update(raw).digest(), h('x-paystack-signature') ?? '');
}
/** A refund made in Paystack. Paystack is asked again before anything changes. */
export async function refunded(ref: string) {
  if (!/^noc-[0-9a-f]{32}$/.test(ref)) return;
  const { a, k } = await forAll(async q => ({ a: (await q('SELECT * FROM attempt WHERE ref = $1 AND order_id IS NOT NULL', [ref]))[0], k: await keys(q) }));
  if (!a || !k.key) return;
  const d = await call(k.key, '/transaction/verify/' + encodeURIComponent(ref));
  if (d?.status !== 'reversed') return; // part refunds leave the order as it is
  await forAll(async q => { const [o] = await q("UPDATE orders SET state = 'refunded' WHERE id = $1 AND state <> 'waiting' AND state <> 'refunded' RETURNING number", [a.order_id]); if (o) await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [a.store_id, 'Paystack', `Order ${o.number} refunded`]); });
}
