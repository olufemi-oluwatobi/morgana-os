// One space. It runs the same kernel as the phone, keeps every step, and tells everyone who is here.
import { DurableObject } from 'cloudflare:workers';
import wasm from '../../web/kernel.wasm';
import { Kernel, No, type Ask, type Program, type Role, type Step } from '../../web/morgana.js';
import { respond } from '../../web/personas.js';
import { directory, no, person, type Env, type Said } from '../env';
import type { Arrival } from '../externals/external';
import { Files } from './files';
import { Helpers } from './helpers';
import { grants, type Host, type Way } from '../../web/api.js';
import { Keep } from './keep';

/** What a person's device may ask. Loading, saving and following are for the host alone. */
const MAY = new Set(['put', 'pour', 'change', 'bin', 'undo', 'redo', 'find', 'about', 'invite', 'remove', 'install', 'uninstall']);
/** Up to this many missed steps are sent one by one. Past that a device gets a fresh copy. */
const CATCH_UP = 500;

export class Space extends DurableObject<Env> {
  private id = this.ctx.id.name!;
  private keep = new Keep(this.ctx.storage, this.id);
  private files = new Files(this.ctx.storage);
  private helpers = new Helpers(this.ctx.storage);
  private kernel = new Kernel(wasm, { device: 's', keep: (_, step) => { this.keep.add(step); this.fresh.push(step); } });
  private fresh: Step[] = [];
  /** The request being answered, so the phone that sent it knows its own steps when they come back. */
  private key?: string;
  private here = this.keep.wake(this.kernel);

  /** Runs one thing, all of it or none. If a step can't be kept, the kernel goes back to what was. */
  private run<T>(fn: () => T): Said<T> {
    this.fresh = [];
    try {
      const ok = this.ctx.storage.transactionSync(fn);
      if (this.fresh.length) { this.tell(this.fresh, this.key); try { this.keep.copyIfDue(this.kernel, this.fresh.at(-1)!.n); } catch (e) { console.error('no copy taken', e); } }
      return { ok };
    } catch (e) {
      if (e instanceof No) return no(e.message);
      console.error(e);
      this.kernel.restart(); this.here = this.keep.wake(this.kernel);
      return no('That could not be saved. Nothing was changed.');
    }
  }

  make(who: string, name: string): Said<unknown> { if (this.here) return no('That space is already there.'); const r = this.run(() => this.kernel.open(who, this.id, name)); this.here = 'ok' in r; return r; }

  /** Joins someone who said yes. Whoever invited them must still be able to. */
  join(by: string, who: string, role: Role): Said<string> { return this.run(() => { const s = this.kernel.as(by, this.id); if (!s.about().members[who]) s.invite(who, role); return s.about().name; }); }

  /** Something a person asks, from their phone: as themselves, or as an app they have open ("madeus@tobi"). */
  async ask(who: string, ask: Ask): Promise<Said<unknown>> {
    const as = ask.as ?? who;
    const undoes = ask.do === 'undo' && this.helpers.one(as)?.by === who; // whoever let a helper in can take back what it did
    if (as !== who && !as.endsWith('@' + who) && !undoes) return no('You can only act as yourself.');
    if (!MAY.has(ask.do)) return no('That can’t be asked from here.');
    if (ask.do === 'invite') {
      const name = String(ask.who).trim().toLowerCase(), about = this.run(() => this.kernel.as(as, this.id).about()); if ('no' in about) return about;
      // someone already here gets their new role now. Anyone else is asked first
      if (about.ok.members[name]) ask = { ...ask, who: name };
      else {
        if (about.ok.you !== 'manage' || as !== who) return no('You can’t add people here.'); if (!['look', 'add', 'change', 'manage'].includes(String(ask.role))) return no('Choose what they may do.');
        const uid = await directory(this.env).find(name); if (!uid) return no('Nobody has that Morgana ID.');
        await person(this.env, uid).invited({ space: this.id, name: about.ok.name, by: who, role: ask.role as Role }); return { ok: { asked: name } };
      }
    }
    const { key, zone: _, ...rest } = ask as Ask & { key?: string };
    if (key && !(typeof key === 'string' && key.length < 60 && this.keep.first(key))) return { ok: { again: true } };
    this.key = key; const r = this.run(() => this.kernel.ask({ ...rest, as, space: this.id, at: Date.now() })); this.key = undefined;
    if ('no' in r) return r;
    if (ask.do === 'put' && ask.kind === 'message') {
      const id = (r.ok as { id?: string }).id; if (id) this.run(() => respond(this.kernel, this.id, who, id, { now: Date.now(), zone: Number(ask.zone) || 0 }));
      await this.tellAway(who, (ask.f ?? {}) as { text?: string });
    }
    if (ask.do === 'remove') { const gone = String(ask.who), uid = await directory(this.env).find(gone); for (const ws of this.ctx.getWebSockets(gone)) ws.close(4403, 'You left this space.'); if (uid) await person(this.env, uid).left(this.id); }
    return r;
  }

