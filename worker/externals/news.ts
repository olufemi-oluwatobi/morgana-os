// News from Composio. Each message is signed, and is believed only if the signature fits and it is recent.
export interface News { id: string; type: string; user: string; account: string; slug: string; data: any }

export async function readNews(req: Request, secret: string, now = Date.now()): Promise<News | null> {
  const h = (n: string) => req.headers.get(n) ?? '', id = h('webhook-id'), at = h('webhook-timestamp'), body = await req.text();
  if (!secret || !id || body.length > 2_000_000 || !(Math.abs(now / 1000 - Number(at)) < 300)) return null;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']), said = new TextEncoder().encode(`${id}.${at}.${body}`);
  let good = false;
  for (const s of h('webhook-signature').split(' ')) { const [v, b] = s.split(','); if (v !== 'v1' || !b) continue; try { good ||= await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(b), c => c.charCodeAt(0)), said); } catch { /* not base64 */ } }
  if (!good) return null;
  try { const m = JSON.parse(body), d = m.metadata ?? {}; return { id, type: String(m.type), user: String(d.user_id ?? m.data?.user_id ?? ''), account: String(d.connected_account_id ?? m.data?.id ?? ''), slug: String(d.trigger_slug ?? ''), data: m.data }; } catch { return null; }
}
