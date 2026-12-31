// Every external Morgana has.
import type { External } from './external';
import { gmail } from './gmail';
import { feed } from './feed';

export const EXTERNALS: Record<string, External> = Object.fromEntries([gmail, feed].map(d => [d.id, d]));
