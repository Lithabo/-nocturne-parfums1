import { forAll } from './db.ts';
import { orderPdf } from './pdf.ts';
import { rand } from './ui.tsx';
/** Emails wait in the database until RESEND_API_KEY and MAIL_FROM are set, so none is lost. */
export const mailOn = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
const site = () => process.env.PUBLIC_URL ?? 'http://localhost:3000';
export async function sendMail(max = 6) {
  if (!mailOn()) return;
  for (let i = 0; i < max; i++) {
    const job = await forAll(async q => (await q(`UPDATE mail SET tries = tries + 1, next_try = now() + interval '2 minutes' * power(3, tries) WHERE id = (
      SELECT id FROM mail WHERE sent_at IS NULL AND tries < 6 AND next_try <= now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`))[0]);
    if (!job) return;
    try {
      const o = await forAll(async q => (await q('SELECT o.*, s.slug, s.name AS shop, s.email AS shop_email FROM orders o JOIN store s ON s.id = o.store_id WHERE o.id = $1', [job.order_id]))[0]);
      if (!o?.number) continue;
      const list = o.items.map((x: any) => `${x.qty} x ${x.name}`).join('\n'), first = String(o.buyer.name).split(' ')[0], link = `${site()}/order/${o.id}`, tag = o.practice ? '[Practice] ' : '';
      const m = job.kind === 'order_buyer' ? { to: o.buyer.email, reply_to: o.shop_email, subject: `${tag}Your order ${o.number} from ${o.shop}`, text: `Hello ${first},\n\nThank you. ${o.shop} has your order and will pack it next.\n\n${list}\n\nTotal ${rand(o.total_cents)}\n\nFollow your order here:\n${link}\n\nYour invoice is attached.\n\nAroma Hub` }
        : job.kind === 'order_sent' ? { to: o.buyer.email, reply_to: o.shop_email, subject: `${tag}Your order ${o.number} is on its way`, text: `Hello ${first},\n\n${o.shop} has sent your order.\n${o.tracking ? `\nTracking: ${o.tracking}\n` : ''}\nFollow it here:\n${link}\n\nAroma Hub` }
        : { to: o.shop_email, reply_to: o.buyer.email, subject: `${tag}New order ${o.number}, ${rand(o.total_cents)}`, text: `You have a new paid order.\n\n${list}\n\nPack it from your shop desk:\n${site()}/desk/order/${o.id}\n\nAroma Hub` };
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'nocturne-' + job.id },
        body: JSON.stringify({ from: process.env.MAIL_FROM, ...m, ...(job.kind === 'order_buyer' ? { attachments: [{ filename: `Invoice ${o.number}.pdf`, content: (await orderPdf(o)).toString('base64') }] } : {}) }), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error('Resend ' + r.status);
      await forAll(q => q('UPDATE mail SET sent_at = now() WHERE id = $1', [job.id]));
    } catch (e) { console.error('mail', job.id, (e as Error).message); }
  }
}
