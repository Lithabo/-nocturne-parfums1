// Builds the site in Vercel's Build Output format: one function, plus fonts, styles and pictures.
import { build } from 'esbuild';
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const out = '.vercel/output', fn = `${out}/functions/index.func`, only = process.argv[2] === 'assets';
for (const d of ['public/img', 'public/fonts']) mkdirSync(d, { recursive: true });
copyFileSync('node_modules/@fontsource/italiana/files/italiana-latin-400-normal.woff2', 'public/fonts/italiana.woff2');
copyFileSync('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', 'public/fonts/dm.woff2');
const cdn = process.env.PICTURES ?? 'https://d8j0ntlcm91z4.cloudfront.net/user_3MISz8wrnMecKoC3Gvu0ygP5u5m/';
const pictures = {
  hero: ['hf_20261227_091904_3c865465-d39e-45de-8e21-1ca699714b7d.569d2628eff3fbba553360921b859d06003f1241f004124c001d47609382de25.png', 1600, 2600],
  tall: ['hf_20261227_091907_4a98adbf-8903-45c8-ac68-d3997e44dd79.e77245f81e4a1e9bb00c4797cd23fc14b6043f197d5a0a34ef3c5a45d9acee93.png', 900],
  edp: ['hf_20261227_091958_1498e9dc-3713-4ada-901d-72005add211a.e66a0b95439860becadbc075edd1daf4acf79d9044c53041b883577ece7aa867.png', 640, 1200],
  mist: ['hf_20261227_091905_6ea567e7-7712-471f-aedc-950413bb9821.ef182f85e2f96d3df51dfc39db0ee7f827186e03e6708241f42e8c97a52ed5a1.png', 640, 1200],
  solid: ['hf_20261227_091903_abd79e96-fdea-4049-93b0-b47e044d9927.25c00f3f1b760f6b57fe2a53167156a5f479fff08a10f3a7986568663ba2f9c3.png', 640, 1200],
  juniper: ['hf_20261227_091900_6a0107eb-d031-42d4-b4d6-a6f7f72ff00a.4e19e5940738cf5495d0fea606a880e7cd246eabb29b184360fba5fb6ff37088.png', 900, 1600],
  cedar: ['hf_20261227_091905_ea828fca-8a0e-417f-ae95-195d352f8991.b463ea39358105afd2d31fe1e2c38b1e7b5738d96bc78cc958fe184decdadbd2.png', 900, 1600],
  amber: ['hf_20261227_091902_43562f1a-4e9f-465f-9c47-4d68b54533bb.976e1a63be4fd64fbd52499feaf5be5301301fcda6120671f4a88b1a75b03df9.png', 900, 1600],
  counter: ['hf_20261227_091903_caeb8d66-a42b-4959-8bc8-10856d3737a1.4aa5b0699c0de68a85c58a93d18184d6bd3daf851a8b0cef402fa682d60ef704.png', 900, 1600],
};
for (const [name, [file, ...sizes]] of Object.entries(pictures)) {
  if (sizes.every(w => existsSync(`public/img/${name}-${w}.webp`))) continue;
  const r = await fetch(cdn + file); if (!r.ok) throw new Error(`Picture ${name}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  for (const w of sizes) await sharp(b).resize(w).webp({ quality: w > 2000 ? 72 : 80 }).toFile(`public/img/${name}-${w}.webp`);
}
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
