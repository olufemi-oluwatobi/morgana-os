// What a spell was asked to open: an item in the space you are in, or "space/item".
import { esc, choose } from '../ui.js';
import { rooms, home, here, spaces, nameIt } from '../rooms.js';
const has = (r, id) => { try { return !!r.as().get(id); } catch { return false; } };
export function roomOf(arg) { if (arg?.includes('/')) { const [r, id] = arg.split('/'); return { room: rooms.get(r) ?? here(), id: id || null }; } const id = arg && arg !== 'new' ? arg : null; return { room: id && !has(here(), id) && has(home(), id) ? home() : here(), id }; }
/** Asks for a space, to send something there. */
export const pick = async now => { const k = await choose('Which space?', spaces().map(r => [r.id, r === now ? 'check' : 'chat', esc(nameIt(r))])); return k && rooms.get(k); };
