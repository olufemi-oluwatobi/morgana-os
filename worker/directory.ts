// One object for everyone: which Morgana ID belongs to whom, and the one address Composio sends news to.
// It is asked when someone claims an ID, invites somebody or connects their first account. Never on an ordinary call.
import { DurableObject } from 'cloudflare:workers';
import { Composio } from './externals/composio';
import { newKeys, type Keys } from './person/push';
import { no, type Env, type Said } from './env';

const TAKEN = new Set(['morgana', 'admin', 'support', 'help', 'home', 'store', 'you', 'me', 'system', 'everyone']);

export class Directory extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS names (name TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }
  claim(uid: string, name: string): Said<string> {
    const n = name.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{2,19}$/.test(n)) return no('A Morgana ID is 3 to 20 letters, numbers or underscores, and starts with a letter.');
    const mine = this.sql.exec<{ name: string }>('SELECT name FROM names WHERE uid=?', uid).toArray()[0];
    if (mine) return mine.name === n ? { ok: n } : no(`You are already ${mine.name}.`);
    if (TAKEN.has(n) || this.sql.exec('SELECT 1 FROM names WHERE name=?', n).toArray().length) return no('That one is taken.');
    this.sql.exec('INSERT INTO names VALUES (?,?,?)', n, uid, Date.now());
    return { ok: n };
  }
  find(name: string): string | null { return this.sql.exec<{ uid: string }>('SELECT uid FROM names WHERE name=?', name.trim().toLowerCase()).toArray()[0]?.uid ?? null; }

  private kept(k: string) { return this.sql.exec<{ v: string }>('SELECT v FROM kept WHERE k=?', k).toArray()[0]?.v ?? null; }
  /** Morgana's own pair of keys for notifications, made once. */
  async pushKeys(): Promise<Keys> { const had = this.kept('push'); if (had) return JSON.parse(had); const k = await newKeys(); this.sql.exec('INSERT OR IGNORE INTO kept VALUES (?,?)', 'push', JSON.stringify(k)); return JSON.parse(this.kept('push')!); }
  newsSecret() { return this.kept('news_secret'); }
  /** Asks Composio, once, to send news here. If its project already sends news elsewhere, that is left alone and we look for ourselves. */
  async listen(url: string): Promise<boolean> {
    if (this.kept('news_url') === url) return true;
    const secret = await new Composio(this.env.COMPOSIO_API_KEY).listenAt(url);
    if (!secret) return false;
    for (const [k, v] of [['news_url', url], ['news_secret', secret]]) this.sql.exec('INSERT INTO kept VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v);
    return true;
  }
}
