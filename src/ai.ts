import type { C } from './rules.ts';
/** A small, fast model through Vercel's AI Gateway. This one is on the free plan. With credit on the gateway, set AI_MODEL to anthropic/claude-haiku-5.5. On Vercel every request carries a short-lived token, so there is no key to keep. */
const token = (c: C) => process.env.AI_GATEWAY_API_KEY ?? c.req.header('x-vercel-oidc-token');
export const aiOn = (c: C) => !!token(c);
export async function ask(c: C, system: string, user: string, max = 700): Promise<string | null> {
  const t = token(c); if (!t) return null;
  const model = process.env.AI_MODEL || 'openai/gpt-oss-120b', thinks = model.startsWith('openai/');
  const base = (process.env.NODE_ENV === 'test' && process.env.AI_API) || 'https://ai-gateway.vercel.sh/v1';
  try {
    const r = await fetch(base + '/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ model, max_tokens: max + (thinks ? 1500 : 0), ...(thinks && { reasoning: { effort: 'low' } }), messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    if (!r.ok) { console.error('ai', r.status, (await r.text()).slice(0, 300)); return null; }
    const j: any = await r.json(); return String(j.choices?.[0]?.message?.content ?? '').trim() || null;
  } catch (e) { console.error('ai', (e as Error).message); return null; }
}
/** What the model writes is plain text: no dashes, quotes round it, or markdown. */
export const tidy = (s: string, max: number) => s.replace(/[\u2010\u2011]/g, '-').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/[*_#`]/g, '').replace(/^["\u201c]|["\u201d]$/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
