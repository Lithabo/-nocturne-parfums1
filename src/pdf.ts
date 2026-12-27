import { PDFDocument, rgb, StandardFonts, type PDFFont } from 'pdf-lib';
import { day, monthName, rand } from './ui.tsx';
const ink = rgb(0.03, 0.07, 0.17), soft = rgb(0.38, 0.41, 0.5), line = rgb(0.82, 0.84, 0.88), brass = rgb(0.72, 0.49, 0.16);
const plain = (s: string) => s.replace(/\u00a0/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e\u00a1-\u00ff]/g, '?');
function wrap(s: string, f: PDFFont, size: number, w: number) {
  const out: string[] = []; let l = '';
  for (const word of plain(s).split(/\s+/)) { const n = l ? l + ' ' + word : word; if (f.widthOfTextAtSize(n, size) > w && l) { out.push(l); l = word; } else l = n; }
  return l ? [...out, l] : out;
}
type Doc = { title: string; number: string; date: string; status: string; from: string[]; to: string[]; rows: { what: string; qty: number; each: number; total: number }[]; sums: [string, string][]; total: string; notes: string[] };
async function make(d: Doc) {
  const pdf = await PDFDocument.create(), n = await pdf.embedFont(StandardFonts.Helvetica), b = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(`${d.title} ${d.number}`); pdf.setProducer('Aroma Hub'); pdf.setCreator('Aroma Hub');
  let p = pdf.addPage([595.28, 841.89]), y = 780; const L = 56, R = 539;
  const put = (s: string, x: number, at: number, o: { f?: PDFFont; s?: number; c?: any; r?: boolean } = {}) => { const f = o.f ?? n, size = o.s ?? 10, t = plain(s); p.drawText(t, { x: o.r ? x - f.widthOfTextAtSize(t, size) : x, y: at, size, font: f, color: o.c ?? ink }); };
  put(d.title, L, y, { f: b, s: 24 }); put(d.status, R, y + 4, { f: b, s: 11, c: brass, r: true });
  put(`Number ${d.number}`, L, y -= 24, { c: soft }); put(d.date, R, y, { c: soft, r: true });
  y -= 40; const top = y; put('From', L, y, { c: soft, s: 9 }); put('To', 310, y, { c: soft, s: 9 });
  const col = (rows: string[], x: number) => { let at = top - 16; rows.filter(Boolean).forEach((r, i) => wrap(r, i ? n : b, 10, 220).forEach(l => { put(l, x, at, { f: i ? n : b }); at -= 14; })); return at; };
  y = Math.min(col(d.from, L), col(d.to, 310)) - 24;
  const rule = () => p.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.7, color: line });
  const head = () => { put('Item', L, y, { c: soft, s: 9 }); put('Quantity', 370, y, { c: soft, s: 9, r: true }); put('Each', 455, y, { c: soft, s: 9, r: true }); put('Total', R, y, { c: soft, s: 9, r: true }); y -= 8; rule(); y -= 18; };
  head();
  for (const r of d.rows) {
    const ls = wrap(r.what, n, 10, 250); if (y - ls.length * 14 < 200) { p = pdf.addPage([595.28, 841.89]); y = 780; head(); }
    put(String(r.qty), 370, y, { r: true }); put(rand(r.each), 455, y, { r: true }); put(rand(r.total), R, y, { r: true });
    ls.forEach(l => { put(l, L, y); y -= 14; }); y -= 4; rule(); y -= 18;
  }
  for (const [k, v] of d.sums) { put(k, 455, y, { c: soft, r: true }); put(v, R, y, { r: true }); y -= 17; }
  y -= 8; put('Total', 440, y, { f: b, s: 13, r: true }); put(d.total, R, y, { f: b, s: 13, r: true }); y -= 40;
  for (const t of d.notes) for (const l of wrap(t, n, 9.5, 480)) { put(l, L, y, { c: soft, s: 9.5 }); y -= 14; }
  return Buffer.from(await pdf.save());
}
export const vatOf = (cents: number) => Math.round((cents * 15) / 115);
/** The invoice a buyer gets. It is a tax invoice only when the seller is registered for VAT. */
export const orderPdf = (o: any) => make({
  title: o.seller.vat_no ? 'Tax invoice' : 'Invoice', number: `${o.slug.toUpperCase()}-${o.number}`, date: day(o.paid_at), status: o.practice ? 'Practice, not a real sale' : o.state === 'refunded' ? 'Refunded' : 'Paid',
  from: [o.seller.legal_name, o.seller.legal_name === o.seller.name ? '' : `Trading as ${o.seller.name}`, o.seller.address, o.seller.reg_no && `Registration ${o.seller.reg_no}`, o.seller.vat_no && `VAT number ${o.seller.vat_no}`, o.seller.email, o.seller.phone],
  to: [o.buyer.name, o.buyer.address, `${o.buyer.city}, ${o.buyer.province}, ${o.buyer.postcode}`, o.buyer.email, o.buyer.phone],
  rows: o.items.map((i: any) => ({ what: `${i.name}, ${i.size}`, qty: i.qty, each: i.cents, total: i.cents * i.qty })),
  sums: [['Perfumes', rand(o.goods_cents)], ['Delivery', o.delivery_cents ? rand(o.delivery_cents) : 'Free'], ...(o.seller.vat_no ? [['VAT at 15%, included', rand(vatOf(o.total_cents))] as [string, string]] : [])],
  total: rand(o.total_cents), notes: [`Bought on Aroma Hub and sold by ${o.seller.legal_name}.`, o.practice ? 'This was made while the shop was in practice. No money was paid.' : `Paid by ${o.channel === 'card' ? 'card' : String(o.channel).replace(/_/g, ' ')} through Paystack.`],
});
export const feeNo = (n: number) => 'NOC-' + String(n).padStart(4, '0');
export const feePdf = (f: any, s: any, vat?: string) => make({
  title: vat ? 'Tax invoice' : 'Invoice', number: feeNo(f.number), date: day(f.created_at), status: f.state === 'paid' ? `Paid on ${day(f.paid_on)}` : f.state === 'cancelled' ? 'Cancelled' : `Pay by ${day(f.due)}`,
  from: ['Lithabo Holdings', 'For Aroma Hub', vat ? `VAT number ${vat}` : '', 'info@libotech.ai', '076 474 6836'], to: [s.legal_name, s.legal_name === s.name ? '' : `Trading as ${s.name}`, s.address, s.vat_no && `VAT number ${s.vat_no}`, s.email],
  rows: [{ what: `Your shop on Aroma Hub, ${monthName(f.month)}`, qty: 1, each: f.total_cents, total: f.total_cents }], sums: vat ? [['VAT at 15%, included', rand(vatOf(f.total_cents))]] : [], total: rand(f.total_cents),
  notes: f.state === 'sent' ? ['Pay by card in your shop desk, under Account.'] : [],
});
