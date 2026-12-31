// A whole pretend outside for the worker's tests: Clerk, Composio, Gmail and a feed. The worker itself is the real build.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { readdirSync } from 'node:fs'; import { createHmac, webcrypto as c } from 'node:crypto';
const dir = new URL('../.build/', import.meta.url).pathname, b64u = x => Buffer.from(x).toString('base64url');
export const PK = 'pk_test_' + Buffer.from('clerk.test$').toString('base64'), SITE = 'https://morgana.test', FEED = 'https://news.test/feed.xml', SECRET = 'whsec_not a real one';
export async function world({ taken = null, persist, port, assets } = {}) {
  const keys = await c.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']), jwk = { ...await c.subtle.exportKey('jwk', keys.publicKey), kid: 'k1' };
  const out = { calls: [], accounts: [], mail: [], feed: '', down: false, hook: taken, watches: [], pushed: [] }, json = (x, s = 200) => Response.json(x, { status: s });
  const outside = async req => {
    const u = new URL(req.url), p = u.pathname.replace('/api/v3.1', '');
    if (u.host === 'clerk.test') return json({ keys: [jwk] });
    if (u.href === FEED) { if (req.headers.get('if-none-match') === 'v1' && out.etag) return new Response(null, { status: 304 }); return new Response(out.feed, { headers: out.etag ? { etag: 'v1' } : {} }); }
    if (u.host === 'fcm.googleapis.com') { out.pushed.push({ path: u.pathname, auth: req.headers.get('authorization'), body: Buffer.from(await req.arrayBuffer()) }); return new Response(null, { status: u.pathname.endsWith('gone') ? 410 : 201 }); }
    if (u.host !== 'backend.composio.dev') return new Response('?', { status: 404 });
    if (req.headers.get('x-api-key') !== 'key') return json({ error: { message: 'bad key' } }, 401);
    const b = req.method === 'POST' ? await req.json() : null; out.calls.push(`${req.method} ${p}`);
    if (out.down) return json({ error: { message: 'down' } }, 503);
    if (p === '/auth_configs') return b ? json({ auth_config: { id: 'ac1' } }) : json({ items: [] });
    if (p === '/connected_accounts/link') { out.link = b; return json({ redirect_url: 'https://connect.composio.test/x' }); }
    if (p === '/connected_accounts') return json({ items: out.accounts });
    if (p === '/webhook_subscriptions') { if (b) out.hook = { webhook_url: b.webhook_url, secret: SECRET }; return b ? json(out.hook) : json({ items: out.hook ? [out.hook] : [] }); }
    if (p.startsWith('/trigger_instances/manage/')) return json({});
    if (p.startsWith('/trigger_instances/')) { out.watches.push(b.connected_account_id); return json({ trigger_id: 'ti_1' }); }
    if (p === '/tools/execute/GMAIL_FETCH_EMAILS') { out.query = b.arguments.query; return json({ successful: true, data: { messages: out.mail } }); }
    if (p === '/tools/execute/GMAIL_GET_PROFILE') return json({ successful: true, data: { response_data: { emailAddress: 'tobi@mail.test' } } });
    return req.method === 'DELETE' ? json({}) : json({ error: 'no such thing' }, 404);
  };
  const file = n => readdirSync(dir).find(f => f.endsWith(n)), wasm = file('.wasm');
  const { readFileSync } = await import('node:fs');
  const mf = new Miniflare({ ...convertV4MiniflareOptions({ name: 'morgana-os', modules: [{ type: 'ESModule', path: 'index.js', contents: readFileSync(dir + 'index.js', 'utf8') }, { type: 'CompiledWasm', path: wasm, contents: readFileSync(dir + wasm) }], compatibilityDate: '2026-09-01',
    durableObjects: Object.fromEntries([['SPACE', 'Space'], ['PERSON', 'Person'], ['DIRECTORY', 'Directory']].map(([k, className]) => [k, { className, useSQLite: true }])), bindings: { CLERK_PUBLISHABLE_KEY: PK, COMPOSIO_API_KEY: 'key' }, outboundService: outside, serviceBindings: { ASSETS: assets ?? (() => new Response('app')) } }), ...(persist && { resourcePersistencePath: persist }), ...(port && { port }) });
  const token = async (sub, more = {}) => { const s = Math.floor(Date.now() / 1000), t = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64u(JSON.stringify({ iss: 'https://clerk.test', sub, exp: s + 60, azp: SITE, ...more })); return t + '.' + b64u(await c.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, Buffer.from(t))); };
  const call = async (sub, method, path, b, t) => { const r = await mf.dispatchFetch(SITE + '/api/' + path, { method, headers: { ...(sub || t ? { authorization: 'Bearer ' + (t ?? await token(sub)) } : {}), ...(b ? { 'content-type': 'application/json' } : {}) }, body: b && JSON.stringify(b) }); return { status: r.status, ...await r.json() }; };
  /** A signed-in person, with only what they need. */
  const join = async (uid, id) => { const r = await call(uid, 'POST', 'me', { id }); if (r.no) throw new Error(r.no); const home = r.ok.home, ask = (space, a) => call(uid, 'POST', 'spaces/' + space, a); return { uid, id, home, ask, call: (m, p, b) => call(uid, m, p, b), find: async (space = home, q = {}) => (await ask(space, { do: 'find', limit: 200, ...q })).ok, live: async space => { const r = await mf.dispatchFetch(`${SITE}/api/spaces/${space}/live`, { headers: { upgrade: 'websocket', 'sec-websocket-protocol': 'morgana, ' + await token(uid) } }), ws = r.webSocket; if (!ws) return { status: r.status }; const got = []; ws.accept(); ws.addEventListener('message', e => got.push(JSON.parse(e.data))); ws.addEventListener('close', e => got.push({ closed: e.code })); return { ws, got, send: m => ws.send(JSON.stringify(m)) }; } }; };
  const news = async (account, user, data, { id = 'msg_' + Math.random(), secret = SECRET, at = Math.floor(Date.now() / 1000), type = 'composio.trigger.message' } = {}) => { const body = JSON.stringify({ id, type, metadata: { trigger_slug: 'GMAIL_NEW_GMAIL_MESSAGE', connected_account_id: account, user_id: user }, data }), r = await mf.dispatchFetch(SITE + '/api/news/composio', { method: 'POST', body, headers: { 'webhook-id': id, 'webhook-timestamp': String(at), 'webhook-signature': 'v1,' + createHmac('sha256', secret).update(`${id}.${at}.${body}`).digest('base64') } }); await r.text(); return r.status; };
  return { mf, out, call, join, news, token };
}
export const until = async (fn, why = 'nothing happened') => { for (let i = 0; i < 100; i++) { const r = await fn(); if (r) return r; await new Promise(r => setTimeout(r, 50)); } throw new Error(why); };
export const mail = (i, subject, body = 'Hello', more = {}) => ({ messageId: 'm' + i, messageTimestamp: new Date(1767200000000 + i * 1000).toISOString(), sender: 'Kemi Ade <kemi@mail.test>', subject, labelIds: ['INBOX'], payload: { mimeType: 'multipart/mixed', parts: [{ mimeType: 'text/html', body: { data: Buffer.from(`<style>x{}</style><p>${body}</p>`).toString('base64url') } }, { filename: 'proof.pdf', mimeType: 'application/pdf', body: {} }] }, ...more });
