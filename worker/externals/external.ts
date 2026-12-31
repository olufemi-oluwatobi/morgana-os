// What an external is. To add one: write one file like gmail.ts, and add one line to index.ts. Nothing else changes.
import type { Composio } from './composio';

/** One thing that came in. The same `source` again updates what is there instead of repeating it. */
export interface Arrival { kind: string; source: string; f: Record<string, unknown> }
/** Where to look, and where we got to last time. */
export interface Account { id: string; user: string; mark: string }
export interface Reading { things: Arrival[]; mark: string }

export interface External {
  id: string; name: string;
  /** Composio's name for the app. Without one the external needs no sign-in. */
  toolkit?: string;
  /** What Composio can watch for us, so we don't have to keep looking. */
  news?: { slug: string; config: Record<string, unknown>; read(data: any): Arrival[] };
  /** Minutes between looks: when we are told of news, and when we are not. */
  every: { told: number; untold: number };
  read(a: Account, c: Composio): Promise<Reading>;
  /** What to call this account, such as its address. */
  label?(a: Account, c: Composio): Promise<string>;
}
/** Try again later. `gone` means trying again won't help: the person has to connect once more. */
export class ExternalError extends Error { constructor(message: string, readonly gone = false) { super(message); } }
