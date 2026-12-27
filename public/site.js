{
const $ = (s, r = document) => r.querySelector(s), top = $('.top'), mb = $('#mb'), drawer = $('#drawer'), inner = $('#drawer-in'), n = $('#bagn');
mb.onclick = () => { const o = top.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.textContent = o ? 'Close' : 'Menu'; };
if (document.body.classList.contains('over')) { const f = () => top.classList.toggle('solid', scrollY > 40); addEventListener('scroll', f, { passive: true }); f(); }
// The photo you press glides into place on the next page.
const vt = { hit: null };
addEventListener('click', e => { const s = e.target.closest?.('a.card, a.house, .cast a, .picks a')?.querySelector('.arch, .stand'); vt.hit = s || null; });
addEventListener('pageswap', e => { if (e.viewTransition && vt.hit) { vt.hit.style.viewTransitionName = 'perfume'; try { sessionStorage.setItem('vt', vt.hit.closest('[data-vt]').dataset.vt); } catch {} } });
addEventListener('pagereveal', e => { let id; try { id = sessionStorage.getItem('vt'); sessionStorage.removeItem('vt'); } catch {} const s = e.viewTransition && id && $('.pic .arch'); if (s && s.dataset.vt === id) { s.style.viewTransitionName = 'perfume'; e.viewTransition.finished.finally(() => { s.style.viewTransitionName = ''; }); } });
// The short film replaces the photo on bigger screens, unless the visitor asked for less movement or less data.
const film = $('#film'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (film && !calm && innerWidth > 760 && !navigator.connection?.saveData) { film.addEventListener('playing', () => film.classList.add('on'), { once: true }); film.src = film.dataset.src; film.play().catch(() => {}); new IntersectionObserver(([e]) => e.isIntersecting ? film.play().catch(() => {}) : film.pause()).observe(film); }
// The stage lights come up when you reach it.
const stage = $('.stage');
if (stage && !calm && stage.getBoundingClientRect().top > innerHeight * .8) { stage.classList.add('wait'); const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { stage.classList.remove('wait'); o.disconnect(); } }, { threshold: .28 }); o.observe(stage); }
// AI drafts a description from the notes the seller typed.
const write = $('[data-write]');
if (write) { write.hidden = false; const b = $('button', write), say = $('span', write), f = write.closest('form'); b.addEventListener('click', async () => { const box = f.elements.story; b.disabled = true; say.textContent = 'Writing…'; try { const d = new FormData(); for (const k of ['name', 'kind', 'size', 'top', 'heart', 'base', 'story']) d.set(k, f.elements[k].value); const r = await fetch('/desk/write', { method: 'POST', body: d }), t = await r.text(); if (!r.ok) throw new Error(r.status < 504 && t.length < 200 ? t : 'That did not work. Try again.'); box.value = t; box.focus(); say.textContent = 'Check every word. Is it all true?'; } catch (e) { say.textContent = e.message; } b.disabled = false; }); }
// The bag slides in without leaving the page. Without this script, every button still works.
const show = async r => {
  if (!r.ok) throw new Error(r.headers.get('content-type')?.startsWith('text/plain') ? await r.text() : 'That did not work. Try again.');
  const c = r.headers.get('x-bag') || '0', focus = document.activeElement?.getAttribute?.('aria-label'), li = document.activeElement?.closest?.('form')?.id?.value;
  inner.innerHTML = '<button type="button" class="x">Close</button>' + await r.text();
  if (n.textContent !== (c === '0' ? '' : c)) { n.textContent = c === '0' ? '' : c; n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); }
  if (!drawer.open) drawer.showModal();
  else if (focus) [...inner.querySelectorAll('.qty')].find(f => f.elements.id.value === li)?.querySelector(`[aria-label="${focus}"]`)?.focus();
};
const ask = async (url, body) => { inner.classList.add('wait'); try { await show(await fetch(url, { method: body ? 'POST' : 'GET', body, headers: { 'X-Part': '1' }, credentials: 'same-origin' })); } catch (e) { inner.innerHTML = '<button type="button" class="x">Close</button><h2>Your bag</h2><p class="msg bad"></p>'; $('.msg', inner).textContent = e.message; if (!drawer.open) drawer.showModal(); } inner.classList.remove('wait'); };
const own = !!$('main .bagv');
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.matches('[data-part]') && !own) { e.preventDefault(); ask('/bag', new FormData(f, e.submitter)); return; }
  if (f.matches('[data-once]')) { if (f.dataset.sent) return e.preventDefault(); f.dataset.sent = '1'; const b = e.submitter; if (b) { b.setAttribute('aria-busy', 'true'); b.style.opacity = '.6'; } setTimeout(() => { delete f.dataset.sent; if (b) { b.removeAttribute('aria-busy'); b.style.opacity = ''; } }, 8000); }
});
$('[data-bag]').addEventListener('click', e => { if (own || e.metaKey || e.ctrlKey) return; e.preventDefault(); ask('/bag'); });
drawer.addEventListener('click', e => { if (e.target === drawer || e.target.closest('.x')) drawer.close(); });
// Show or hide what you typed in a password box. It hides again before the form is sent.
for (const i of document.querySelectorAll('input[type=password][autocomplete$="-password"]')) {
  const w = document.createElement('span'), b = document.createElement('button'), l = i.closest('label'), name = l?.firstChild?.textContent.trim() || 'Password', h = l && $('small', l);
  const set = on => { i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-label', (on ? 'Hide: ' : 'Show: ') + name); };
  w.className = 'pw'; b.type = 'button'; i.setAttribute('aria-label', name); if (h) { h.id ||= 'hint-' + i.name; i.setAttribute('aria-describedby', h.id); }
  i.autocapitalize = 'none'; i.spellcheck = false; i.setAttribute('autocorrect', 'off');
  i.replaceWith(w); w.append(i, b); set(false);
  b.addEventListener('click', () => set(i.type === 'password')); i.form?.addEventListener('submit', () => set(false)); addEventListener('pagehide', () => set(false));
}
// Makes a phone photo small enough to load fast, and drops hidden details like where it was taken.
for (const i of document.querySelectorAll('[data-shrink]')) i.addEventListener('change', async () => {
  const f = i.files[0]; if (!f) return;
  try {
    const b = await createImageBitmap(f), w = Math.min(1200, b.width), h = Math.round(w * b.height / b.width), c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d').drawImage(b, 0, 0, w, h);
    const out = await new Promise(r => c.toBlob(r, 'image/webp', .82)) , ok = out && out.type === 'image/webp' ? out : await new Promise(r => c.toBlob(r, 'image/jpeg', .84));
    const d = new DataTransfer(); d.items.add(new File([ok], ok.type === 'image/webp' ? 'photo.webp' : 'photo.jpg', { type: ok.type })); i.files = d.files;
    const s = document.createElement('span'), g = new Image(); s.className = 'shot'; g.alt = ''; g.src = URL.createObjectURL(ok); s.append(g); document.getElementById(i.dataset.shrink).replaceChildren(s);
  } catch { /* the server checks the file as well */ }
});
}
