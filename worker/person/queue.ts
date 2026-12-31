// Work to do later, on the object's own alarm. From Kawarimi, made general: there is no timer for the whole site, so each
// person's work wakes only them. A job has a name, and putting the same name in again moves it instead of doubling it.
export class Queue {
  constructor(private store: DurableObjectStorage, private work: (name: string) => Promise<number | null>, private gaveUp: (name: string, why: string) => void) {
    store.sql.exec('CREATE TABLE IF NOT EXISTS jobs (name TEXT PRIMARY KEY, due INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)');
  }
  async add(name: string, wait = 0): Promise<void> { this.store.sql.exec('INSERT INTO jobs(name,due) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET due=MIN(due,excluded.due), tries=0', name, Date.now() + wait); await this.set(); }
  drop(name: string): void { this.store.sql.exec('DELETE FROM jobs WHERE name=?', name); }
  /** One run. The free plan allows 50 outside calls in a run and a job makes a handful, so it does six and hands over. */
  async run(): Promise<void> {
    const due = this.store.sql.exec<{ name: string; tries: number }>('SELECT name, tries FROM jobs WHERE due<=? ORDER BY due LIMIT 6', Date.now()).toArray();
    for (const j of due) {
      try { const again = await this.work(j.name); if (again === null) this.drop(j.name); else this.store.sql.exec('UPDATE jobs SET due=?, tries=0 WHERE name=?', Date.now() + again, j.name); }
      catch (e) { const why = e instanceof Error ? e.message : String(e), gone = (e as { gone?: boolean }).gone === true || j.tries >= 5; if (gone) { this.drop(j.name); this.gaveUp(j.name, why); } else this.store.sql.exec('UPDATE jobs SET due=?, tries=tries+1 WHERE name=?', Date.now() + 60_000 * 3 ** j.tries, j.name); }
    }
    await this.set();
  }
  private async set(): Promise<void> { const d = this.store.sql.exec<{ d: number | null }>('SELECT MIN(due) d FROM jobs').one().d; if (d === null) await this.store.deleteAlarm(); else await this.store.setAlarm(Math.max(d, Date.now() + 50)); }
}
