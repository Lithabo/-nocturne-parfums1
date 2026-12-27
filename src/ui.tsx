import { raw } from 'hono/html';
import type { Child } from 'hono/jsx';
import type { User } from './auth.ts';

export const day = (d: string | Date | null) => d ? new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Johannesburg' }).format(typeof d === 'string' ? new Date(d.slice(0, 10) + 'T12:00:00Z') : d) : '';
export const monthName = (d: string) => new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
export const rand = (cents: number) => 'R' + (cents / 100).toFixed(cents % 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(new Date());
export const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const about = 'Perfume from South African houses. Buy safely by card, or open your own shop and sell the scents you make.';

type P = { title: string; user?: User | null; children: Child; index?: boolean; tone?: 'dark' | 'paper'; bag?: number; practice?: boolean; note?: string; image?: string; over?: boolean; silk?: boolean };
export function Page({ title, user, children, index, tone = 'dark', bag = 0, note = about, image, over, silk }: P) {
  const u = user?.checked ? user : null;
  return <>{raw('<!doctype html>')}<html lang="en-ZA"><head>
    <meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <title>{title === 'Aroma Hub' ? 'Aroma Hub | Perfume from South African houses' : `${title} | Aroma Hub`}</title><meta name="description" content={note} />
    {(!index || process.env.REVIEW === '1') && <meta name="robots" content="noindex" />}
    {index && <><meta property="og:title" content={title} /><meta property="og:description" content={note} /><meta property="og:type" content="website" />{image && <meta property="og:image" content={(process.env.PUBLIC_URL ?? '') + image} />}</>}
    <meta name="theme-color" content="#12040a" /><link rel="icon" href="/icon.svg" type="image/svg+xml" />
    <link rel="preload" href="/fonts/italiana.woff2" as="font" type="font/woff2" crossorigin="" /><link rel="preload" href="/fonts/dm.woff2" as="font" type="font/woff2" crossorigin="" />
    <link rel="stylesheet" href="/style.css" /><script src="/site.js" defer></script></head><body class={tone + (over ? ' over' : '') + (silk ? ' silk' : '')}>
    <a class="skip" href="#main">Skip to the page</a>
    <header class="top"><div class="w"><nav id="nav" aria-label="Main"><a href="/perfumes">Perfumes</a><a href="/find">Find your scent</a><a href="/houses">Houses</a>
        <span class="more"><a href="/sell">Sell with us</a><a href="/help">Help</a>{u ? <>{u.store_id && <a href="/desk">Shop desk</a>}{u.role === 'platform' && <a href="/control">Control</a>}<form method="post" action="/logout"><button class="as-link">Log out</button></form></> : <a href="/login">Log in</a>}</span></nav>
      <a class="brand" href="/">Aroma Hub</a>
      <div class="side">{u ? <>{u.store_id && <a href="/desk">Shop desk</a>}{u.role === 'platform' && <a href="/control">Control</a>}<form method="post" action="/logout"><button class="as-link">Log out</button></form></> : <><a href="/sell">Sell with us</a><a href="/login">Log in</a></>}</div>
      <a class="bag" href="/bag" data-bag><Bagged n={bag} /></a>
      <button type="button" id="mb" aria-expanded="false" aria-controls="nav">Menu</button></div></header>
    <main id="main">{children}</main>
    <footer><div class="w"><img class="deco" src="/deco.svg" alt="" width="240" height="62" /><p class="mark" aria-hidden="true">Aroma Hub</p><div class="ft">
      <nav aria-label="Shop"><b>Shop</b><a href="/perfumes">All perfumes</a><a href="/find">Find your scent</a><a href="/houses">Perfume houses</a></nav>
      <nav aria-label="Sell"><b>Sell</b><a href="/sell">Open a shop</a><a href="/login">Log in to your shop</a></nav>
      <nav aria-label="Help"><b>Help</b><a href="/help">Delivery and returns</a><a href="/contact">Contact us</a></nav><nav aria-label="Rules"><b>Rules</b><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></div>
      <p class="end">© 2017 Lithabo Holdings. Developed by LiboTech.</p></div></footer>
    <dialog id="drawer" aria-label="Your bag"><div id="drawer-in"></div></dialog>
  </body></html></>;
}
export const Bagged = ({ n }: { n: number }) => <>Bag<span class="n" id="bagn">{n || ''}</span></>;
export const Note = ({ ok, bad }: { ok?: string | null; bad?: string | null }) => bad ? <p class="msg bad" role="alert">{bad}</p> : ok ? <p class="msg ok" role="status">{ok}</p> : null;
export function Field({ label, name, hint, optional, ...rest }: { label: string; name: string; hint?: string; optional?: boolean; [k: string]: any }) {
  return <label>{label}{optional && <span class="opt"> (optional)</span>}<input name={name} required={!optional} {...rest} />{hint && <small>{hint}</small>}</label>;
}
/** Boxes that people never see, so that robots give themselves away. */
export const Guard = () => <><p class="hp" aria-hidden="true"><label>Website<input name="website" tabindex={-1} autocomplete="off" /></label></p><input type="hidden" name="opened" value={String(Date.now())} /></>;
export const Select = ({ label, name, options, value, optional }: { label: string; name: string; options: (string | [string, string])[]; value?: string; optional?: boolean }) =>
  <label>{label}<select name={name} required={!optional}>{!optional && !value && <option value="">Choose</option>}{options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option value={v} selected={v === value}>{t}</option>; })}</select></label>;
