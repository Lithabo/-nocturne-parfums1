import { Hono } from 'hono';
import { setCookie } from 'hono/cookie';
import { allow, ip } from './auth.ts';
import { FindForm } from './find.tsx';
import { forAll, type Q } from './db.ts';
import { mailOn, sendMail } from './mail.ts';
import { keys, PayProblem, settle, start } from './pay.ts';
import { orderPdf } from './pdf.ts';
import { type Bag, bagText, type C, emailOf, type Env, kinds, long, notSpam, Oops, OPEN, phoneOf, provinceOf, provinces, text, uuid } from './rules.ts';
import { Arch, Banner, Card, day, Field, Guard, many, Note, Page, Qty, rand, Select, Shot, src } from './ui.tsx';

export const shop = new Hono<Env>();
export const COLS = 'p.id, p.slug, p.name, p.kind, p.size, p.price_cents, p.stock, p.story, p.top, p.heart, p.base, p.ingredients, p.picture_id, p.art, p.store_id, s.slug AS shop_slug, s.name AS shop, s.house, s.subaccount, s.delivery_cents, s.free_over_cents, s.delivery_note, s.town, s.province';
export const LIVE = `FROM product p JOIN store s ON s.id = p.store_id WHERE p.live AND ${OPEN}`;
export const count = (b: Bag) => [...b.values()].reduce((a, n) => a + n, 0);
export const base = (c: C) => ({ user: c.get('user'), bag: count(c.get('bag')) });
const save = (c: C, b: Bag) => { c.set('bag', b); setCookie(c, 'bag', bagText(b), { path: '/', httpOnly: true, sameSite: 'Lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 86400 }); };
const site = (c: C) => process.env.PUBLIC_URL ?? new URL(c.req.url).origin;

const night = [
  { id: 'juniper', when: 'When you arrive', name: 'Juniper', say: 'Cool and crisp, like the first breath of air outside the door. It is what people notice first.' },
  { id: 'cedar', when: 'While the band plays', name: 'Cedar', say: 'Dry, warm wood. The scent settles down and moves closer to your skin.' },
  { id: 'amber', when: 'On the way home', name: 'Amber', say: 'Soft, golden and slow. This is the part that is still on your scarf the next morning.' },
];
shop.get('/', async c => {
  const all = await forAll(q => q(`SELECT ${COLS} ${LIVE} ORDER BY s.house DESC, p.position, p.created_at LIMIT 60`));
  const mine = all.filter(p => p.house).slice(0, 3), others = all.filter(p => !p.house).slice(0, 6);
  return c.html(<Page title="Aroma Hub" index over {...base(c)} image="/img/hero-1600.webp">
    <section class="hero"><video id="film" data-src="/img/hero.mp4" muted loop playsinline aria-hidden="true" tabindex={-1}></video><picture><source media="(max-width:760px)" srcset="/img/tall-900.webp" /><img src="/img/hero-1600.webp" srcset="/img/hero-1600.webp 1600w, /img/hero-2600.webp 2600w" sizes="100vw" width="2600" height="1462" alt="A bottle of Nocturne on a marble table in a jazz club at night" fetchpriority="high" /></picture>
      <div class="w"><h1>The art of after dark</h1><p>Perfume for the hours when the lights go down, made by South African houses.</p><div class="row"><a class="btn" href="/perfumes">Shop perfumes</a><a class="btn line" href="/find">Find your scent</a></div></div></section>
    {mine.length > 0 && <section class="stage" id="collection"><img class="set" src="/img/stage-1600.webp" srcset="/img/stage-1000.webp 1000w, /img/stage-1600.webp 1600w, /img/stage-2600.webp 2600w" sizes="(max-width:900px) 180vw, 100vw" alt="" width="1600" height="900" loading="lazy" />
      <div class="hd"><h2>The Blue Hour</h2><p>One scent, three ways to wear it.</p></div><div class="cast">{mine.map(p => <a href={`/perfume/${p.shop_slug}/${p.slug}`} class={'on-' + (p.art ?? 'photo')} data-vt={p.id}><span class="stand">{p.art && !p.picture_id ? <img src={`/img/cut-${p.art}.webp`} alt="" loading="lazy" /> : <Arch p={p} />}</span><span class="cap"><b>{p.name.replace('The Blue Hour ', '')}</b><small>{p.size}</small><span>{rand(p.price_cents)}</span></span></a>)}</div></section>}
    <section class="night" aria-labelledby="night-h"><h2 id="night-h" class="sr">How the scent changes through the night</h2>
      {night.map((n, i) => <input type="radio" name="hour" id={'h-' + n.id} class={'r-' + n.id} checked={i === 0} />)}
      {night.map(n => <img class={'p-' + n.id} src={`/img/${n.id}-1600.webp`} srcset={`/img/${n.id}-900.webp 900w, /img/${n.id}-1600.webp 1600w`} sizes="100vw" alt="" width="1600" height="900" loading="lazy" />)}
      <div class="w">{night.map(n => <div class={'say p-' + n.id}><p class="big">{n.name}</p><p>{n.say}</p></div>)}
        <div class="hours" aria-label="Choose a part of the night">{night.map(n => <label for={'h-' + n.id} class={'l-' + n.id}>{n.when}</label>)}</div></div></section>
    <section class="silkband"><div class="w"><figure class="lady"><img src="/img/lady-900.webp" alt="A woman in a green satin dress smells the perfume on her wrist" width="900" height="1125" loading="lazy" /></figure><div><h2>Which one is yours?</h2><p class="lead">Tell us what you love. We read every perfume here and choose for you.</p><FindForm /></div></div></section>
    {others.length > 0 && <section class="band w"><div class="hd mid"><h2>From other houses</h2><p>Independent perfumers who sell on Aroma Hub. <a href="/houses">See every house</a></p></div><div class="grid">{others.map(p => <Card p={p} house />)}</div></section>}
    <section class="seller"><img src="/img/counter-1600.webp" srcset="/img/counter-900.webp 900w, /img/counter-1600.webp 1600w" sizes="100vw" alt="" width="1600" height="900" loading="lazy" /><div class="w"><h2>You make perfume. Sell it here.</h2><p>Open your own shop, upload your perfumes and set your prices. Buyers pay by card, and your share goes to your bank.</p><a class="btn" href="/sell">See how it works</a></div></section>
    <section class="band w qa"><div><img class="deco" src="/deco.svg" alt="" width="240" height="62" loading="lazy" /><h2>Good to know</h2></div><div>
      <details><summary>Is it safe to pay here?</summary><p>Yes. You pay on Paystack’s own secure page, and we never see your card number. Your bank may ask you to approve the payment in its app or with a one-time code.</p></details>
      <details><summary>Who sends my perfume?</summary><p>The house you buy from. Its name, delivery price and contact details are on its shop page and on your invoice.</p></details>
      <details><summary>Can I send something back?</summary><p>Yes. You can cancel an online order within 7 days of getting it. Read the <a href="/help">delivery and returns page</a> for how it works.</p></details>
      <details><summary>Can I send a perfume as a gift?</summary><p>Yes. Write a message at checkout and give the delivery address of the person who should get it.</p></details></div></section>
  </Page>);
});

const sorts: [string, string][] = [['', 'Newest first'], ['low', 'Lowest price first'], ['high', 'Highest price first']];
shop.get('/perfumes', async c => {
  const f = c.req.query(), q = (f.q ?? '').trim().slice(0, 60), kind = kinds.includes(f.kind ?? '') ? f.kind! : '', sort = f.sort === 'low' ? 'p.price_cents' : f.sort === 'high' ? 'p.price_cents DESC' : 's.house DESC, p.created_at DESC, p.position';
  const list = await forAll(x => x(`SELECT ${COLS} ${LIVE} AND ($1 = '' OR concat_ws(' ', p.name, s.name, p.kind, p.top, p.heart, p.base, p.story) ILIKE '%' || $1 || '%') AND ($2 = '' OR p.kind = $2) ORDER BY ${sort} LIMIT 120`, [q.replace(/[\\%_]/g, '\\$&'), kind]));
  return c.html(<Page title="Perfumes" index {...base(c)}><Banner title="Perfumes"><p>{q || kind ? `${many(list.length, 'perfume')} found.` : 'Search by a name, a house or a note you love, like amber or rose.'}</p></Banner><div class="w band first">
    <form class="find" method="get" role="search"><label>Search<input type="search" name="q" value={q} maxlength={60} /></label><Select label="Kind" name="kind" options={[['', 'Every kind'], ...kinds.map(k => [k, k] as [string, string])]} value={kind} optional /><Select label="Order" name="sort" options={sorts} value={f.sort ?? ''} optional /><button class="btn line">Show</button></form>
    {list.length ? <div class="grid">{list.map((p, i) => <Card p={p} house eager={i < 3} />)}</div> : <p class="none">Nothing matches that yet. Try one word, or <a href="/perfumes">see everything</a>.</p>}</div></Page>);
});
shop.get('/houses', async c => {
  const list = await forAll(q => q(`SELECT s.*, (SELECT count(*) FROM product p WHERE p.store_id = s.id AND p.live) AS n, x.art, x.picture_id, x.name AS pname FROM store s JOIN LATERAL (SELECT art, picture_id, name FROM product p WHERE p.store_id = s.id AND p.live ORDER BY position, created_at LIMIT 1) x ON true WHERE ${OPEN} ORDER BY s.house DESC, s.name`));
  return c.html(<Page title="Perfume houses" index {...base(c)}><Banner title="Perfume houses"><p>Each house makes, packs and sends its own perfume. We check every one before its shop opens.</p></Banner><div class="w band first">
    <div class="houses">{list.map(s => <a class="house" href={'/houses/' + s.slug}><Arch p={{ ...s, id: s.slug, name: s.pname }} /><span><b>{s.name}</b><small>{s.town}, {s.province}. {many(s.n, 'perfume')}</small></span></a>)}
      <a class="house open" href="/sell"><span class="arch none"><span class="in"><img src="/deco.svg" alt="" width="240" height="62" /></span></span><span><b>Your house here</b><small>Open a shop on Aroma Hub</small></span></a></div></div></Page>);
});
shop.get('/houses/:slug', async c => {
  const d = await forAll(async q => { const [s] = await q(`SELECT s.* FROM store s WHERE s.slug = $1 AND ${OPEN}`, [c.req.param('slug')]); return s && { s, list: await q(`SELECT ${COLS} ${LIVE} AND s.id = $1 ORDER BY p.position, p.created_at`, [s.id]) }; });
  if (!d) return c.notFound(); const { s, list } = d;
  return c.html(<Page title={s.name} index note={s.about.slice(0, 160)} {...base(c)}><Banner title={s.name}><p class="pre">{s.about}</p></Banner><div class="w band first">
    {list.length ? <div class="grid">{list.map((p, i) => <Card p={p} eager={i < 3} />)}</div> : <p class="none">This house has no perfumes on show right now.</p>}
    <dl class="facts"><div><dt>Sends from</dt><dd>{s.town}, {s.province}</dd></div><div><dt>Delivery</dt><dd>{delivery(s)}</dd></div>{s.delivery_note && <div><dt>Good to know</dt><dd>{s.delivery_note}</dd></div>}<div><dt>Questions</dt><dd><a href={'/contact?house=' + s.slug}>Write to {s.name}</a></dd></div></dl></div></Page>);
});
const delivery = (s: any) => s.delivery_cents ? `${rand(s.delivery_cents)} in South Africa${s.free_over_cents ? `, free from ${rand(s.free_over_cents)}` : ''}` : 'Free in South Africa';

shop.get('/perfume/:house/:slug', async c => {
  const d = await forAll(async q => { const [p] = await q(`SELECT ${COLS} ${LIVE} AND s.slug = $1 AND p.slug = $2`, [c.req.param('house'), c.req.param('slug')]); return p && { p, more: await q(`SELECT ${COLS} ${LIVE} AND p.id <> $1 ORDER BY (s.id = $2) DESC, p.position LIMIT 3`, [p.id, p.store_id]) }; });
  if (!d) return c.notFound(); const { p, more } = d, notes = [['First', p.top], ['Then', p.heart], ['Last', p.base]].filter(n => n[1]);
  return c.html(<Page title={p.name} index note={p.story.slice(0, 160)} image={src(p, 1200) ?? undefined} {...base(c)}><article class="product"><div class="pic"><Arch p={p} big eager /></div><div class="buy">
    <p class="by"><a href={'/houses/' + p.shop_slug}>{p.shop}</a></p><h1>{p.name}</h1><p class="price">{rand(p.price_cents)}</p><p class="story pre">{p.story}</p>
    {p.stock === 0 ? <p class="msg">Sold out for now.</p> : <form method="post" action="/bag" class="stackf" data-part><input type="hidden" name="id" value={p.id} /><button class="btn big" name="add" value="1">Add to bag</button></form>}
    {p.stock !== null && p.stock > 0 && p.stock <= 5 && <p class="soft">Only {p.stock} left.</p>}
    {notes.length > 0 && <dl class="notes">{notes.map(([k, v]) => <div><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    <dl class="facts"><div><dt>Kind</dt><dd>{p.kind}, {p.size}</dd></div><div><dt>Delivery</dt><dd>{delivery(p)}</dd></div><div><dt>Sent from</dt><dd>{p.town}, {p.province}</dd></div>{p.ingredients && <div><dt>Ingredients</dt><dd>{p.ingredients}</dd></div>}</dl>
    <p class="soft s">Pay safely by card on Paystack. Perfume contains alcohol or oils, so try a little on your skin first if you have allergies, and keep it away from children and flames.</p></div></article>
    {more.length > 0 && <section class="band w"><div class="hd mid"><h2>You may also like</h2></div><div class="grid">{more.map(m => <Card p={m} house />)}</div></section>}</Page>);
});
shop.get('/pic/:id', async c => {
  const [p] = await forAll(q => q('SELECT type, bytes FROM picture WHERE id = $1', [uuid(c.req.param('id'))]));
  return p ? c.body(p.bytes, 200, { 'Content-Type': p.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'" }) : c.notFound();
});

// The bag. It holds only what you chose; prices are always read again from the shop.
type Line = { p: any; n: number };
type Group = { s: any; lines: Line[]; goods: number; delivery: number; total: number };
async function groups(q: Q, bag: Bag): Promise<Group[]> {
  const rows = bag.size ? await q(`SELECT ${COLS} ${LIVE} AND p.id = ANY($1::uuid[]) ORDER BY s.name, p.name`, [[...bag.keys()]]) : [], by = new Map<string, Group>();
  for (const p of rows) { const g = by.get(p.store_id) ?? { s: p, lines: [], goods: 0, delivery: 0, total: 0 }; const n = Math.min(bag.get(p.id)!, p.stock ?? 20); if (!n) continue; g.lines.push({ p, n }); g.goods += n * p.price_cents; by.set(p.store_id, g); }
  return [...by.values()].map(g => { const free = g.s.free_over_cents && g.goods >= g.s.free_over_cents; g.delivery = free ? 0 : g.s.delivery_cents; g.total = g.goods + g.delivery; return g; });
}
const BagView = ({ gs }: { gs: Group[] }) => <div class="bagv"><h2 id="bag-h">Your bag</h2>{!gs.length ? <><p>Your bag is empty.</p><a class="btn" href="/perfumes">Find a perfume</a></> : gs.map(g => <section><h3>From {g.s.shop}</h3><ul>{g.lines.map(l => <li><a href={`/perfume/${l.p.shop_slug}/${l.p.slug}`}><Shot p={l.p} /></a><div><b>{l.p.name}</b><small>{l.p.size}, {rand(l.p.price_cents)} each</small><Qty id={l.p.id} n={l.n} max={l.p.stock ?? 20} /></div><b class="sum">{rand(l.p.price_cents * l.n)}</b></li>)}</ul>
  <dl class="sums"><div><dt>Delivery</dt><dd>{g.delivery ? rand(g.delivery) : 'Free'}</dd></div><div class="tot"><dt>Total</dt><dd>{rand(g.total)}</dd></div></dl>{g.delivery > 0 && g.s.free_over_cents && <p class="soft s">Spend {rand(g.s.free_over_cents - g.goods)} more with {g.s.shop} for free delivery.</p>}<a class="btn big" href={'/checkout/' + g.s.shop_slug}>Check out</a></section>)}{gs.length > 1 && <p class="soft s">Each house sends its own parcel, so you pay each one separately.</p>}</div>;
const bagPage = async (c: C) => {
  const bag = c.get('bag'), gs = await forAll(q => groups(q, bag));
  const real: Bag = new Map(gs.flatMap(g => g.lines.map(l => [l.p.id, l.n] as [string, number])));
  if (bagText(real) !== bagText(bag) && (real.size !== bag.size || count(real) !== count(bag))) save(c, real);
  if (c.req.header('x-part')) { c.header('X-Bag', String(count(real))); return c.html(<BagView gs={gs} />); }
  return c.html(<Page title="Your bag" {...base(c)} tone="paper"><div class="w one"><BagView gs={gs} /></div></Page>);
};
shop.get('/bag', bagPage);
shop.post('/bag', async c => {
  const f = await c.req.parseBody(), id = uuid(f.id), bag = new Map(c.get('bag')), now = bag.get(id) ?? 0;
  const n = f.add !== undefined ? now + 1 : Number(f.set);
  if (!Number.isInteger(n)) throw new Oops('Choose how many.');
  if (n <= 0) bag.delete(id); else { if (!bag.has(id) && bag.size >= 20) throw new Oops('Your bag is full. Check out first.'); bag.set(id, Math.min(n, 20)); }
  save(c, bag);
  return c.req.header('x-part') ? bagPage(c) : c.redirect('/bag', 303);
});

const money = async (q: Q) => { const k = await keys(q), pct = Number((await q<{ value: string }>("SELECT value FROM setting WHERE key = 'commission_pct'"))[0]?.value ?? 0); return { ...k, pct }; };
const canTake = (g: Group, mode: string) => mode === 'practice' || (mode !== 'off' && (g.s.house || !!g.s.subaccount));
export const Practice = () => <p class="msg practice" role="note">This shop is in practice. You can try everything, but no money moves and nothing is sent.</p>;
shop.get('/checkout/:house', async c => {
  const { g, k } = await forAll(async q => ({ g: (await groups(q, c.get('bag'))).find(x => x.s.shop_slug === c.req.param('house')), k: await money(q) }));
  if (!g) return c.redirect('/bag');
  const open = canTake(g, k.mode);
  return c.html(<Page title="Check out" {...base(c)} tone="paper"><div class="w checkout"><div><h1>Check out</h1>{k.mode === 'practice' && <Practice />}{k.mode === 'test' && <p class="msg practice" role="note">Card payments are being tested. Real cards are not charged.</p>}
    {!open ? <><p class="msg bad">{g.s.shop} cannot take card payments yet. Your bag is saved, so please come back soon.</p><a class="btn" href={'/contact?house=' + g.s.shop_slug}>Ask {g.s.shop}</a></> :
    <form method="post" class="stackf" data-once><Guard /><fieldset><legend>Who is buying</legend><Field label="Your name" name="name" maxlength={80} autocomplete="name" /><div class="pair"><Field label="Email" name="email" type="email" maxlength={254} autocomplete="email" hint="For your invoice" /><Field label="Phone" name="phone" type="tel" maxlength={24} autocomplete="tel" hint="For the courier" /></div></fieldset>
      <fieldset><legend>Where it must go</legend><Field label="Street address" name="address" maxlength={160} autocomplete="street-address" hint="With the complex, unit or suburb" /><div class="trip"><Field label="Town or city" name="city" maxlength={80} autocomplete="address-level2" /><Select label="Province" name="province" options={provinces} /><Field label="Postal code" name="postcode" pattern="[0-9]{4}" inputmode="numeric" maxlength={4} autocomplete="postal-code" /></div></fieldset>
      <fieldset><legend>Is it a gift?</legend><label>Message for the card<span class="opt"> (optional)</span><textarea name="gift" rows={3} maxlength={240}></textarea></label></fieldset>
      <label class="chk"><input type="checkbox" name="agree" value="yes" required /><span>I agree to the <a href="/terms" target="_blank">terms</a> and the <a href="/help" target="_blank">returns rules</a>.</span></label>
      <button class="btn big">Pay {rand(g.total)}</button><p class="soft s">You pay on Paystack’s secure page. Your bank may ask you to approve it in its app or with a one-time code. We never see your card number.</p></form>}</div>
    <aside><h2>From {g.s.shop}</h2><ul>{g.lines.map(l => <li><Shot p={l.p} /><span><b>{l.p.name}</b><small>{l.n} of {l.p.size}</small></span><b>{rand(l.n * l.p.price_cents)}</b></li>)}</ul><dl class="sums"><div><dt>Delivery</dt><dd>{g.delivery ? rand(g.delivery) : 'Free'}</dd></div><div class="tot"><dt>Total</dt><dd>{rand(g.total)}</dd></div></dl><a href="/bag">Change your bag</a></aside></div></Page>);
});
shop.post('/checkout/:house', async c => {
  if (!(await allow('checkout:' + ip(c), 20, 3600))) throw new Oops('Too many tries from this connection. Try again in an hour.');
  const f = await c.req.parseBody(); notSpam(f); if (f.agree !== 'yes') throw new Oops('Tick the box to agree to the terms.');
  const postcode = String(f.postcode ?? '').trim(); if (!/^\d{4}$/.test(postcode)) throw new Oops('A postal code has 4 numbers.');
  const buyer = { name: text(f.name, 'Your name', 80), email: emailOf(f.email), phone: phoneOf(f.phone), address: text(f.address, 'Street address', 160), city: text(f.city, 'Town or city', 80), province: provinceOf(f.province), postcode }, gift = long(f.gift, 'Message', 240, false);
  const d = await forAll(async q => {
    const g = (await groups(q, c.get('bag'))).find(x => x.s.shop_slug === c.req.param('house')), k = await money(q);
    if (!g) throw new Oops('Your bag is empty, or a perfume has just sold out.');
    if (!canTake(g, k.mode)) throw new Oops('This house cannot take card payments yet.');
    const commission = g.s.house ? 0 : Math.round(g.goods * k.pct / 100);
    await q("DELETE FROM orders WHERE state = 'waiting' AND created_at < now() - interval '30 days'"); // unpaid orders hold personal details, so they do not stay
    const [o] = await q('INSERT INTO orders (store_id, buyer, gift, items, goods_cents, delivery_cents, total_cents, commission_cents, practice) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
      [g.s.store_id, JSON.stringify(buyer), gift, JSON.stringify(g.lines.map(l => ({ id: l.p.id, name: l.p.name, size: l.p.size, cents: l.p.price_cents, qty: l.n }))), g.goods, g.delivery, g.total, commission, k.mode === 'practice']);
    return { g, k, id: o.id as string, commission };
  });
  return c.redirect(await toPay(c, { store: d.g.s.store_id, order: d.id, cents: d.g.total, email: buyer.email, mode: d.k.mode, key: d.k.key, subaccount: d.g.s.house ? null : d.g.s.subaccount, commission: d.commission }), 303);
});
export async function toPay(c: C, s: Omit<Parameters<typeof start>[0], 'back'>) {
  try { return await start({ ...s, back: site(c) + '/paid' }); }
  catch (e) { console.error('paystack.start', (e as Error).message); throw new Oops(e instanceof PayProblem && e.said ? 'Paystack could not open the payment page. Nothing was charged. Try again, or contact us.' : 'We could not reach Paystack. Nothing was charged. Try again in a minute.'); }
}
shop.get('/practice/:ref', async c => {
  const [a] = await forAll(q => q('SELECT a.*, s.name FROM attempt a JOIN store s ON s.id = a.store_id WHERE ref = $1 AND a.practice', [c.req.param('ref')])); if (!a) return c.notFound();
  return c.html(<Page title="Practice payment" {...base(c)} tone="paper"><div class="w small"><h1>Practice payment</h1><Practice /><p>When the shop is live, buyers see Paystack’s secure page here, type their card and approve the payment with their bank.</p><p class="price">{rand(a.cents)}</p><div class="row"><form method="post" action={`/practice/${a.ref}`}><button class="btn big">Approve the payment</button></form><a class="btn line" href={a.order_id ? '/order/' + a.order_id : '/desk/account'}>Cancel</a></div></div></Page>);
});
shop.post('/practice/:ref', async c => { const r = await settle(c.req.param('ref'), true); return r ? done(c, r) : c.notFound(); });
async function done(c: C, r: { order?: string; fee?: string; paid: boolean }) {
  if (r.paid) await sendMail().catch(() => {});
  if (r.fee) return c.redirect('/desk/account' + (r.paid ? '?paid=1' : ''), 303);
  if (r.paid) { // take what was just bought out of the bag, and leave the rest
    const [o] = await forAll(q => q('SELECT items FROM orders WHERE id = $1', [r.order])), bag = new Map(c.get('bag')); for (const i of o.items) bag.delete(i.id); save(c, bag);
  }
  return c.redirect(`/order/${r.order}`, 303);
}
shop.get('/paid', async c => {
  const ref = c.req.query('reference') ?? c.req.query('trxref') ?? '';
  if (!(await allow('paid:' + ip(c), 60, 600))) throw new Oops('Too many tries. Wait ten minutes, then open your order again.');
  const r = await settle(ref).catch(async e => { console.error('paystack.verify', e.message); const [a] = await forAll(q => q('SELECT order_id, fee_id FROM attempt WHERE ref = $1', [ref])); return a ? { order: a.order_id ?? undefined, fee: a.fee_id ?? undefined, paid: false } : null; });
  return r ? done(c, r) : c.notFound();
});
const findOrder = (id: string) => forAll(async q => (await q('SELECT o.*, s.slug, s.name AS shop, s.house, s.subaccount, s.email AS shop_email, s.phone AS shop_phone, (SELECT done FROM attempt WHERE order_id = o.id AND done LIMIT 1) AS was_paid FROM orders o JOIN store s ON s.id = o.store_id WHERE o.id = $1', [uuid(id)]))[0]);
shop.get('/order/:id', async c => {
  const o = await findOrder(c.req.param('id')); if (!o) return c.notFound();
  const steps = [['Paid', o.paid_at], ['Sent', o.sent_at], ['Delivered', o.delivered_at]] as const;
  return c.html(<Page title={o.number ? `Order ${o.number}` : 'Your order'} {...base(c)} tone="paper"><div class="w one order">{o.practice && <Practice />}
    {o.state === 'waiting' ? <><h1>We are waiting for your payment</h1><p class="lead">If you have just paid, it can take a minute to reach us. If the payment did not go through, you can try again. You will not be charged twice for one order without a refund.</p><div class="row"><a class="btn line" href={'/order/' + o.id}>Check again</a><form method="post" action={`/order/${o.id}/pay`} data-once><button class="btn">Pay {rand(o.total_cents)}</button></form></div></>
      : <><h1>{o.state === 'refunded' ? 'This order was refunded' : o.state === 'delivered' ? 'Your perfume has arrived' : o.state === 'sent' ? 'Your perfume is on its way' : `Thank you, ${o.buyer.name.split(' ')[0]}`}</h1><p class="lead">Order {o.number} from {o.shop}. Keep this page’s address, because it always shows where your order is.{mailOn() && o.state === 'paid' ? ` We have also emailed your invoice to ${o.buyer.email}.` : ''}</p>
        {o.state !== 'refunded' && <ol class="steps">{steps.map(([k, at]) => <li class={at ? 'on' : ''}><b>{k}</b><small>{at ? day(at) : 'Not yet'}</small></li>)}</ol>}{o.tracking && <p>Tracking: <b>{o.tracking}</b></p>}
        <div class="row"><a class="btn" href={`/order/${o.id}/invoice.pdf`}>Download invoice</a><a class="btn line" href={'/contact?house=' + o.slug}>Ask {o.shop}</a></div></>}
    <section class="box"><ul class="lines">{o.items.map((i: any) => <li><span><b>{i.name}</b><small>{i.qty} of {i.size}</small></span><b>{rand(i.cents * i.qty)}</b></li>)}</ul><dl class="sums"><div><dt>Delivery</dt><dd>{o.delivery_cents ? rand(o.delivery_cents) : 'Free'}</dd></div><div class="tot"><dt>Total</dt><dd>{rand(o.total_cents)}</dd></div></dl></section>
    <p class="soft">Going to {o.buyer.address}, {o.buyer.city}, {o.buyer.province}, {o.buyer.postcode}.{o.gift && ` Card message: “${o.gift}”`}</p></div></Page>);
});
shop.post('/order/:id/pay', async c => {
  if (!(await allow('checkout:' + ip(c), 20, 3600))) throw new Oops('Too many tries from this connection. Try again in an hour.');
  const o = await findOrder(c.req.param('id')); if (!o) return c.notFound(); if (o.state !== 'waiting') return c.redirect('/order/' + o.id, 303);
  const last = await forAll(q => q('SELECT ref FROM attempt WHERE order_id = $1 AND NOT practice ORDER BY created_at DESC LIMIT 1', [o.id]));
  if (last[0]) { const r = await settle(last[0].ref).catch(() => null); if (r?.paid) return done(c, r); } // the first payment may have gone through after all
  const k = await forAll(money); if (!canTake({ s: o } as Group, k.mode) || (k.mode === 'practice') !== o.practice) throw new Oops('This order can no longer be paid. Please order again.');
  return c.redirect(await toPay(c, { store: o.store_id, order: o.id, cents: o.total_cents, email: o.buyer.email, mode: k.mode, key: k.key, subaccount: o.house ? null : o.subaccount, commission: o.commission_cents }), 303);
});
shop.get('/order/:id/invoice.pdf', async c => { const o = await findOrder(c.req.param('id')); return o?.number ? c.body(new Uint8Array(await orderPdf(o)), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Invoice ${o.number}.pdf"` }) : c.notFound(); });

shop.get('/contact', async c => {
  const list = await forAll(q => q(`SELECT s.slug, s.name, s.house FROM store s WHERE ${OPEN} ORDER BY s.house DESC, s.name`)), to = list.find(s => s.slug === c.req.query('house')) ?? list[0];
  return c.html(<Page title="Contact us" index {...base(c)} tone="paper"><div class="w small"><h1>Contact us</h1><p class="lead">Ask about a perfume, an order or selling on Aroma Hub. For an order, write to the house you bought from.</p>{c.req.query('sent') ? <Note ok="Thank you. Your message has been sent, and you will get an answer by email." /> : <form method="post" class="stackf" data-once><Guard />{list.length > 0 && <Select label="Who is it for?" name="house" options={list.map(s => [s.slug, s.name] as [string, string])} value={to.slug} />}<Field label="Your name" name="name" maxlength={80} autocomplete="name" /><Field label="Your email" name="email" type="email" maxlength={254} autocomplete="email" /><label>Message<textarea name="message" rows={6} maxlength={2000} required></textarea></label><button class="btn big">Send message</button></form>}<p class="soft">Or phone or WhatsApp LiboTech on <a href="https://wa.me/27764746836">076 474 6836</a>.</p></div></Page>);
});
shop.post('/contact', async c => {
  if (!(await allow('contact:' + ip(c), 6, 3600))) throw new Oops('Too many messages from this connection. Try again in an hour.');
  const f = await c.req.parseBody(); notSpam(f); const name = text(f.name, 'Your name', 80), email = emailOf(f.email), message = long(f.message, 'Message', 2000);
  await forAll(async q => { const [s] = await q(`SELECT s.id FROM store s WHERE s.slug = $1 AND ${OPEN}`, [String(f.house ?? '')]); if (!s) throw new Oops('Choose who your message is for.'); await q('INSERT INTO enquiry (store_id, name, email, message) VALUES ($1,$2,$3,$4)', [s.id, name, email, message]); });
  return c.redirect('/contact?sent=1', 303);
});
