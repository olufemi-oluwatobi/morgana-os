// The spaces on this phone. Everything is read from the kernel here, at once. A change shows at once too: in a shared space
// it is tried here, sent to the server, and settled when the server's own steps come back. With no connection it waits.
import { Kernel, No } from '../morgana.js';
import { respond } from '../personas.js';
import { db, kv, newId } from './db.js';
import { api, socket, account, refresh } from './account.js';

let kernel; const heard = new Set();
export const rooms = new Map(), me = () => account.id || 'you', zone = () => new Date().getTimezoneOffset();
export const onChange = fn => (heard.add(fn), () => heard.delete(fn));
let queued = false; const changed = (room, news) => { if (news?.length) for (const f of heard) f(room, news); if (!queued) { queued = true; queueMicrotask(() => { queued = false; for (const f of heard) f(room, null); }); } };

export class Room {
  pending = []; since = []; base = null; n = 0; ws = null; up = false; wait = 1000;
  constructor(id, name, shared) { this.id = id; this.name = name; this.shared = shared; }
  /** Who you are here. The space that lives on this phone alone knows you as "you". */
  get you() { return this.shared ? me() : 'you'; }
  /** Someone in this space: you, or an app you have open. Reads are immediate. Writes too, and they return what was made. */
  as(app) {
    const who = app ? `${app}@${this.you}` : this.you, k = kernel.as(who, this.id), w = (d, more) => this.write({ as: who, do: d, ...more });
    return { who, find: k.find, get: k.get, about: k.about, watch: k.watch,
      put: (kind, f, id = newId()) => w('put', { kind, f, id }), change: (id, set) => w('change', { edits: [{ id, set }] }), bin: (...ids) => w('bin', { ids }), pour: (kind, items) => w('pour', { kind, items: items.map(x => ({ id: newId(), ...x })) }),
      undo: () => w('undo'), redo: () => w('redo'), install: (id, program) => w('install', { id, program }), uninstall: id => w('uninstall', { id }), remove: person => w('remove', { who: person }), role: (person, role) => w('invite', { who: person, role }) };
  }
  about() { return kernel.as(this.you, this.id).about(); }
  write(ask) {
    ask = { ...ask, space: this.id };
    if (!this.shared) { const out = kernel.ask(ask); changed(this); if (ask.kind === 'message' && out.id) this.#answer(out.id); return out; }
    if (!this.pending.length) { this.base = [...kernel.save(this.id)]; this.since = []; }
    const key = newId(), out = ask.do === 'invite' && !this.about().members[ask.who] ? {} : kernel.ask(ask);   // throws if it isn't allowed, and nothing is sent
    const p = { key, ask: { ...ask, key, zone: zone() } }; this.pending.push(p); db.set('kv', ['out', this.id], this.pending.map(p => p.ask)); this.#send(p); changed(this); return out;
  }
  #answer(id) { setTimeout(() => { if (respond(kernel, this.id, this.you, id, { now: Date.now(), zone: zone(), from: kv.get('name', '') }).length) { changed(this, kernel.as(this.you, this.id).find({ kind: 'message', limit: 1 })); } }, 550); }
  // ── kept on the phone ──
  async wake() {
    if (!this.shared) { const [copy, steps] = [await db.all('copy', this.id), await db.all('steps', this.id)]; if (!copy.length && !steps.length) return false; const from = await db.get('kv', ['at', this.id]) ?? 0; kernel.load(this.id, steps.filter(s => s.n > from).sort((a, b) => a.n - b.n), copy); return true; }
    const copy = await db.all('copy', this.id); if (copy.length) { kernel.load(this.id, [], copy); this.n = await db.get('kv', ['at', this.id]) ?? 0; for (const ask of await db.get('kv', ['out', this.id]) ?? []) { if (!this.pending.length) { this.base = copy; this.since = []; } this.pending.push({ key: ask.key, ask }); try { kernel.ask(ask); } catch { /* settled later */ } } }
    return copy.length > 0;
  }
  keep(step) { if (this.shared) return; db.set('steps', [this.id, step.n], step); if (step.n % 200 === 0) this.copy(step.n).then(() => db.wipe('steps', this.id)); }
  async copy(n, pages = [...kernel.save(this.id)]) { await db.swap('copy', this.id, pages); await db.set('kv', ['at', this.id], n); }
  #later = 0; #copySoon() { clearTimeout(this.#later); this.#later = setTimeout(() => { if (!this.pending.length) this.copy(this.n); }, 1500); }
  // ── shared with the server ──
  async connect() {
    if (!this.shared || this.ws) return; let ws; this.ws = 'soon'; try { ws = await socket(this.id); } catch { this.ws = null; return this.#retry(); } if (this.ws !== 'soon') return ws.close(); this.ws = ws;
    ws.onopen = () => { this.wait = 1000; ws.send(JSON.stringify({ re: 'up', since: this.n })); };
    ws.onmessage = e => { if (ws !== this.ws) return; clearTimeout(this.#doubt); const m = JSON.parse(e.data); if (m.re === 'up') this.#caughtUp(m); else if (m.steps) this.#steps(m.steps, m.key); else if (m.re) this.#settled(m); };
    ws.onclose = e => { if (ws !== this.ws) return; this.ws = null; this.up = false; changed(this); if (e.code === 4403) { kernel.close(this.id); rooms.delete(this.id); db.wipe('copy', this.id); changed(this); } else this.#retry(); };
  }
  /** Lets go of a socket that can't be trusted and starts another. */
  drop() { const ws = this.ws; this.ws = null; this.up = false; clearTimeout(this.#doubt); try { ws?.close(); } catch { /* gone */ } this.wait = 1000; changed(this); if (navigator.onLine !== false) this.connect(); }
  /** Is anyone still there? Asked when the phone wakes or its connection changes. */
  check() { if (!this.shared) return; if (this.ws?.readyState !== 1) return this.drop(); clearTimeout(this.#doubt); this.#doubt = setTimeout(() => this.drop(), 5000); this.ws.send(JSON.stringify({ re: 'up', since: this.n })); }
  #doubt = 0; #again = 0;
  #retry() { clearTimeout(this.#again); this.#again = setTimeout(() => this.connect(), this.wait); this.wait = Math.min(this.wait * 2, 60_000); }
  #send(p) { if (!this.up || this.ws?.readyState !== 1) return; clearTimeout(this.#doubt); this.#doubt = setTimeout(() => this.drop(), 12_000); this.ws.send(JSON.stringify({ re: p.key, ask: p.ask })); }
  #caughtUp(m) {
    if (m.no) return; const { n, steps, pages } = m.ok; this.up = true;
    if (pages) { this.base = pages; this.since = []; this.n = n; this.#rebuild(); this.#copySoon(); } else this.#steps(steps);
    for (const p of this.pending) this.#send(p); changed(this);
  }
  #steps(steps, key) {
    const fresh = steps.filter(s => s.n > this.n); if (fresh.length && fresh[0].n !== this.n + 1) return this.ws?.send(JSON.stringify({ re: 'up', since: this.n }));
    const mine = key && this.pending.findIndex(p => p.key === key), held = this.pending.length > 0; if (mine >= 0 && key) this.pending.splice(mine, 1); if (!fresh.length) return;
    this.n = fresh.at(-1).n;
    if (held) { this.since.push(...fresh); this.#rebuild(); } else kernel.follow(this.id, fresh);
    this.#copySoon(); changed(this, fresh.flatMap(s => s.turn === 'do' && s.by.split('@').at(-1) !== this.you ? s.ops.filter(o => o.op === 'add').map(o => o.item) : []));
  }
  #settled(m) { const i = this.pending.findIndex(p => p.key === m.re); if (i < 0) return; this.pending.splice(i, 1); db.set('kv', ['out', this.id], this.pending.map(p => p.ask)); if (m.no) for (const f of heard) f(this, null, m.no); this.#rebuild(); changed(this); }
  /** What the server has, then what is still on its way there. */
  #rebuild() { kernel.load(this.id, this.since, this.base); for (const p of this.pending) try { kernel.ask(p.ask); } catch { /* the server will say */ } if (!this.pending.length) db.set('kv', ['out', this.id], []); }
}

addEventListener('online', () => { for (const r of rooms.values()) if (r.shared) r.drop(); }); addEventListener('offline', () => { for (const r of rooms.values()) if (r.shared) r.drop(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const r of rooms.values()) r.check(); });
/** Starts the kernel and opens what this phone had. */
export async function begin(wasm) {
  kernel = await Kernel.start(wasm, { device: 'l', keep: (id, step) => rooms.get(id)?.keep(step) });
  return kernel;
}
/** Orders and small apps from before are spells now. Once, on this phone. */
function renew(room) { const a = room.as(); for (const i of [...a.find({ kind: 'order', limit: 200 }), ...a.find({ kind: 'page', limit: 200 }).filter(p => p.f.html !== undefined)]) { a.put('spell', i.f); a.bin(i.id); } }
export async function local() {
  const r = new Room('home', 'Home', false); rooms.set('home', r); let fresh = false;
  if (!await r.wake()) { kernel.open('you', 'home', 'Home'); fresh = true; }
  for (const s of kv.get('spaces', [])) { const o = new Room(s.id, s.name, false); rooms.set(s.id, o); if (!await o.wake()) rooms.delete(s.id); }
  if (!kv.get('spells2')) { for (const o of rooms.values()) try { renew(o); } catch { /* nothing old here */ } kv.set('spells2', 1); }
  return { room: r, fresh };
}
/** A new space: on this phone alone, or shared once you are signed in. */
export async function makeRoom(name) {
  name = name.trim().slice(0, 60); if (!name) throw new No('Give it a name.');
  if (account.id) { const r = await api('POST', 'spaces', { name }); if (r.no) throw new No(r.no); await refresh(); await shared(account.spaces); const id = r.ok.id, room = rooms.get(id); for (let i = 0; i < 80 && !room.up; i++) await new Promise(r => setTimeout(r, 100)); return room; }
  const id = 'l' + newId().slice(1), room = new Room(id, name, false); rooms.set(id, room); kernel.open('you', id, name); kv.set('spaces', [...kv.get('spaces', []), { id, name }]); changed(room); return room;
}
export async function dropRoom(r) { if (r.shared) return r.as().remove(r.you); rooms.delete(r.id); kv.set('spaces', kv.get('spaces', []).filter(s => s.id !== r.id)); kernel.close(r.id); await db.wipe('copy', r.id); await db.wipe('steps', r.id); changed(r); }
export async function shared(list) {
  for (const s of list) if (!rooms.has(s.id)) { const r = new Room(s.id, s.name, true); rooms.set(s.id, r); await r.wake(); r.connect(); }
  for (const id of [...rooms.keys()]) if (rooms.get(id).shared && !list.some(s => s.id === id)) rooms.delete(id);
}
/** Everything happens inside one space at a time: this one. Your own is called Home. */
export const nameIt = r => r === home() ? 'Home' : r.name;
export const here = () => { const r = rooms.get(kv.get('here', 'home')); return r && r.id !== 'home' && isReady(r) ? r : home(); };
export const goTo = r => { kv.set('here', r.id); changed(r); };
/** Every space you can go to. The one from before you signed in was moved, so it isn't one of them. */
export const spaces = () => [...rooms.values()].filter(r => isReady(r) && (r.id !== 'home' || r === home()));
export const home = () => rooms.get(account.home) ?? rooms.get('home');
/** A space is ready to show once it has been here before, or the server has sent it. */
export const isReady = r => { try { r.about(); return true; } catch { return false; } };

// ── files: named by what is inside them, kept here, and sent to shared spaces ──
const KEPT = /^(image\/(png|jpeg|webp|gif)|(audio|video)\/[\w.+-]+|text\/(plain|csv|markdown)|application\/(pdf|json|zip|rtf|msword|vnd\.(openxmlformats-officedocument|ms-|oasis\.opendocument)[\w.+-]+))$/;
export const files = {
  async put(blob, room) { const b = await blob.arrayBuffer(), name = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join(''); await db.set('files', name, blob); if (room?.shared) { const r = await api('PUT', `spaces/${room.id}/files/${name}`, b, KEPT.test(blob.type.split(';')[0]) ? blob.type.split(';')[0] : 'application/octet-stream').catch(() => ({ no: 'It is only on this phone for now: there is no connection.' })); if (r.no) throw new No(r.no); } return name; },
  async get(name, room) { const had = await db.get('files', name); if (had) return had; if (!room?.shared) return null; const b = await api('GET', `spaces/${room.id}/files/${name}`).catch(() => null); if (b instanceof Blob) { await db.set('files', name, b); return b; } return null; },
  /** A small picture of something, made once and kept on this phone. A big photo is never opened just to show a thumbnail. */
  async thumb(name, room, type) { const k = 't:' + name; if (this.urls.has(k)) return this.urls.get(k); let t = await db.get('files', k); if (!t) { const b = await this.get(name, room); if (!b) return ''; t = await small(b, type).catch(() => null); if (!t) { this.urls.set(k, ''); return ''; } await db.set('files', k, t); } const u = URL.createObjectURL(t); this.urls.set(k, u); return u; },
  urls: new Map(), async url(name, room) { if (!this.urls.has(name)) { const b = await this.get(name, room); if (!b) return ''; this.urls.set(name, URL.createObjectURL(b)); } return this.urls.get(name); },
};
async function small(b, type) {
  let src, off = () => {}; if (type === 'clip') { const v = document.createElement('video'), u = URL.createObjectURL(b); v.muted = v.playsInline = true; v.preload = 'auto'; v.src = u; off = () => URL.revokeObjectURL(u); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 5000); }); try { v.currentTime = Math.min(.5, (v.duration || 1) / 3); await new Promise((ok, no) => { v.onseeked = ok; setTimeout(ok, 1500); }); } catch { /* the first frame will do */ } src = v; } else src = await createImageBitmap(b);
  const w = src.videoWidth ?? src.width, h = src.videoHeight ?? src.height, s = Math.min(w, h), c = document.createElement('canvas'); c.width = c.height = 280; c.getContext('2d').drawImage(src, (w - s) / 2, (h - s) / 3, s, s, 0, 0, 280, 280); src.close?.(); off(); return new Promise(r => c.toBlob(r, 'image/webp', .8));
}
export { No, kv };
