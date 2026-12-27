import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie } from 'hono/cookie';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { raw } from 'hono/html';
import { secureHeaders } from 'hono/secure-headers';
import QRCode from 'qrcode';
import { allow, hash, ip, matches, signIn, signOut, useCode, whoIs, type User } from './auth.ts';
import { control } from './control.tsx';
import { forAll } from './db.ts';
import { desk } from './desk.tsx';
import { find } from './find.tsx';
import { sendMail } from './mail.ts';
import { encryptSecret, generateRecoveryCodes, generateSecret, otpauthUri } from './mfa.ts';
import { fromPaystack, keys, refunded, settle } from './pay.ts';
import { type C, emailOf, type Env, newPassword, notSpam, Oops, phoneOf, provinceOf, provinces, readBag, slugOf, text } from './rules.ts';
import { base, shop } from './shop.tsx';
import { Field, Guard, Note, Page, rand, Select } from './ui.tsx';
import { Help, Privacy, RULES, Terms } from './words.tsx';

export const app = new Hono<Env>();
app.use(secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'"], connectSrc: ["'self'"], mediaSrc: ["'self'"], formAction: ["'self'", 'https://checkout.paystack.com', 'https://paystack.com'], baseUri: ["'none'"], frameAncestors: ["'none'"] },
  xFrameOptions: 'DENY', referrerPolicy: 'strict-origin-when-cross-origin', permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [] },
}));
// Paystack posts here from its own computers, so this comes before the same-site check. Its signature is the proof.
app.post('/hooks/paystack', bodyLimit({ maxSize: 256 * 1024 }), async c => {
  const body = Buffer.from(await c.req.arrayBuffer()), k = await forAll(keys);
  if (!fromPaystack(body, n => c.req.header(n), k)) return c.text('Not from Paystack', 401);
  let e: any; try { e = JSON.parse(body.toString('utf8')); } catch { return c.text('Bad', 400); }
  if (e?.event === 'charge.success') { const r = await settle(String(e.data?.reference ?? '')); if (r?.paid) await sendMail().catch(() => {}); }
  if (e?.event === 'refund.processed') await refunded(String(e.data?.transaction_reference ?? e.data?.transaction?.reference ?? ''));
  return c.text('ok');
});
// A daily job sends emails that failed earlier. Vercel sends CRON_SECRET with it.
app.get('/hooks/daily', async c => { if (!process.env.CRON_SECRET || c.req.header('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return c.notFound(); await sendMail(40); return c.text('ok'); });
// Behind Vercel the request arrives as http, so compare the host.
app.use(csrf({ origin: (o, c) => { try { return new URL(o).host === (c.req.header('host') ?? new URL(c.req.url).host); } catch { return false; } } }));
const small = bodyLimit({ maxSize: 64 * 1024 }), withPicture = bodyLimit({ maxSize: 2 * 1024 * 1024 });
app.use((c, next) => (c.req.path.startsWith('/desk/perfume') ? withPicture : small)(c, next));
app.use(async (c, next) => {
  c.set('user', await whoIs(c)); c.set('bag', readBag(getCookie(c, 'bag')));
  await next();
  if (!c.req.path.startsWith('/pic/')) c.header('Cache-Control', 'private, no-store');
});
const FREE = ['/login/code', '/logout', '/password', '/security', '/security/start'];
app.use(async (c, next) => {
  const u = c.get('user'), path = c.req.path;
  if (u && /^\/(desk|control|password|security)/.test(path)) {
    if (!u.checked) return c.redirect('/login/code');
    if (u.must_change && !FREE.includes(path)) return c.redirect('/password');
    if (u.role === 'platform' && !u.mfa_on && !u.must_change && !FREE.includes(path)) return c.redirect('/security'); // the control page is never open with only a password
  }
  await next();
});
app.onError((e, c) => {
  if (e instanceof HTTPException) return e.getResponse();
  const known = e instanceof Oops; if (!known) console.error(e);
  if (c.req.header('x-part')) return c.text(known ? e.message : 'We could not do that. Try again.', known ? 400 : 500);
  return c.html(<Page title="Something went wrong" user={c.get('user')} tone="paper"><div class="w small"><h1>{known ? 'Not done yet' : 'Something went wrong'}</h1><Note bad={known ? e.message : 'We could not do that. Try again in a minute.'} /><p>Go back in your browser. What you typed should still be there.</p></div></Page>, known ? 400 : 500);
});
app.notFound(c => c.html(<Page title="Page not found" user={c.get('user')} tone="paper"><div class="w small"><h1>We cannot find that page</h1><p class="lead">It may have moved, or the perfume may be off the shelf.</p><a class="btn" href="/perfumes">See all perfumes</a></div></Page>, 404));

app.get('/help', c => c.html(<Help {...base(c)} />)); app.get('/privacy', c => c.html(<Privacy {...base(c)} />)); app.get('/terms', c => c.html(<Terms {...base(c)} />));

app.get('/sell', async c => {
  const s = Object.fromEntries((await forAll(q => q("SELECT key, value FROM setting WHERE key IN ('fee_cents','commission_pct','trial_days')"))).map(r => [r.key, Number(r.value)]));
  return c.html(<Page title="Sell your perfume" index {...base(c)} over image="/img/counter-1600.webp"><section class="seller top1"><img src="/img/counter-1600.webp" srcset="/img/counter-900.webp 900w, /img/counter-1600.webp 1600w" sizes="100vw" alt="" width="1600" height="900" /><div class="w"><h1>Sell your perfume on Aroma Hub</h1><p>Your own shop page, card payments, invoices and orders, looked after by us. You make the scent.</p><a class="btn" href="/sell/join">Open a shop</a></div></section>
    <section class="band w"><div class="hd mid"><img class="deco" src="/deco.svg" alt="" width="240" height="62" /><h2>From your table to their door</h2></div><ol class="acts">
      <li><div><h3>Register your house</h3><p>Fill in one form. You get your own shop desk straight away. We phone you to check who you are before buyers can see your shop.</p><a class="btn" href="/sell/join">Register</a></div><div class="mock" aria-hidden="true"><p>Open a shop</p><span>Shop name<i>Mist and Marula</i></span><span>Town or city<i>Polokwane</i></span><u>Send to Aroma Hub</u></div></li>
      <li><div><h3>Upload your perfumes</h3><p>In your shop desk, open Perfumes and press “Add a perfume”. Choose a photo from your phone, then type the notes, the size and the price. Stuck for words? Press “Write it for me”, and check what it says.</p></div><div class="mock" aria-hidden="true"><p>Add a perfume</p><span class="up"><img src="/img/cut-solid.webp" alt="" width="90" loading="lazy" /><em>Choose a photo</em></span><span>Name<i>Marula Night</i></span><span>Price<i>R450</i></span><u>Save perfume</u></div></li>
      <li><div><h3>Get paid and send</h3><p>The buyer pays by card. You see the order and the address, print the invoice and send the parcel. Your share goes to your bank account.</p></div><div class="mock" aria-hidden="true"><p>Orders</p><span>1001, Zanele D.<i>R450, paid</i></span><span>1002, Sipho M.<i>R900, paid</i></span><u>Mark as sent</u></div></li></ol></section>
    <section class="band w costs" id="price"><div class="hd mid"><h2>What it costs</h2><p>{s.fee_cents ? <>{rand(s.fee_cents)} a month{s.commission_pct ? `, and ${s.commission_pct}% of the perfumes you sell` : ', and nothing on top of each sale'}. {s.trial_days ? `Your first ${s.trial_days} days are free.` : ''}</> : 'We agree the price with you before you pay anything.'} Paystack also takes its own small charge from each card payment.</p></div><a class="btn" href="/sell/join">Open a shop</a></section></Page>);
});
app.get('/sell/join', c => c.html(<Page title="Open a shop" index {...base(c)} tone="paper"><div class="w small"><h1>Open a shop</h1><p class="lead">For perfume makers and shops in South Africa. We check each one, so nothing is for sale until we have spoken to you.</p>
  <form method="post" class="stackf" data-once><Guard /><fieldset><legend>Your house</legend><Field label="Shop name" name="shop" maxlength={60} hint="Buyers will see this" /><Field label="Registered business name, or your own full name" name="legal" maxlength={120} hint="This goes on invoices" /><div class="pair"><Field label="Town or city" name="town" maxlength={80} /><Select label="Province" name="province" options={provinces} /></div><label>What do you make?<textarea name="about" rows={4} maxlength={600} required></textarea></label></fieldset>
    <fieldset><legend>You</legend><div class="pair"><Field label="Your name" name="name" maxlength={80} autocomplete="name" /><Field label="Phone" name="phone" type="tel" maxlength={24} autocomplete="tel" /></div><Field label="Email" name="email" type="email" maxlength={254} autocomplete="email" /><Field label="Choose a password" name="password" type="password" minlength={12} maxlength={200} autocomplete="new-password" hint="At least 12 characters. Three or four random words work well." /></fieldset>
    <label class="chk"><input type="checkbox" name="agree" value="yes" required /><span>I may sign up this business. The perfumes are ours to sell, and we agree to the <a href="/terms" target="_blank">terms</a> and <a href="/privacy" target="_blank">privacy rules</a>.</span></label><button class="btn big">Send to Aroma Hub</button></form></div></Page>));
const taken = ['nocturne', 'aroma-hub', 'aromahub', 'admin', 'control', 'desk', 'libotech', 'lithabo', 'paystack', 'support', 'help'];
app.post('/sell/join', async c => {
  if (!(await allow('join:' + ip(c), 5, 3600))) throw new Oops('Too many tries from this connection. Try again in an hour.');
  const f = await c.req.parseBody(); notSpam(f); if (f.agree !== 'yes') throw new Oops('Tick the box to agree to the terms.');
  const name = text(f.shop, 'Shop name', 60), slug = slugOf(name); if (slug.length < 2) throw new Oops('Use a shop name with letters.'); if (taken.some(t => slug === t || slug.startsWith('nocturne') || slug.startsWith('aroma-hub') || slug.startsWith('aromahub'))) throw new Oops('Please choose another shop name.');
  const v = { legal: text(f.legal, 'Registered business name'), town: text(f.town, 'Town', 80), province: provinceOf(f.province), about: text(f.about, 'What you make', 600), who: text(f.name, 'Your name', 80), phone: phoneOf(f.phone), email: emailOf(f.email) }, pw = await hash(newPassword(f.password));
  const id = await forAll(async q => {
    if ((await q('SELECT 1 FROM person WHERE email = $1', [v.email])).length) throw new Oops('That email already has an account. Log in instead.');
    if ((await q('SELECT 1 FROM store WHERE slug = $1 OR lower(name) = lower($2)', [slug, name])).length) throw new Oops('A shop already uses that name. Please choose another.');
    const [s] = await q('INSERT INTO store (slug, name, about, town, province, phone, email, legal_name, agreed_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id', [slug, name, v.about, v.town, v.province, v.phone, v.email, v.legal, RULES]);
    const [p] = await q("INSERT INTO person (store_id, role, name, email, password_hash) VALUES ($1,'owner',$2,$3,$4) RETURNING id", [s.id, v.who, v.email, pw]);
    await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [s.id, v.who, 'Asked to open a shop']); return p.id as string;
  });
  await signIn(c, id, true); return c.redirect('/desk', 303);
});

const home = (u: User) => u.role === 'platform' ? '/control' : '/desk';
const Login = ({ c, bad }: { c: C; bad?: string }) => <Page title="Log in" {...base(c)} tone="paper"><div class="w small"><h1>Log in</h1><p class="lead">For perfume houses that sell on Aroma Hub. Buyers do not need an account.</p><Note bad={bad} /><form method="post" action="/login" class="stackf"><Field label="Email" name="email" type="email" autocomplete="username" maxlength={254} /><Field label="Password" name="password" type="password" autocomplete="current-password" maxlength={200} /><button class="btn big">Log in</button></form><p class="soft">Forgot your password? Phone or WhatsApp LiboTech on 076 474 6836. New here? <a href="/sell/join">Open a shop</a>.</p></div></Page>;
app.get('/login', c => { const u = c.get('user'); return u ? c.redirect(u.checked ? home(u) : '/login/code') : c.html(<Login c={c} />); });
app.post('/login', async c => {
  const f = await c.req.parseBody(), email = String(f.email ?? '').trim().toLowerCase().slice(0, 254), pw = String(f.password ?? '').slice(0, 200);
  if (!(await allow('login:' + email, 8, 900)) || !(await allow('login-ip:' + ip(c), 40, 900))) return c.html(<Login c={c} bad="Too many tries. Wait 15 minutes, then try again." />, 429);
  const [p] = await forAll(q => q('SELECT id, role, password_hash, mfa_on FROM person WHERE email = $1', [email]));
  if (!(await matches(pw, p?.password_hash))) return c.html(<Login c={c} bad="That email and password do not match." />, 401);
  if (!p.mfa_on) await forAll(q => q('DELETE FROM hit WHERE key = $1', ['login:' + email]));
  await signIn(c, p.id, !p.mfa_on); return c.redirect(p.mfa_on ? '/login/code' : p.role === 'platform' ? '/control' : '/desk', 303);
});
const Code = ({ c, bad }: { c: C; bad?: string }) => <Page title="Your code" {...base(c)} tone="paper"><div class="w small"><h1>Type your code</h1><p class="lead">Open your authenticator app and type the 6 numbers for Aroma Hub.</p><Note bad={bad} /><form method="post" action="/login/code" class="stackf"><Field label="Code" name="code" autocomplete="one-time-code" maxlength={20} autofocus hint="No phone with you? Type one of your recovery codes." /><button class="btn big">Continue</button></form><form method="post" action="/logout"><button class="as-link">Log in as somebody else</button></form></div></Page>;
app.get('/login/code', c => { const u = c.get('user'); return !u ? c.redirect('/login') : u.checked ? c.redirect(home(u)) : c.html(<Code c={c} />); });
app.post('/login/code', async c => {
  const u = c.get('user'); if (!u) return c.redirect('/login'); if (u.checked) return c.redirect(home(u));
  if (!(await allow('code:' + u.id, 6, 900))) { await signOut(c); return c.html(<Login c={c} bad="Too many wrong codes. Wait 15 minutes, then log in again." />, 429); }
  if (!(await useCode(u.id, String((await c.req.parseBody()).code ?? '')))) return c.html(<Code c={c} bad="That code did not work. Wait for a new one and try again." />, 401);
  await forAll(q => q('DELETE FROM hit WHERE key = ANY($1)', [['code:' + u.id, 'login:' + u.email]])); await signIn(c, u.id, true); return c.redirect(home(u), 303);
});
app.post('/logout', async c => { await signOut(c); return c.redirect('/', 303); });

const Password = ({ c, u, bad, ok }: { c: C; u: User; bad?: string; ok?: string }) => <Page title="Password" {...base(c)} tone="paper"><div class="w small"><h1>{u.must_change ? 'Choose your own password' : 'Change your password'}</h1><Note bad={bad} ok={ok} /><form method="post" action="/password" class="stackf"><Field label="Password now" name="now" type="password" autocomplete="current-password" maxlength={200} /><Field label="New password" name="next" type="password" minlength={12} maxlength={200} autocomplete="new-password" hint="At least 12 characters. Three or four random words work well." /><button class="btn big">Save password</button></form>{ok && <a href={home(u)}>Continue</a>}</div></Page>;
app.get('/password', c => { const u = c.get('user'); return u ? c.html(<Password c={c} u={u} />) : c.redirect('/login'); });
app.post('/password', async c => {
  const u = c.get('user'); if (!u) return c.redirect('/login'); if (!(await allow('password:' + u.id, 8, 900))) throw new Oops('Too many tries. Wait 15 minutes.');
  const f = await c.req.parseBody(), [p] = await forAll(q => q('SELECT password_hash FROM person WHERE id = $1', [u.id]));
  if (!(await matches(String(f.now ?? ''), p.password_hash))) return c.html(<Password c={c} u={u} bad="That is not your password now." />, 400);
  const next = newPassword(f.next); if (next === f.now) throw new Oops('Choose a password that is different from the old one.'); const h = await hash(next);
  await forAll(async q => { await q('UPDATE person SET password_hash = $1, must_change = false WHERE id = $2', [h, u.id]); await q('DELETE FROM session WHERE person_id = $1 AND id <> $2', [u.id, u.session]); });
  return c.html(<Password c={c} u={{ ...u, must_change: false }} ok="Password changed. Everywhere else you were logged in is logged out." />);
});

// The second step: a code from an authenticator app.
app.get('/security', async c => {
  const u = c.get('user'); if (!u) return c.redirect('/login');
  if (u.mfa_on) return c.html(<Page title="Security" {...base(c)} tone="paper"><div class="w small"><h1>Your account is protected</h1><p class="lead">Each time you log in, we ask for your password and then a code from your phone.</p><p>New phone? Set it up again with a code from the old one, or with a recovery code.</p><form method="post" action="/security/start" class="stackf"><Field label="Code now" name="code" maxlength={20} autocomplete="one-time-code" /><button class="btn">Set up a new phone</button></form><p><a href={home(u)}>Back</a></p></div></Page>);
  return c.html(<Page title="Security" {...base(c)} tone="paper"><div class="w small"><h1>Protect your account</h1><p class="lead">{u.role === 'platform' ? 'The control page needs a second lock, the same as LiboTech.ai.' : 'Add a second lock, so that a stolen password is not enough to get into your shop.'} You need a free authenticator app on your phone, like Google Authenticator or Microsoft Authenticator.</p><form method="post" action="/security/start"><button class="btn big">Start</button></form></div></Page>);
});
app.post('/security/start', async c => {
  const u = c.get('user'); if (!u) return c.redirect('/login');
  if (u.mfa_on) { if (!(await allow('code:' + u.id, 6, 900)) || !(await useCode(u.id, String((await c.req.parseBody()).code ?? '')))) throw new Oops('That code did not work. Wait for a new one and try again.'); }
  const secret = generateSecret(); // the old phone keeps working until the new one is confirmed
  await forAll(q => q("INSERT INTO setting VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = excluded.value", ['mfa-new:' + u.id, encryptSecret(secret, u.id)]));
  return c.html(await scan(c, u, secret));
});
async function scan(c: C, u: User, secret: string, bad?: string) {
  const qr = await QRCode.toString(otpauthUri(secret, u.email), { type: 'svg', margin: 0 });
  return <Page title="Scan this" {...base(c)} tone="paper"><div class="w small"><h1>Scan this with your app</h1><Note bad={bad} /><div class="qr">{raw(qr)}</div><p>Cannot scan? Type this key into the app: <b class="code">{secret.match(/.{1,4}/g)!.join(' ')}</b></p><form method="post" action="/security" class="stackf"><Field label="The 6 numbers your app shows" name="code" inputmode="numeric" maxlength={8} autocomplete="one-time-code" /><button class="btn big">Turn it on</button></form></div></Page>;
}
app.post('/security', async c => {
  const u = c.get('user'); if (!u) return c.redirect('/login'); if (!(await allow('code:' + u.id, 12, 900))) throw new Oops('Too many tries. Wait 15 minutes.');
  const { decryptSecret, verifyTotp } = await import('./mfa.ts'), [n] = await forAll(q => q('SELECT value FROM setting WHERE key = $1', ['mfa-new:' + u.id])); if (!n) return c.redirect('/security');
  const secret = decryptSecret(n.value, u.id), step = verifyTotp(secret, String((await c.req.parseBody()).code ?? ''));
  if (step === null) return c.html(await scan(c, u, secret, 'Those numbers did not match. Wait for new ones and try again.'), 400);
  const codes = generateRecoveryCodes(8);
  await forAll(async q => { await q('UPDATE person SET mfa_secret = $2, mfa_on = true, mfa_step = $3, backup = $4 WHERE id = $1', [u.id, encryptSecret(secret, u.id), step, codes.hashed]); await q('DELETE FROM setting WHERE key = $1', ['mfa-new:' + u.id]); await q('DELETE FROM hit WHERE key = $1', ['code:' + u.id]); await q('DELETE FROM session WHERE person_id = $1 AND id <> $2', [u.id, u.session]); await q('INSERT INTO log (store_id, who, what) VALUES ($1,$2,$3)', [u.store_id, u.name, 'Turned on the second lock']); });
  return c.html(<Page title="Recovery codes" {...base(c)} tone="paper"><div class="w small"><h1>Write these down</h1><p class="lead">If you lose your phone, one of these gets you in. Each works once. We cannot show them again.</p><ul class="codes">{codes.plain.map(x => <li class="code">{x}</li>)}</ul><a class="btn big" href={home(u)}>I have written them down</a></div></Page>);
});
app.route('/find', find);
app.route('/', shop);
app.route('/desk', desk);
app.route('/control', control);
export default app;
