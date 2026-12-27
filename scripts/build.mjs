// Builds the site in Vercel's Build Output format: one function, plus fonts, styles and pictures.
import { build } from 'esbuild';
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const out = '.vercel/output', fn = `${out}/functions/index.func`, only = process.argv[2] === 'assets';
for (const d of ['public/img', 'public/fonts']) mkdirSync(d, { recursive: true });
copyFileSync('node_modules/@fontsource/italiana/files/italiana-latin-400-normal.woff2', 'public/fonts/italiana.woff2');
copyFileSync('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', 'public/fonts/dm.woff2');
const cdn = process.env.PICTURES ?? 'https://d8j0ntlcm91z4.cloudfront.net/user_3MISz8wrnMecKoC3Gvu0ygP5u5m/';
const FILM = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3MISz8wrnMecKoC3Gvu0ygP5u5m/b933ef64-11d1-4727-ad64-483cec4256a6.mp4'; // a 4 second loop of the front picture
const pictures = {
  hero: ['hf_20261227_091904_3c865465-d39e-45de-8e21-1ca699714b7d.569d2628eff3fbba553360921b859d06003f1241f004124c001d47609382de25.png', 1600, 2600],
  tall: ['hf_20261227_091907_4a98adbf-8903-45c8-ac68-d3997e44dd79.e77245f81e4a1e9bb00c4797cd23fc14b6043f197d5a0a34ef3c5a45d9acee93.png', 900],
  edp: ['hf_20261227_091958_1498e9dc-3713-4ada-901d-72005add211a.e66a0b95439860becadbc075edd1daf4acf79d9044c53041b883577ece7aa867.png', 640, 1200],
  mist: ['hf_20261227_091905_6ea567e7-7712-471f-aedc-950413bb9821.ef182f85e2f96d3df51dfc39db0ee7f827186e03e6708241f42e8c97a52ed5a1.png', 640, 1200],
  solid: ['hf_20261227_091903_abd79e96-fdea-4049-93b0-b47e044d9927.25c00f3f1b760f6b57fe2a53167156a5f479fff08a10f3a7986568663ba2f9c3.png', 640, 1200],
  juniper: ['hf_20261227_091900_6a0107eb-d031-42d4-b4d6-a6f7f72ff00a.4e19e5940738cf5495d0fea606a880e7cd246eabb29b184360fba5fb6ff37088.png', 900, 1600],
  cedar: ['hf_20261227_091905_ea828fca-8a0e-417f-ae95-195d352f8991.b463ea39358105afd2d31fe1e2c38b1e7b5738d96bc78cc958fe184decdadbd2.png', 900, 1600],
  amber: ['hf_20261227_091902_43562f1a-4e9f-465f-9c47-4d68b54533bb.976e1a63be4fd64fbd52499feaf5be5301301fcda6120671f4a88b1a75b03df9.png', 900, 1600],
  stage: ['hf_20261227_094905_421462cd-8d9e-4cb1-8016-2babd97cf87d.d764c9174c4c33e86ccd9dd0d7746d6bd3202a53a01c3da3af40ce6773e4a1cb.png', 1000, 1600, 2600],
  lady: ['hf_20261227_094905_7cf8d13a-929d-45b6-8098-94734f78d20d.c3db0478a61e1f267182a23c2cbde4ae34462ec499fd83b3950bedc2e021be21.png', 900],
  silk: ['hf_20261227_094906_0f3dc563-63f6-47b4-a8ee-0f53b96be031.2739f54894d13a49e110d7295453cb0e7d372cda16cb206f84c69d39277a9a65.png', 1000, 2000],
  counter: ['hf_20261227_091903_caeb8d66-a42b-4959-8bc8-10856d3737a1.4aa5b0699c0de68a85c58a93d18184d6bd3daf851a8b0cef402fa682d60ef704.png', 900, 1600],
};
for (const [name, [file, ...sizes]] of Object.entries(pictures)) {
  if (sizes.every(w => existsSync(`public/img/${name}-${w}.webp`))) continue;
  const r = await fetch(cdn + file); if (!r.ok) throw new Error(`Picture ${name}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  for (const w of sizes) await sharp(b).resize(w).webp({ quality: w > 2000 ? 72 : 80 }).toFile(`public/img/${name}-${w}.webp`);
}
// Bottles without a background: trim the empty space, so that they stand on the floor.
const cuts = {
  edp: 'hf_20261227_094907_2bdf11f2-195c-4d2e-a610-e27c315f70d1.812a816854761e8bbf8b3dd761d111e82f9235cc74dc318385f35fb789da6b3d.png',
  mist: 'hf_20261227_094908_ede89de3-76d7-428c-9593-3c6ff6fdd308.8d62014c05992e3969e3de2eec0c2f525b0f4b411a24da3666b82f17eeb9b016.png',
  solid: 'hf_20261227_094907_0e74f4a8-86f6-4548-bd35-3742244aee34.65897073467f5eeaa7db3bca9ad71abebd139629fa5e3eed3f0b4a9a9854b7ed.png',
};
for (const [name, file] of Object.entries(cuts)) {
  if (existsSync(`public/img/cut-${name}.webp`)) continue;
  const r = await fetch(cdn + file); if (!r.ok) throw new Error(`Bottle ${name}: ${r.status}`);
  const whole = Buffer.from(await r.arrayBuffer()), { data, info } = await sharp(whole).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let l = info.width, t = info.height, right = 0, low = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 110) { if (x < l) l = x; if (x > right) right = x; if (y < t) t = y; if (y > low) low = y; }
  await sharp(whole).extract({ left: l, top: t, width: right - l + 1, height: low - t + 1 }).resize({ height: 1100, width: 1100, fit: 'inside' }).webp({ quality: 86, alphaQuality: 92 }).toFile(`public/img/cut-${name}.webp`);
}
if (process.env.FILM ?? FILM) { const r = await fetch(process.env.FILM ?? FILM); if (!r.ok) throw new Error('Film ' + r.status); writeFileSync('public/img/hero.mp4', Buffer.from(await r.arrayBuffer())); }
if (only) process.exit(0);
rmSync(out, { recursive: true, force: true }); mkdirSync(fn, { recursive: true });
cpSync('public', `${out}/static`, { recursive: true });
await build({ entryPoints: ['scripts/vercel.ts'], outfile: `${fn}/index.mjs`, bundle: true, platform: 'node', target: 'node22', format: 'esm', jsx: 'automatic', jsxImportSource: 'hono/jsx', external: ['pg-native'], define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: "import { createRequire } from 'node:module'; import { fileURLToPath as f_ } from 'node:url'; import { dirname as d_ } from 'node:path'; const require = createRequire(import.meta.url), __filename = f_(import.meta.url), __dirname = d_(__filename);" } });
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, regions: ['fra1'], maxDuration: 30 }));
writeFileSync(`${out}/config.json`, JSON.stringify({ version: 3, crons: [{ path: '/hooks/daily', schedule: '17 5 * * *' }], routes: [
  { src: '/(fonts|img)/.*', headers: { 'Cache-Control': 'public, max-age=2592000' }, continue: true },
  { src: '/.*', headers: { 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains', ...(process.env.REVIEW === '1' ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}) }, continue: true },
  { handle: 'filesystem' }, { src: '/.*', dest: '/index' }] }));
console.log('Built');
