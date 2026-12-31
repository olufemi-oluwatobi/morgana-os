// What a space keeps: every step, in order, and now and then a saved copy so waking up is quick.
import type { Kernel } from '../../web/morgana.js';

/** Take a new copy after this many steps. A copy costs one written row per thousand items. */
const EVERY = 300;

export class Keep {
  private last = 0;
  constructor(private store: DurableObjectStorage, private id: string) {
    store.sql.exec('CREATE TABLE IF NOT EXISTS steps (n INTEGER PRIMARY KEY, step TEXT NOT NULL)');
    store.sql.exec('CREATE TABLE IF NOT EXISTS copy (page INTEGER PRIMARY KEY, n INTEGER NOT NULL, body TEXT NOT NULL)');
  }
  /** Puts the space back into the kernel. False if there is nothing kept: this space does not exist. */
  wake(k: Kernel): boolean {
    const copy = this.store.sql.exec<{ n: number; body: string }>('SELECT n, body FROM copy ORDER BY page').toArray();
    this.last = copy[0]?.n ?? 0;
    const steps = this.since(this.last);
    if (!copy.length && !steps.length) return false;
    k.load(this.id, steps, copy.map(p => p.body));
    return true;
  }
  add(step: { n: number }): void { this.store.sql.exec('INSERT INTO steps VALUES (?,?)', step.n, JSON.stringify(step)); }
  since(n: number, most = 100_000): { n: number }[] { return this.store.sql.exec<{ step: string }>('SELECT step FROM steps WHERE n>? ORDER BY n LIMIT ?', n, most).toArray().map(r => JSON.parse(r.step)); }
  copyIfDue(k: Kernel, n: number): void {
    if (n - this.last < EVERY) return;
    this.store.transactionSync(() => { this.store.sql.exec('DELETE FROM copy'); let page = 0; for (const body of k.save(this.id)) this.store.sql.exec('INSERT INTO copy VALUES (?,?,?)', page++, n, body); });
    this.last = n;
  }
}