  // ── helpers: an AI, or any program, that someone let in with a key ──
  /** Lets one in. `may` is { task: 'see' | 'ask' | 'do' }. Only someone who manages the space can, and the kernel checks. */
  async letIn(who: string, name: string, may: Record<string, string>): Promise<Said<{ id: string; key: string }>> {
    name = name.trim().slice(0, 40); if (!name) return no('Give it a name.'); if (this.helpers.list().length >= 20) return no('A space can have up to 20 helpers.');
    const stem = 'ai-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'helper'), taken = this.run(() => this.kernel.as(who, this.id).about()); if ('no' in taken) return taken; let id = stem; for (let i = 2; taken.ok.programs[id]; i++) id = `${stem}-${i}`;
    const r = this.run(() => this.kernel.as(who, this.id).install(id, grants(may).program)); if ('no' in r) return r; return { ok: { id, key: await this.helpers.add(this.id, { id, name, by: who, may }) } };
  }
  helperList(who: string): Said<unknown> { return this.run(() => { this.kernel.as(who, this.id).about(); return this.helpers.list(); }); }
  helperMay(who: string, id: string, may: Record<string, string>): Said<true> { if (!this.helpers.one(id)) return no('There is nothing there.'); const r = this.run(() => this.kernel.as(who, this.id).install(id, grants(may).program)); if ('no' in r) return r; this.helpers.change(id, may); return { ok: true }; }
  letGo(who: string, id: string): Said<true> { if (!this.helpers.one(id)) return no('There is nothing there.'); const r = this.run(() => this.kernel.as(who, this.id).uninstall(id)); if ('no' in r) return r; this.helpers.drop(id); return { ok: true }; }
  private way(id: string): Way {
    const as = () => this.kernel.as(id, this.id), w = <T>(fn: () => T): T => { const r = this.run(fn); if ('no' in r) throw new No(r.no); return r.ok; };
    return { find: q => w(() => as().find(q)), get: i => w(() => as().get(i)), about: () => w(() => as().about()), put: (kind, f) => { const { id } = w(() => as().put(kind, f)); return { id }; }, change: (i, set) => w(() => as().change([i, set])), bin: i => w(() => as().bin(i)), undo: () => w(() => as().undo()) };
  }
  /** What a helper can reach here: this space's files, and the person who let it in. */
  private host(by: string, id: string): Host {
    const to = async () => { const uid = await directory(this.env).find(by); if (!uid) throw new No('That person isn’t here any more.'); return person(this.env, uid); };
    return { file: async n => { const r = this.files.get(n); return r.ok ? { type: r.headers.get('content-type')!, bytes: await r.arrayBuffer() } : null; }, keep: async (b, type) => { const buf = b.slice().buffer as ArrayBuffer, n = await Files.nameOf(buf), why = await this.files.put(n, type, buf); if (why) throw new No(why); return n; },
      notify: async n => { await (await to()).notify({ title: n.title, text: n.text, space: this.id, open: n.open ?? 'spaces' }); return { told: true }; }, remind: async (name, at, n) => { const r = await (await to()).remind(`${id}:${this.id}:${name}`, at, { title: n.title ?? '', text: n.text ?? '', space: this.id, open: 'spaces' }); if ('no' in r) throw new No(r.no); return { set: at !== null }; } };
  }
  /** A request with a helper's key: one action, or one message from an AI app. */
  async helper(secret: string, q: { action?: string; input?: unknown; mcp?: unknown; head?: { version: string | null; method: string | null; name: string | null } }): Promise<{ status: number; body: object | null }> {
    const h = this.here ? await this.helpers.who(secret) : null; if (!h) return { status: 401, body: no('That key doesn’t open anything.') }; if (h === 'slow') return { status: 429, body: no('Slow down a little, then try again.') };
    const k = this.way(h.id), host = this.host(h.by, h.id); if (q.mcp !== undefined) return this.helpers.mcp(h, k, host, q.mcp, q.head!); const r = await this.helpers.act(h, k, host, String(q.action), q.input ?? {}); return { status: 'no' in r ? 400 : 200, body: r };
  }