export const src = (p: any, w: 640 | 1200 = 640) => p.picture_id ? `/pic/${p.picture_id}` : p.art ? `/img/${p.art}-${w}.webp` : null;
export const Shot = ({ p, big, eager }: { p: any; big?: boolean; eager?: boolean }) => { const s = src(p); return <span class={'shot' + (s ? '' : ' none')} data-vt={p.id}>{s ? <img src={s} srcset={p.art && !p.picture_id ? `/img/${p.art}-640.webp 640w, /img/${p.art}-1200.webp 1200w` : undefined} sizes={big ? '(min-width:900px) 50vw, 100vw' : '(min-width:900px) 33vw, 50vw'} alt={big ? p.name : ''} width="960" height="1200" loading={eager ? 'eager' : 'lazy'} /> : <span aria-hidden="true">{p.name.slice(0, 1)}</span>}</span>; };
/** A perfume in a gold arch. Our own bottles are cut out and stand free; a seller's photo fills the arch. */
export const Arch = ({ p, big, eager }: { p: any; big?: boolean; eager?: boolean }) => { const cut = p.art && !p.picture_id, s = cut ? `/img/cut-${p.art}.webp` : src(p, big ? 1200 : 640); return <span class={'arch' + (cut ? ' cut' : '') + (s ? '' : ' none')} data-vt={p.id}><span class="in">{s ? <img src={s} alt={big ? p.name : ''} loading={eager ? 'eager' : 'lazy'} /> : <span aria-hidden="true">{p.name.slice(0, 1)}</span>}</span></span>; };
export const Banner = ({ title, children }: { title: string; children?: Child }) => <div class="banner"><div class="w"><h1>{title}</h1>{children}</div></div>;
export const Card = ({ p, house, eager }: { p: any; house?: boolean; eager?: boolean }) => <a class="card" href={`/perfume/${p.shop_slug}/${p.slug}`}><Arch p={p} eager={eager} /><span class="cap"><b>{p.name}</b><small>{house ? `${p.shop}, ${p.size}` : p.size}{p.stock === 0 ? '. Sold out' : ''}</small><span>{rand(p.price_cents)}</span></span></a>;
export const Qty = ({ id, n, max = 20 }: { id: string; n: number; max?: number }) => <form method="post" action="/bag" class="qty" data-part><input type="hidden" name="id" value={id} /><button name="set" value={String(n - 1)} aria-label="One less">{raw('&minus;')}</button><span aria-live="polite">{n}</span><button name="set" value={String(n + 1)} aria-label="One more" disabled={n >= max}>+</button></form>;
export const orderWord: Record<string, string> = { waiting: 'Not paid', paid: 'Paid, to pack', sent: 'On its way', delivered: 'Delivered', refunded: 'Refunded' };
export const Pill = ({ children, on }: { children: Child; on?: boolean }) => <b class={'pill' + (on ? ' on' : '')}>{children}</b>;
