// Every door Morgana has.
import type { Door } from './door';
import { gmail } from './gmail';
import { feed } from './feed';

export const DOORS: Record<string, Door> = Object.fromEntries([gmail, feed].map(d => [d.id, d]));
