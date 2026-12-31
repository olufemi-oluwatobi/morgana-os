import type { Kernel, Done } from './morgana.js';
export function respond(k: Kernel, space: string, owner: string, id: string, o: { now: number; zone?: number }): Done[];
