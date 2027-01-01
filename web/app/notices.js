// Notices: one list, the bar at the top, and the phone's own notifications when Morgana isn't in front.
import { kv, newId } from './db.js';
import { rooms, onChange, me } from './rooms.js';
import { play, buzz } from './sounds.js';
let list = kv.get('told', []); const hear = new Set();
export const notices = () => list; export const onNotice = f => hear.add(f);
const save = () => { kv.set('told', list); try { navigator[list.length ? 'setAppBadge' : 'clearAppBadge']?.(list.length)?.catch?.(() => {}); } catch { /* not here */ } };
/** {title, text, icon or look or who, open: [app, arg]}. The same `id` again takes the place of the old one. */
export function notice(n, { quiet, sound = 'notice' } = {}) {
  n = { id: newId(), at: Date.now(), ...n }; list = [n, ...list.filter(x => x.id !== n.id)].slice(0, 40); save(); for (const f of hear) f(n, quiet); if (!quiet) { play(sound); buzz([10, 60, 10]); }
  if (document.hidden && !quiet) system(n);
}
export const dismiss = id => { list = list.filter(n => n.id !== id); save(); for (const f of hear) f(null); };
export const clear = () => { list = []; save(); for (const f of hear) f(null); };
export async function system(n) { if (globalThis.Notification?.permission !== 'granted') return; const o = { body: n.text, tag: n.id, icon: 'icon-192.png', badge: 'badge.png', data: { open: n.open } }; try { const r = await navigator.serviceWorker?.getRegistration(); r ? await r.showNotification(n.title, o) : new Notification(n.title, o); } catch { /* this phone won't */ } }

// ── what you have read ──
let read = kv.get('read', {}), looking = ''; const spot = (room, ch) => room.id + '/' + ch;
export function markRead(room, ch) { looking = spot(room, ch); read[looking] = Date.now(); kv.set('read', read); } export const stopLooking = () => { looking = ''; };
export const isLooking = (room, ch) => looking === spot(room, ch) && !document.hidden;
export function unreadIn(room, ch) { let l; try { l = room.as().find({ kind: 'message', limit: 60 }); } catch { return 0; } const since = kv.get('since', 0); return l.filter(m => m.by !== room.you && (!ch || m.f.channel === ch) && m.at > (read[spot(room, m.f.channel)] ?? since)).length; }
export const unread = () => [...rooms.values()].reduce((n, r) => n + unreadIn(r), 0);
if (!kv.get('since')) kv.set('since', Date.now());

const look = (room, who) => { try { return room.as().find({ kind: 'persona', limit: 60 }).find(p => p.f.program === who)?.f; } catch { return null; } };
onChange((room, news) => {
  if (!news) return; let n = 0, first; const app = {};
  for (const i of news) {
    if (i.kind === 'message' && i.by !== room.you) { if (isLooking(room, i.f.channel)) { markRead(room, i.f.channel); play('message'); } else { const p = look(room, i.by); notice({ id: 'chat-' + spot(room, i.f.channel), title: p?.name ?? i.by, text: String(i.f.text ?? '').slice(0, 120), ...(p ? { look: p.look } : { who: i.by }), open: ['chat', room.id + '/' + i.f.channel] }, { sound: 'message' }); } }
    else if (['news', 'mail', 'event'].includes(i.kind)) { n++; first ??= i; } else if (i.kind === 'task' && i.by !== room.you && i.by.split('@').at(-1) !== me()) app.task = i;
  }
  if (n && !document.querySelector('.fieldopen')) notice({ id: 'field', title: n === 1 ? String(first.f.title ?? 'Something came in') : `${n} things came in`, text: n === 1 ? String(first.f.from ?? '') : String(first.f.title ?? ''), icon: 'feed', open: ['field', room.id + '/'] });
});

// ── the phone's own notifications, also when Morgana is closed ──
export const canNotify = () => 'Notification' in globalThis; export const notifying = () => globalThis.Notification?.permission === 'granted';
export async function askToNotify(api, signedIn) {
  if (!canNotify()) throw new Error('This browser has no notifications. Add Morgana to your home screen and try there.'); if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are off for Morgana. Your browser’s settings can turn them on.');
  if (!signedIn) return 'open'; const reg = await navigator.serviceWorker?.ready, k = await api('GET', 'phones'); if (!reg?.pushManager || !k.ok) return 'open';
  const key = Uint8Array.from(atob(k.ok.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), r = await api('POST', 'phones', sub.toJSON()); if (r.no) throw new Error(r.no); return 'always';
}