  /** What came through an external. The external is added the first time, and belongs to the person whose account it is. */
  arrive(owner: string, external: string, things: Arrival[]): Said<{ fresh: number }> {
    return this.run(() => {
      const me = this.kernel.as(owner, this.id), kinds = [...new Set(things.map(t => t.kind))], had = me.about().programs[external];
      if (had && (had.sort !== 'external' || had.owner !== owner)) throw new No('Someone else’s external has that name here.');
      if (!had || kinds.some(k => !had.add?.includes(k))) me.install(external, { sort: 'external', add: [...new Set([...(had?.add ?? []), ...kinds])] });
      let fresh = 0;
      for (const kind of kinds) fresh += this.kernel.as(external, this.id).pour(kind, things.filter(t => t.kind === kind).map(({ f, source }) => ({ f, source }))).fresh ?? 0;
      return { fresh };
    });
  }

  /** What a device missed since step `n`: the steps, or a whole copy when there are too many. */
  catchUp(who: string, n: number): Said<{ n: number; steps: Step[]; pages?: string[] }> {
    return this.run(() => {
      const now = this.kernel.as(who, this.id).about().steps, all = n <= 0 || n > now || now - n > CATCH_UP;
      return all ? { n: now, steps: [], pages: [...this.kernel.save(this.id)] } : { n: now, steps: this.keep.since(n) as Step[] };
    });
  }

  /** A message goes as a notification to members who have nothing open here. */
  private async tellAway(from: string, f: { text?: string }): Promise<void> {
    const { name, members } = this.kernel.as(from, this.id).about(), away = Object.keys(members).filter(m => m !== from && !this.ctx.getWebSockets(m).length).slice(0, 20);
    this.ctx.waitUntil(Promise.allSettled(away.map(async m => { const uid = await directory(this.env).find(m); if (uid) await person(this.env, uid).notify({ title: `${from}, in ${name}`, text: String(f.text ?? '').slice(0, 140), space: this.id, open: 'chat' }); })));
  }

  // Live: every device in the space holds a socket. The object sleeps between messages and the sockets stay open.
  async fetch(req: Request): Promise<Response> {
    const who = req.headers.get('x-morgana-id')!, r = this.run(() => this.kernel.as(who, this.id).about()), file = new URL(req.url).pathname.split('/files/')[1];
    if ('no' in r) return Response.json(r, { status: 403 });
    if (file) {
      if (req.method === 'GET') return this.files.get(file);
      if (r.ok.you === 'look') return Response.json(no('You can’t add files here.'), { status: 403 });
      const why = await this.files.put(file, req.headers.get('content-type')?.split(';')[0] ?? '', await req.arrayBuffer()); return Response.json(why ? no(why) : { ok: file }, { status: why ? 400 : 200 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [who]);
    return new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': 'morgana' } });
  }
  async webSocketMessage(ws: WebSocket, m: string | ArrayBuffer): Promise<void> {
    let q: { re?: unknown; since?: number; ask?: Ask };
    try { q = JSON.parse(String(m)); } catch { return ws.close(4400, 'I can’t read that.'); }
    const who = this.ctx.getTags(ws)[0]!, out = typeof q.since === 'number' ? this.catchUp(who, q.since) : q.ask ? await this.ask(who, q.ask) : no('Ask for something.');
    ws.send(JSON.stringify({ re: q.re, ...out }));
  }
  webSocketClose(ws: WebSocket, code: number): void { try { ws.close(code === 1006 ? 1000 : code); } catch { /* already closed */ } }
  private tell(steps: Step[], key?: string): void { const m = JSON.stringify({ steps, key }); for (const ws of this.ctx.getWebSockets()) try { ws.send(m); } catch { /* it left */ } }
}
export type { Program, Role };
