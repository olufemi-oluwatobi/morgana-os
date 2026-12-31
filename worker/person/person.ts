// One person: their Morgana ID, the spaces they are in, and the accounts they connected. Accounts stay here. A space only
// ever receives what came in, never the key to where it came from.
import { DurableObject } from 'cloudflare:workers';
import { directory, newId, no, space, type Env, type Said } from '../env';
import { Composio } from '../externals/composio';
import type { Account } from '../externals/external';
import type { News } from '../externals/news';
import { EXTERNALS } from '../externals';
import { isPushService, push, type Notice, type Phone } from './push';
import type { Role } from '../../web/morgana.js';
import { Queue } from './queue';

type Row = { id: string; external: string; space: string; label: string; mark: string; watch: string; seen: number; trouble: string };
const MIN = 60_000, MOST = 40;
export interface Invite { space: string; name: string; by: string; role: Role }

export class Person extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private uid = this.ctx.id.name!;
  /** How Composio knows this person. */
  private user = `mg_${this.uid}`;
  private composio = new Composio(this.env.COMPOSIO_API_KEY);
  private queue = new Queue(this.ctx.storage, n => n.startsWith('ring:') ? this.ring(n) : this.look(n), (n, why) => { this.sql.exec('UPDATE accounts SET trouble=? WHERE id=?', why.slice(0, 300), n); });

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS me (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, external TEXT NOT NULL, space TEXT NOT NULL, label TEXT NOT NULL, mark TEXT NOT NULL DEFAULT '', watch TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0, trouble TEXT NOT NULL DEFAULT '')");
    this.sql.exec('CREATE TABLE IF NOT EXISTS invites (space TEXT PRIMARY KEY, name TEXT NOT NULL, by TEXT NOT NULL, role TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS phones (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS rings (name TEXT PRIMARY KEY, notice TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS heard (id TEXT PRIMARY KEY, at INTEGER NOT NULL)');
  }
  alarm() { return this.queue.run(); }
  private get(k: string) { return this.sql.exec<{ v: string }>('SELECT v FROM me WHERE k=?', k).toArray()[0]?.v ?? ''; }
  private set(k: string, v: string) { this.sql.exec('INSERT INTO me VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }

  // ── who they are, and where ──
  /** Their Morgana ID, or nothing yet. (Not "id": Cloudflare's handles already have one.) */
  known() { return this.get('id'); }
  me() { return { id: this.get('id'), home: this.get('home'), spaces: this.sql.exec<{ id: string; name: string }>('SELECT id, name FROM spaces ORDER BY at').toArray(), invites: this.sql.exec<{ space: string; name: string; by: string; role: string }>('SELECT * FROM invites').toArray() }; }
  async claim(name: string): Promise<Said<ReturnType<Person['me']>>> {
    const r = await directory(this.env).claim(this.uid, name); if ('no' in r) return r;
    this.set('id', r.ok);
    if (!this.get('home')) { const h = await this.make('Home'); if ('no' in h) return h; this.set('home', h.ok.id); }
    return { ok: this.me() };
  }
  async make(name: string): Promise<Said<{ id: string }>> {
    const who = this.known(), n = name.trim().slice(0, 60); if (!who) return no('Choose your Morgana ID first.'); if (!n) return no('Give the space a name.');
    const id = newId(), r = await space(this.env, id).make(who, n); if ('no' in r) return r;
    this.joined(id, n); return { ok: { id } };
  }
  joined(id: string, name: string): void { this.sql.exec('INSERT OR IGNORE INTO spaces VALUES (?,?,?)', id, name, Date.now()); }
  /** Out of a space, but their accounts stay theirs: what fed that space feeds home from now on. */
  left(id: string): void {
    this.sql.exec('DELETE FROM spaces WHERE id=?', id);
    if (this.get('home') === id) this.set('home', this.me().spaces[0]?.id ?? '');
    this.sql.exec('UPDATE accounts SET space=? WHERE space=?', this.get('home'), id);
  }

  // ── being asked, told and reminded ──
  async invited(i: Invite): Promise<void> {
    if (this.mine(i.space) || this.sql.exec<{ n: number }>('SELECT COUNT(*) n FROM invites').one().n >= 50) return;
    this.sql.exec('INSERT INTO invites VALUES (?,?,?,?) ON CONFLICT(space) DO UPDATE SET by=excluded.by, role=excluded.role', i.space, i.name, i.by, i.role);
    await this.notify({ title: `${i.by} invited you`, text: `Join ${i.name}?`, open: 'spaces' });
  }
  async answer(id: string, yes: boolean): Promise<Said<ReturnType<Person['me']>>> {
    const i = this.sql.exec<{ space: string; by: string; role: string }>('SELECT * FROM invites WHERE space=?', id).toArray()[0]; if (!i) return no('That invitation is gone.');
    this.sql.exec('DELETE FROM invites WHERE space=?', id);
    if (yes) { const r = await space(this.env, id).join(i.by, this.known(), i.role as Role); if ('no' in r) return no('That invitation no longer works. Ask for a new one.'); this.joined(id, r.ok); }
    return { ok: this.me() };
  }
  phone(p: Phone): Said<true> {
    if (!isPushService(p.endpoint) || typeof p.p256dh !== 'string' || typeof p.auth !== 'string') return no('This phone can’t be told.');
    this.sql.exec('INSERT OR REPLACE INTO phones VALUES (?,?,?)', p.endpoint, p.p256dh, p.auth); this.sql.exec('DELETE FROM phones WHERE rowid NOT IN (SELECT rowid FROM phones ORDER BY rowid DESC LIMIT 5)'); return { ok: true };
  }
  /** To every phone they turned notifications on for. */
  async notify(n: Notice): Promise<void> {
    const phones = this.sql.exec<{ endpoint: string; p256dh: string; auth: string }>('SELECT * FROM phones').toArray(); if (!phones.length) return;
    const keys = await directory(this.env).pushKeys();
    await Promise.all(phones.map(async p => { try { if (!await push(p, n, keys)) this.sql.exec('DELETE FROM phones WHERE endpoint=?', p.endpoint); } catch (e) { console.warn('not told', (e as Error).message); } }));
  }
  /** Reminds them at a time. The same name again moves it, and no time takes it away. */
  async remind(name: string, at: number | null, n: Notice): Promise<Said<true>> {
    const k = `ring:${name.slice(0, 80)}`; this.queue.drop(k); this.sql.exec('DELETE FROM rings WHERE name=?', k);
    if (at === null) return { ok: true }; if (!(at > Date.now() - MIN && at < Date.now() + 366 * 864e5)) return no('That time has passed, or is too far away.');
    this.sql.exec('INSERT INTO rings VALUES (?,?)', k, JSON.stringify({ title: String(n.title).slice(0, 120), text: String(n.text).slice(0, 300), space: n.space, open: n.open })); await this.queue.add(k, at - Date.now()); return { ok: true };
  }
  private async ring(k: string): Promise<null> { const r = this.sql.exec<{ notice: string }>('SELECT notice FROM rings WHERE name=?', k).toArray()[0]; if (r) await this.notify(JSON.parse(r.notice)); this.sql.exec('DELETE FROM rings WHERE name=?', k); return null; }

  // ── what they connected ──
  private rows(k?: 'id' | 'space', v = ''): Row[] { return this.sql.exec<Row>(k ? `SELECT * FROM accounts WHERE ${k}=?` : 'SELECT * FROM accounts', ...(k ? [v] : [])).toArray(); }
  accounts() { return this.rows().map(({ id, external, space, label, seen, trouble, watch }) => ({ id, external, space, label, seen, trouble, told: !!watch })); }
  private mine(id: string) { return this.sql.exec('SELECT 1 FROM spaces WHERE id=?', id).toArray().length > 0; }

  /** Step one: the address to send the person to, so they can sign in to the app. */
  async signIn(external: string, into: string, site: string): Promise<Said<{ go: string }>> {
    const d = EXTERNALS[external]; if (!d?.toolkit) return no('There is no such external.'); if (!this.mine(into)) return no('You are not in that space.');
    try { this.set(`into:${external}`, into); return { ok: { go: await this.composio.link(await this.composio.signIn(d.toolkit), this.user, `${site}/?connected=${external}`) } }; }
    catch (e) { return no((e as Error).message); }
  }
  /** Step two, when they come back: adds the accounts that are ready. Ask again if one is still `waiting`. */
  async connected(external: string, site: string): Promise<Said<{ added: number; waiting: boolean }>> {
    const d = EXTERNALS[external]; if (!d?.toolkit) return no('There is no such external.');
    try {
      const all = await this.composio.accounts(this.user, d.toolkit); let added = 0;
      for (const c of all) {
        if (c.status !== 'ACTIVE') continue;
        const had = this.rows('id', c.id)[0]; if (had && !had.trouble) continue;
        const a: Account = { id: c.id, user: this.user, mark: '' };
        const label = c.label || await d.label?.(a, this.composio).catch(() => '') || d.name;
        // being told is a kindness, not a need: without it the external is looked through more often
        let watch = ''; if (d.news) try { if (await directory(this.env).listen(`${site}/api/news/composio`)) watch = await this.composio.watch(d.news.slug, c.id, d.news.config) ?? ''; } catch (e) { console.warn('no news for', external, (e as Error).message); }
        this.sql.exec("INSERT INTO accounts(id,external,space,label,watch) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET trouble='', watch=excluded.watch", c.id, external, this.get(`into:${external}`) || this.get('home'), label, watch);
        await this.queue.add(c.id); added++;
      }
      return { ok: { added, waiting: all.some(c => c.status.startsWith('INITIA')) } };
    } catch (e) { return no((e as Error).message); }
  }
  /** A feed: nothing to sign in to, only an address. */
  async follow(address: string, into: string): Promise<Said<{ label: string }>> {
    let u: URL; try { u = new URL(address.trim()); } catch { return no('That is not a web address.'); }
    if (u.protocol !== 'https:') return no('Use an address that starts with https.'); if (!this.mine(into)) return no('You are not in that space.');
    if (this.rows('id', u.href)[0]) return no('You already follow that.'); if (this.rows().length >= MOST) return no(`You can have up to ${MOST} externals.`);
    try { const label = await EXTERNALS.feed!.label!({ id: u.href, user: '', mark: '' }, this.composio); this.sql.exec('INSERT INTO accounts(id,external,space,label) VALUES (?,?,?,?)', u.href, 'feed', into, label); await this.queue.add(u.href); return { ok: { label } }; }
    catch (e) { return no((e as Error).message); }
  }
  async disconnect(id: string): Promise<Said<true>> {
    const a = this.rows('id', id)[0]; if (!a) return no('There is nothing there.');
    if (EXTERNALS[a.external]?.toolkit) { if (a.watch) await this.composio.unwatch(a.watch).catch(() => {}); try { await this.composio.forget(id); } catch (e) { if (!(e as { gone?: boolean }).gone) return no((e as Error).message); } }
    this.queue.drop(id); this.sql.exec('DELETE FROM accounts WHERE id=?', id); return { ok: true };
  }

  // ── what comes in ──
  private async deliver(a: Row, things: { kind: string; source: string; f: Record<string, unknown> }[]): Promise<void> {
    if (!things.length) return;
    const r = await space(this.env, a.space).arrive(this.known(), `${a.external}.${this.known()}`, things.map(t => ({ ...t, source: `${a.id}/${t.source}`, f: { ...t.f, account: a.label } })));
    if ('no' in r) throw new Error(r.no);
  }
  /** Looks through one external. Returns how long to wait before the next look. */
  private async look(id: string): Promise<number | null> {
    const a = this.rows('id', id)[0], d = a && EXTERNALS[a.external]; if (!a || !d) return null;
    const r = await d.read({ id, user: this.user, mark: a.mark }, this.composio);
    await this.deliver(a, r.things);
    this.sql.exec("UPDATE accounts SET mark=?, seen=?, trouble='' WHERE id=?", r.mark, Date.now(), id);
    return (a.watch ? d.every.told : d.every.untold) * MIN;
  }
  /** Composio told us something. It may say so twice, and it may be about an account that is gone. */
  async news(n: News): Promise<void> {
    const a = this.rows('id', n.account)[0], d = a && EXTERNALS[a.external]; if (!a || !d) return;
    if (this.sql.exec('SELECT 1 FROM heard WHERE id=?', n.id).toArray().length) return;
    if (n.type === 'composio.connected_account.expired') { this.queue.drop(a.id); this.sql.exec('UPDATE accounts SET trouble=? WHERE id=?', `${d.name} needs you to sign in again.`, a.id); }
    else if (d.news && n.slug === d.news.slug) { const things = d.news.read(n.data); if (things.length) await this.deliver(a, things); else await this.queue.add(a.id); }
    this.sql.exec('INSERT OR IGNORE INTO heard VALUES (?,?)', n.id, Date.now()); this.sql.exec('DELETE FROM heard WHERE at<?', Date.now() - 2 * 864e5);
  }
}
