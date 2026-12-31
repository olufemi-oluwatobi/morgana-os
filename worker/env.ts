import type { Space } from './space/space';
import type { Person } from './person/person';
import type { Directory } from './directory';

export interface Env {
  SPACE: DurableObjectNamespace<Space>;
  PERSON: DurableObjectNamespace<Person>;
  DIRECTORY: DurableObjectNamespace<Directory>;
  ASSETS: Fetcher;
  CLERK_PUBLISHABLE_KEY?: string;
  COMPOSIO_API_KEY?: string;
}
export const space = (env: Env, id: string) => env.SPACE.get(env.SPACE.idFromName(id));
export const person = (env: Env, uid: string) => env.PERSON.get(env.PERSON.idFromName(uid));
export const directory = (env: Env) => env.DIRECTORY.get(env.DIRECTORY.idFromName('directory'));

/** Something to tell the person, in words fit to show. Durable Objects return these instead of throwing. */
export type Said<T> = { ok: T } | { no: string };
export const no = (why: string) => ({ no: why });
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
