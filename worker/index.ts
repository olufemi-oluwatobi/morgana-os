// The front desk: checks who is asking and passes them to the right object. Nothing is decided here.
import { directory, no, person, space, type Env } from './env';
import { clerkHost, verifyClerkToken } from './clerk';
import { readNews } from './externals/news';
import { EXTERNALS } from './externals';

export { Space } from './space/space';
export { Person } from './person/person';
export { Directory } from './directory';

const say = (r: unknown, status = 200) => Response.json(r, { status, headers: { 'cache-control': 'no-store' } });
const answer = (r: object) => say(r, 'no' in r ? 400 : 200);
class Stop extends Error { constructor(readonly status: number, message: string) { super(message); } }

async function body(req: Request): Promise<any> {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new Stop(415, 'Send JSON.');
  try { const b = await req.json(); if (b && typeof b === 'object') return b; } catch { /* said below */ }
  throw new Stop(400, 'I can’t read that.');
}
/** A browser can't put a header on a socket, so there the token comes as the second protocol: "morgana, <token>". */
async function whoIs(req: Request, env: Env, site: string): Promise<string> {
  const t = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? req.headers.get('sec-websocket-protocol')?.split(',')[1]?.trim() ?? '';
  try { return (await verifyClerkToken(t, env.CLERK_PUBLISHABLE_KEY, site)).uid; } catch { throw new Stop(401, 'Sign in first.'); }
}

/** AIs and programs with a key of their own. The key says which space, and the space knows what it may do. */
async function helper(req: Request, env: Env, url: URL): Promise<Response> {
  const from = req.headers.get('origin'), ai = url.pathname === '/mcp'; if (from && from !== url.origin && !/^https:\/\/([a-z0-9-]+\.)?(claude\.ai|claude\.com|chatgpt\.com)$/.test(from)) return say(no('Not from there.'), 403);
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  const key = /^Bearer mg_([a-z0-9]{12})_([0-9a-f]{48})$/.exec(req.headers.get('authorization') ?? ''); if (!key) return say(no('Send your key as “Authorization: Bearer mg_…”.'), 401);
  if (Number(req.headers.get('content-length') ?? 0) > 6_500_000) return say(no('That is too big.'), 413); const q = await body(req), h = (n: string) => req.headers.get(n);
  const r = await space(env, key[1]!).helper(key[2]!, ai ? { mcp: q, head: { version: h('mcp-protocol-version'), method: h('mcp-method'), name: h('mcp-name') } } : { action: String(q.action ?? ''), input: q.input });
  return r.body === null ? new Response(null, { status: r.status }) : say(r.body, r.status);
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const [, , a, b, c, d] = url.pathname.split('/').map(decodeURIComponent), on = `${req.method} ${a ?? ''}`;

  if (on === 'POST news' && b === 'composio') {
    const n = await readNews(req, await directory(env).newsSecret() ?? '');
    if (!n) return say(no('Not signed.'), 401);
    if (n.user.startsWith('mg_')) await person(env, n.user.slice(3)).news(n);
    return say({ ok: true });
  }

  // what the app needs before anyone signs in
  if (on === 'GET start') return say({ ok: { clerk: env.CLERK_PUBLISHABLE_KEY || null, host: clerkHost(env.CLERK_PUBLISHABLE_KEY) } });

  const uid = await whoIs(req, env, url.origin), me = person(env, uid);
  if (on === 'GET me') return say({ ok: await me.me() });
  if (on === 'POST me') return answer(await me.claim(String((await body(req)).id ?? '')));

  const id = await me.known();
  if (!id) return say(no('Choose your Morgana ID first.'), 403);
  if (on === 'POST spaces' && !b) return answer(await me.make(String((await body(req)).name ?? '')));
  if (a === 'spaces' && b && /^[a-z0-9]{12}$/.test(b)) {
    const s = space(env, b);
    if (on === 'POST spaces' && !c) return answer(await s.ask(id, await body(req)));
    if (on === 'GET spaces' && !c) return answer(await s.catchUp(id, Number(url.searchParams.get('since')) || 0));
    if (c === 'helpers') {
      if (req.method === 'GET') return answer(await s.helperList(id)); if (req.method === 'DELETE' && d) return answer(await s.letGo(id, d));
      if (req.method === 'POST') { const q = await body(req), may = Object.fromEntries(Object.entries(q.may ?? {}).filter(([k, v]) => /^[a-z]{2,20}$/.test(k) && ['see', 'ask', 'do'].includes(String(v)))) as Record<string, string>; return answer(d ? await s.helperMay(id, d, may) : await s.letIn(id, String(q.name ?? ''), may)); }
    }
    if (c === 'files' && d && /^[0-9a-f]{64}$/.test(d) && (req.method === 'GET' || req.method === 'PUT')) { const h = new Headers({ 'x-morgana-id': id, 'content-type': req.headers.get('content-type') ?? '' }); return s.fetch(new Request(req, { headers: h })); }
    if (on === 'GET spaces' && c === 'live') { if (req.headers.get('upgrade') !== 'websocket') throw new Stop(426, 'This one is live only.'); return s.fetch(new Request(req, { headers: { upgrade: 'websocket', 'x-morgana-id': id } })); }
  }
  if (a === 'invites' && b && req.method === 'POST') return answer(await me.answer(b, (await body(req)).yes === true));
  if (on === 'GET phones') return say({ ok: (await directory(env).pushKeys()).pub });
  if (on === 'POST phones') { const q = await body(req); return answer(await me.phone({ endpoint: String(q.endpoint), p256dh: q.keys?.p256dh, auth: q.keys?.auth })); }
  if (on === 'POST reminders') { const q = await body(req); return answer(await me.remind(String(q.name ?? ''), q.at === null ? null : Number(q.at), q)); }
  if (on === 'GET externals') return say({ ok: { externals: Object.values(EXTERNALS).map(d => ({ id: d.id, name: d.name, signIn: !!d.toolkit })), accounts: await me.accounts() } });
  if (on === 'POST externals' && b === 'feed') { const q = await body(req); return answer(await me.follow(String(q.address ?? ''), String(q.space ?? ''))); }
  if (on === 'POST externals' && b && c === 'connect') return answer(await me.signIn(b, String((await body(req)).space ?? ''), url.origin));
  if (on === 'POST externals' && b && c === 'connected') return answer(await me.connected(b, url.origin));
  if (on === 'DELETE accounts' && b) return answer(await me.disconnect(b));
  return say(no('There is nothing there.'), 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const keyed = url.pathname === '/mcp' || url.pathname === '/api/do'; if (!keyed && !url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { if (keyed) return await helper(req, env, url); return await api(req, env, url); }
    catch (e) { if (e instanceof Stop) return say(no(e.message), e.status); console.error(e); return say(no('Something went wrong here.'), 500); }
  },
} satisfies ExportedHandler<Env>;
