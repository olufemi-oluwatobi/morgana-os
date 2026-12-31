// Apps open on Home, and can be pointed at any other space you are in.
import { esc, icon, choose } from '../ui.js';
import { rooms, home, isReady, nameIt } from '../rooms.js';
/** "item", "space/item" or "space/" */
export function roomOf(arg) { if (arg?.includes('/')) { const [r, id] = arg.split('/'); return { room: rooms.get(r) ?? home(), id: id || null }; } return { room: home(), id: arg && arg !== 'new' ? arg : null }; }
export const place = room => rooms.size > 1 ? `<button class="chip" style="justify-self:start;display:flex;gap:8px;align-items:center" data-do="place">${icon('chat')}${esc(nameIt(room))}</button>` : '';
place.pick = async now => { const k = await choose('Which space?', [...rooms.values()].filter(isReady).map(r => [r.id, r === now ? 'check' : 'chat', esc(nameIt(r))])); return k && rooms.get(k); };
