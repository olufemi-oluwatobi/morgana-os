// One person: their Morgana ID, the spaces they are in, and the accounts they connected. Accounts stay here. A space only
// ever receives what came in, never the key to where it came from.
import { DurableObject } from 'cloudflare:workers';
import { directory, newId, no, space, type Env, type Said } from '../env';
import { Composio } from '../doors/composio';
import type { Account } from '../doors/door';
import type { News } from '../doors/news';
import { DOORS } from '../doors';
import { Queue } from './queue';

type Row = { id: string; door: string; space: string; label: string; mark: string; watch: string; seen: number; trouble: string };
const MIN = 60_000, MOST = 40;

export class Person extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private uid = this.ctx.id.name!;
  /** How Composio knows this person. */
  private user = `mg_${this.uid}`;
  private composio = new Composio(this.env.COMPOSIO_API_KEY);
  private queue = new Queue(this.ctx.storage, n => this.look(n), (n, why) => { this.sql.exec('UPDATE accounts SET trouble=? WHERE id=?', why.slice(0, 300), n); });

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS me (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, door TEXT NOT NULL, space TEXT NOT NULL, label TEXT NOT NULL, mark TEXT NOT NULL DEFAULT '', watch TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0, trouble TEXT NOT NULL DEFAULT '')");
    this.sql.exec('CREATE TABLE IF NOT EXISTS heard (id TEXT PRIMARY KEY, at INTEGER NOT NULL)');
  }
  alarm() { return this.queue.run(); }
  private get(k: string) { return this.sql.exec<{ v: string }>('SELECT v FROM me WHERE k=?', k).toArray()[0]?.v ?? ''; }
  private set(k: string, v: string) { this.sql.exec('INSERT INTO me VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }

  // ── who they are, and where ──
  /** Their Morgana ID, or nothing yet. (Not "id": Cloudflare's handles already have one.) */
  known() { return this.get('id'); }
  me() { return { id: this.get('id'), home: this.get('home'), spaces: this.sql.exec<{ id: string; name: string }>('SELECT id, name FROM spaces ORDER BY at').toArray() }; }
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

  // ── what they connected ──
  private rows(k?: 'id' | 'space', v = ''): Row[] { return this.sql.exec<Row>(k ? `SELECT * FROM accounts WHERE ${k}=?` : 'SELECT * FROM accounts', ...(k ? [v] : [])).toArray(); }
  accounts() { return this.rows().map(({ id, door, space, label, seen, trouble, watch }) => ({ id, door, space, label, seen, trouble, told: !!watch })); }
  private mine(id: string) { return this.sql.exec('SELECT 1 FROM spaces WHERE id=?', id).toArray().length > 0; }

  /** Step one: the address to send the person to, so they can sign in to the app. */
  async signIn(door: string, into: string, site: string): Promise<Said<{ go: string }>> {
    const d = DOORS[door]; if (!d?.toolkit) return no('There is no such door.'); if (!this.mine(into)) return no('You are not in that space.');
    try { this.set(`into:${door}`, into); return { ok: { go: await this.composio.link(await this.composio.signIn(d.toolkit), this.user, `${site}/?connected=${door}`) } }; }
    catch (e) { return no((e as Error).message); }
  }
  /** Step two, when they come back: adds the accounts that are ready. Ask again if one is still `waiting`. */
  async connected(door: string, site: string): Promise<Said<{ added: number; waiting: boolean }>> {
    const d = DOORS[door]; if (!d?.toolkit) return no('There is no such door.');
    try {
      const all = await this.composio.accounts(this.user, d.toolkit); let added = 0;
      for (const c of all) {
        if (c.status !== 'ACTIVE') continue;
        const had = this.rows('id', c.id)[0]; if (had && !had.trouble) continue;
        const a: Account = { id: c.id, user: this.user, mark: '' };
        const label = c.label || await d.label?.(a, this.composio).catch(() => '') || d.name;
        // being told is a kindness, not a need: without it the door is looked through more often
        let watch = ''; if (d.news) try { if (await directory(this.env).listen(`${site}/api/news/composio`)) watch = await this.composio.watch(d.news.slug, c.id, d.news.config) ?? ''; } catch (e) { console.warn('no news for', door, (e as Error).message); }
        this.sql.exec("INSERT INTO accounts(id,door,space,label,watch) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET trouble='', watch=excluded.watch", c.id, door, this.get(`into:${door}`) || this.get('home'), label, watch);
        await this.queue.add(c.id); added++;
      }
      return { ok: { added, waiting: all.some(c => c.status.startsWith('INITIA')) } };
    } catch (e) { return no((e as Error).message); }
  }
  /** A feed: nothing to sign in to, only an address. */
  async follow(address: string, into: string): Promise<Said<{ label: string }>> {
    let u: URL; try { u = new URL(address.trim()); } catch { return no('That is not a web address.'); }
    if (u.protocol !== 'https:') return no('Use an address that starts with https.'); if (!this.mine(into)) return no('You are not in that space.');
    if (this.rows('id', u.href)[0]) return no('You already follow that.'); if (this.rows().length >= MOST) return no(`You can have up to ${MOST} doors.`);
    try { const label = await DOORS.feed!.label!({ id: u.href, user: '', mark: '' }, this.composio); this.sql.exec('INSERT INTO accounts(id,door,space,label) VALUES (?,?,?,?)', u.href, 'feed', into, label); await this.queue.add(u.href); return { ok: { label } }; }
    catch (e) { return no((e as Error).message); }
  }
  async disconnect(id: string): Promise<Said<true>> {
    const a = this.rows('id', id)[0]; if (!a) return no('There is nothing there.');
    if (DOORS[a.door]?.toolkit) { if (a.watch) await this.composio.unwatch(a.watch).catch(() => {}); try { await this.composio.forget(id); } catch (e) { if (!(e as { gone?: boolean }).gone) return no((e as Error).message); } }
    this.queue.drop(id); this.sql.exec('DELETE FROM accounts WHERE id=?', id); return { ok: true };
  }

  // ── what comes in ──
  private async deliver(a: Row, things: { kind: string; source: string; f: Record<string, unknown> }[]): Promise<void> {
    if (!things.length) return;
    const r = await space(this.env, a.space).arrive(this.known(), `${a.door}.${this.known()}`, things.map(t => ({ ...t, source: `${a.id}/${t.source}`, f: { ...t.f, account: a.label } })));
    if ('no' in r) throw new Error(r.no);
  }
  /** Looks through one door. Returns how long to wait before the next look. */
  private async look(id: string): Promise<number | null> {
    const a = this.rows('id', id)[0], d = a && DOORS[a.door]; if (!a || !d) return null;
    const r = await d.read({ id, user: this.user, mark: a.mark }, this.composio);
    await this.deliver(a, r.things);
    this.sql.exec("UPDATE accounts SET mark=?, seen=?, trouble='' WHERE id=?", r.mark, Date.now(), id);
    return (a.watch ? d.every.told : d.every.untold) * MIN;
  }
  /** Composio told us something. It may say so twice, and it may be about an account that is gone. */
  async news(n: News): Promise<void> {
    const a = this.rows('id', n.account)[0], d = a && DOORS[a.door]; if (!a || !d) return;
    if (this.sql.exec('SELECT 1 FROM heard WHERE id=?', n.id).toArray().length) return;
    if (n.type === 'composio.connected_account.expired') { this.queue.drop(a.id); this.sql.exec('UPDATE accounts SET trouble=? WHERE id=?', `${d.name} needs you to sign in again.`, a.id); }
    else if (d.news && n.slug === d.news.slug) { const things = d.news.read(n.data); if (things.length) await this.deliver(a, things); else await this.queue.add(a.id); }
    this.sql.exec('INSERT OR IGNORE INTO heard VALUES (?,?)', n.id, Date.now()); this.sql.exec('DELETE FROM heard WHERE at<?', Date.now() - 2 * 864e5);
  }
}
