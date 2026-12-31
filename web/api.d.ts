import type { About, Fields, Item } from './morgana.js';
export interface Way { find(q: { kind?: string; words?: string; limit?: number }): Item[]; get(id: string): Item | null; about(): About; put(kind: string, f: Fields): { id?: string }; change(id: string, set: Fields): unknown; bin(id: string): unknown; undo(): unknown }
export interface Notice { title: string; text: string; open?: string; thing?: string }
export interface Host { file(name: string): Promise<{ type: string; bytes: ArrayBuffer } | null>; keep(bytes: Uint8Array, type: string): Promise<string>; notify(n: Notice): Promise<unknown>; remind(name: string, at: number | null, n: Partial<Notice>): Promise<unknown> }
export interface Caller { k: Way; who: string; name?: string; now: number; own?: boolean; ask?: string[]; host: Host }
export interface Action { says: string; in: Record<string, [string, string, 1?]>; own?: 1; phone?: 1; danger?: 1; may(a: any, c: Caller): [string, string][] }
export const KINDS: Record<string, string>; export const ACTIONS: Record<string, Action>;
export function act(action: string, input: unknown, c: Caller): Promise<any>;
export function grants(may: Record<string, string>): { ask: string[]; program: { sort: 'app'; see: string[]; add: string[]; change: string[] } };
export function usable(p: { see: string[]; add: string[] }): string[];
export function schema(a: Action): object;
