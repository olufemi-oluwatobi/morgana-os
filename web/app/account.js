// Who you are. Without a server, or before you sign in, Morgana works on this phone alone.
export const account = { id: '', home: '', spaces: [], invites: [], available: false, signedIn: false };
let start = null, clerk = null;

async function loadClerk() {
  if (clerk) return clerk;
  if (!window.Clerk) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = `https://${start.host}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`; s.async = true; s.crossOrigin = 'anonymous'; s.dataset.clerkPublishableKey = start.clerk; s.onload = ok; s.onerror = () => bad(new Error('Sign-in couldn’t load. Check your connection and try again.')); document.head.append(s); });
  await window.Clerk.load(); return clerk = window.Clerk;
}
const token = async () => { const t = await (await loadClerk()).session?.getToken(); if (!t) throw new Error('Sign in first.'); return t; };
export async function api(method, path, body, type) {
  const raw = body instanceof ArrayBuffer, r = await fetch('/api/' + path, { method, headers: { authorization: 'Bearer ' + await token(), ...(body && { 'content-type': raw ? type : 'application/json' }) }, body: raw ? body : body && JSON.stringify(body) });
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.blob();
}
export async function socket(id) { return new WebSocket(`${location.protocol.replace('http', 'ws')}//${location.host}/api/spaces/${id}/live`, ['morgana', await token()]); }
const take = m => { Object.assign(account, { id: m.id, home: m.home, spaces: m.spaces, invites: m.invites ?? [] }); try { localStorage.setItem('mg.me', JSON.stringify(m)); } catch { /* fine */ } };

/** Finds out whether there is a server, and whether you are signed in to it. */
export async function meet() {
  try { const r = await fetch('/api/start', { signal: AbortSignal.timeout(6000) }); start = r.ok ? (await r.json()).ok : null; } catch { start = null; }
  if (!start) { try { const m = JSON.parse(localStorage.getItem('mg.me')); if (m?.id) { take(m); account.signedIn = true; } } catch { /* first time */ } return; }
  account.available = !!start.clerk; if (!account.available) return;
  if (!/__clerk/.test(location.search) && !localStorage.getItem('mg.me') && !localStorage.getItem('mg.signing')) return;
  try { const c = await loadClerk(); if (/__clerk/.test(location.search)) history.replaceState(null, '', location.pathname); localStorage.removeItem('mg.signing'); if (!c.session) return; account.signedIn = true; const m = await api('GET', 'me'); if (m.ok) take(m.ok); } catch (e) { console.warn(e); }
}
export async function refresh() { if (!account.signedIn) return; const m = await api('GET', 'me').catch(() => null); if (m?.ok) take(m.ok); }
export async function signIn() { const c = await loadClerk(); if (c.session) { account.signedIn = true; await refresh(); return true; } localStorage.setItem('mg.signing', '1'); const back = location.origin + location.pathname; await c.redirectToSignIn({ signInForceRedirectUrl: back, signUpForceRedirectUrl: back }); return false; }
export async function claim(name) { const r = await api('POST', 'me', { id: name }); if (r.ok) take(r.ok); return r; }
export async function signOut() { const c = await loadClerk(); localStorage.removeItem('mg.me'); await c.signOut(); location.reload(); }
export { take };
