export type Role = 'look' | 'add' | 'change' | 'manage';
export type Fields = Record<string, unknown>;
export interface Program { sort: 'app' | 'persona' | 'order' | 'external'; owner?: string; see?: string[]; add?: string[]; change?: string[] }
export interface Item { id: string; space: string; kind: string; by: string; at: number; outside?: true; f: Fields }
export interface Step { n: number; at: number; by: string; turn: 'do' | 'undo' | 'redo'; of?: number; ops: unknown[] }
export interface Ask { do: string; as?: string; space?: string; at?: number; [k: string]: unknown }
export interface Done { step?: Step; tell?: Record<string, string[]>; same?: true; id?: string; ids?: string[]; fresh?: number; left?: number }
export interface About { name: string; steps: number; you: Role; members: Record<string, Role>; programs: Record<string, Program> }
export class No extends Error {}
export interface Here {
  put(kind: string, f: Fields, source?: string, id?: string): Done; pour(kind: string, items: { f: Fields; source?: string; id?: string }[]): Done;
  change(...edits: [string, Fields][]): Done; bin(...ids: string[]): Done;
  find(q?: string | { words?: string; kind?: string; limit?: number }): Item[]; get(id: string): Item | null;
  watch(kinds: string | string[], hear: (ids: string[]) => void): void; undo(): Done; redo(): Done;
  invite(who: string, role: Role): Done; remove(who: string): Done; install(id: string, p: Program): Done; uninstall(id: string): Done; print(): string; about(): About;
}
export class Kernel {
  constructor(module: WebAssembly.Module, o?: { device?: string; keep?: (space: string, step: Step) => void; now?: () => number });
  static start(wasm: WebAssembly.Module | BufferSource, o?: { device?: string; keep?: (space: string, step: Step) => void; now?: () => number }): Promise<Kernel>;
  readonly memory: number;
  restart(): void; ask(ask: Ask): any; open(who: string, space: string, name: string): Done;
  load(space: string, log?: unknown[], pages?: string[]): true; follow(space: string, log: Step[]): void; save(space: string): Generator<string>; close(space: string): boolean; as(who: string, space: string): Here;
}
