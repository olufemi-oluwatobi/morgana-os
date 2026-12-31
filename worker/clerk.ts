// Who is asking. The same as Rimi and Madeus: Clerk runs the sign-in pages, and the token it gives the browser is
// checked against Clerk's published keys, so no Clerk secret is needed.
/** The Frontend API host is written inside the publishable key: pk_test_<base64 "host$"> */
export function clerkHost(pk: string | undefined): string | null {
  const m = /^pk_(test|live)_(.+)$/.exec(String(pk || ''));
  if (!m) return null;
  try { return atob(m[2]!.replace(/-/g, '+').replace(/_/g, '/')).replace(/\$$/, '') || null; } catch { return null; }
}

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const part = (s: string) => JSON.parse(new TextDecoder().decode(b64(s)));

interface Jwk { kid: string; kty: string; n: string; e: string }
let cache: { at: number; url: string; keys: Jwk[] } = { at: 0, url: '', keys: [] };
async function keys(host: string): Promise<Jwk[]> {
  const url = `https://${host}/.well-known/jwks.json`;
  if (cache.url === url && Date.now() - cache.at < 3600_000) return cache.keys;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`could not load Clerk's keys (${r.status})`);
  cache = { at: Date.now(), url, keys: ((await r.json()) as { keys: Jwk[] }).keys };
  return cache.keys;
}

/** Check a Clerk session token. Returns Clerk's user id and the name, if the token carries one. */
export async function verifyClerkToken(token: string, pk: string | undefined, origin: string): Promise<{ uid: string; name: string }> {
  const host = clerkHost(pk);
  if (!host) throw new Error('sign-in is not set up');
  const p = String(token || '').split('.');
  if (p.length !== 3) throw new Error('bad token');
  let head: { alg?: string; kid?: string }, body: { iss?: string; sub?: string; exp?: number; nbf?: number; azp?: string; name?: string };
  try { head = part(p[0]!); body = part(p[1]!); } catch { throw new Error('bad token'); }
  if (head.alg !== 'RS256') throw new Error('bad token');
  if (body.iss !== `https://${host}`) throw new Error('token is from another Clerk app');
  const jwk = (await keys(host)).find((k) => k.kid === head.kid);
  if (!jwk) throw new Error('token signed with an unknown key');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(p[2]!), new TextEncoder().encode(`${p[0]}.${p[1]}`)))) throw new Error('bad signature');
  const now = Math.floor(Date.now() / 1000), skew = 10;
  if (!(body.exp! > now - skew) || (body.nbf && body.nbf > now + skew)) throw new Error('token expired');
  if (body.azp && body.azp !== origin) throw new Error('token was made for another site');
  if (!body.sub) throw new Error('bad token');
  return { uid: body.sub, name: String(body.name || '').trim() };
}
