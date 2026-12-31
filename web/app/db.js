// What this phone keeps, in its own database. If the browser gives us none, things last until the page closes.
const STORES = ['kv', 'steps', 'copy', 'files'], mem = Object.fromEntries(STORES.map(s => [s, new Map()]));
const ready = new Promise(ok => { try { const r = indexedDB.open('morgana', 1); r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null); } catch { ok(null); } });
const key = k => Array.isArray(k) ? k.join('\n') : k;
async function run(store, mode, fn) { const d = await ready; if (!d) return undefined; return new Promise((ok, bad) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => bad(t.error); }); }
export const db = {
  async get(s, k) { const v = await run(s, 'readonly', o => o.get(k)).catch(() => undefined); return v ?? mem[s].get(key(k)); },
  async set(s, k, v) { mem[s].set(key(k), v); await run(s, 'readwrite', o => o.put(v, k)).catch(() => {}); },
  async del(s, k) { mem[s].delete(key(k)); await run(s, 'readwrite', o => o.delete(k)).catch(() => {}); },
  /** Everything whose key starts with this. */
  async all(s, head) { if (!await ready) return [...mem[s]].filter(([k]) => k.startsWith(head + '\n')).map(([, v]) => v); return await run(s, 'readonly', o => o.getAll(IDBKeyRange.bound([head], [head, []]))).catch(() => []) ?? []; },
  async wipe(s, head) { for (const k of [...mem[s].keys()]) if (k.startsWith(head + '\n')) mem[s].delete(k); await run(s, 'readwrite', o => o.delete(IDBKeyRange.bound([head], [head, []]))).catch(() => {}); },
  async swap(s, head, values) { await this.wipe(s, head); await Promise.all(values.map((v, i) => this.set(s, [head, i], v))); },
};
/** Small settings, read at once. */
export const kv = { get(k, d) { try { return JSON.parse(localStorage.getItem('mg.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('mg.' + k, JSON.stringify(v)); } catch { /* no room, or not allowed */ } } };
export const newId = () => 'p' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
