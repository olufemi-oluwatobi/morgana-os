// One space. It runs the same kernel as the phone, keeps every step, and tells everyone who is here.
import { DurableObject } from 'cloudflare:workers';
import wasm from '../../web/kernel.wasm';
import { Kernel, No, type Ask, type Program, type Role, type Step } from '../../web/morgana.js';
import { directory, no, person, type Env, type Said } from '../env';
import type { Arrival } from '../doors/door';
import { Keep } from './keep';

/** What a person's device may ask. Loading, saving and following are for the host alone. */
const MAY = new Set(['put', 'pour', 'change', 'bin', 'undo', 'redo', 'find', 'about', 'invite', 'remove', 'install', 'uninstall']);
/** Up to this many missed steps are sent one by one. Past that a device gets a fresh copy. */
const CATCH_UP = 500;

export class Space extends DurableObject<Env> {
  private id = this.ctx.id.name!;
  private keep = new Keep(this.ctx.storage, this.id);
  private kernel = new Kernel(wasm, { device: 's', keep: (_, step) => { this.keep.add(step); this.fresh.push(step); } });
  private fresh: Step[] = [];
  private here = this.keep.wake(this.kernel);

  /** Runs one thing, all of it or none. If a step can't be kept, the kernel goes back to what was. */
  private run<T>(fn: () => T): Said<T> {
    this.fresh = [];
    try {
      const ok = this.ctx.storage.transactionSync(fn);
      if (this.fresh.length) { this.tell(this.fresh); try { this.keep.copyIfDue(this.kernel, this.fresh.at(-1)!.n); } catch (e) { console.error('no copy taken', e); } }
      return { ok };
    } catch (e) {
      if (e instanceof No) return no(e.message);
      console.error(e);
      this.kernel.restart(); this.here = this.keep.wake(this.kernel);
      return no('That could not be saved. Nothing was changed.');
    }
  }

  make(who: string, name: string): Said<unknown> { if (this.here) return no('That space is already there.'); const r = this.run(() => this.kernel.open(who, this.id, name)); this.here = 'ok' in r; return r; }

  /** Something a person asks, from their phone: as themselves, or as an app they have open ("madeus@tobi"). */
  async ask(who: string, ask: Ask): Promise<Said<unknown>> {
    const as = ask.as ?? who;
    if (as !== who && !as.endsWith('@' + who)) return no('You can only act as yourself.');
    if (!MAY.has(ask.do)) return no('That can’t be asked from here.');
    let invited: string | null = null;
    if (ask.do === 'invite') { invited = await directory(this.env).find(String(ask.who)); if (!invited) return no('Nobody has that Morgana ID.'); ask = { ...ask, who: String(ask.who).trim().toLowerCase() }; }
    const r = this.run(() => this.kernel.ask({ ...ask, as, space: this.id, at: Date.now() }));
    if ('no' in r) return r;
    if (invited) await person(this.env, invited).joined(this.id, this.kernel.as(as, this.id).about().name);
    if (ask.do === 'remove') { const gone = String(ask.who), uid = await directory(this.env).find(gone); for (const ws of this.ctx.getWebSockets(gone)) ws.close(4403, 'You left this space.'); if (uid) await person(this.env, uid).left(this.id); }
    return r;
  }

  /** What came through a door. The door is added the first time, and belongs to the person whose account it is. */
  arrive(owner: string, door: string, things: Arrival[]): Said<{ fresh: number }> {
    return this.run(() => {
      const me = this.kernel.as(owner, this.id), kinds = [...new Set(things.map(t => t.kind))], had = me.about().programs[door];
      if (had && (had.sort !== 'door' || had.owner !== owner)) throw new No('Someone else’s door has that name here.');
      if (!had || kinds.some(k => !had.add?.includes(k))) me.install(door, { sort: 'door', add: [...new Set([...(had?.add ?? []), ...kinds])] });
      let fresh = 0;
      for (const kind of kinds) fresh += this.kernel.as(door, this.id).pour(kind, things.filter(t => t.kind === kind).map(({ f, source }) => ({ f, source }))).fresh ?? 0;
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

  // Live: every device in the space holds a socket. The object sleeps between messages and the sockets stay open.
  async fetch(req: Request): Promise<Response> {
    const who = req.headers.get('x-morgana-id')!, r = this.run(() => this.kernel.as(who, this.id).about());
    if ('no' in r) return Response.json(r, { status: 403 });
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
  private tell(steps: Step[]): void { const m = JSON.stringify({ steps }); for (const ws of this.ctx.getWebSockets()) try { ws.send(m); } catch { /* it left */ } }
}
export type { Program, Role };
