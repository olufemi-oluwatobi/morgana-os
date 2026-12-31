// Every app Morgana comes with. Only this list and the cards load at the start: an app's own code comes when it is opened.
// `may` is what the app is allowed, and the kernel holds it to that.
import { ART } from './art.js';
import { rooms, home, files } from './rooms.js';
import { unread } from './notices.js';
import { due } from './ui.js';
import { kv } from './db.js';
const many = (n, one, more = one + 's') => n === 1 ? `1 ${one}` : `${n} ${more}`, me = () => home().as();
const all = (kind, limit = 500) => { try { return me().find({ kind, limit }); } catch { return []; } };
export const APPS = [
  { id: 'spaces', name: 'Spaces', icon: 'chat', words: 'chat message channel people persona group talk', h: .66, tw: '46%',
    card() { const n = unread(), list = [...rooms.values()]; let last; for (const r of list) try { const m = r.as().find({ kind: 'message', limit: 1 })[0]; if (m && !(last?.at > m.at)) last = m; } catch { /* still coming */ }
      let faces = []; try { faces = me().find({ kind: 'persona', limit: 3 }).map(p => p.f.look); } catch { /* not yet */ }
      return { title: n ? many(n, 'new message') : 'Talk it over', sub: list.length > 1 ? `${list.length} spaces` : 'People and personas, in one place.', art: ART.spaces(faces.length > 1 ? faces.reverse() : undefined) }; } },
  { id: 'orders', name: 'Orders', icon: 'orders', words: 'automation every when schedule cron run rule godtongue', h: .64, tw: '54%', may: { see: ['order'], add: ['order'], change: ['order'] },
    card() { const l = all('order'); return { title: 'Say it once', sub: l.length ? many(l.length, 'order') + ' written' : 'Then it gets done every time.', art: ART.orders() }; } },
  { id: 'field', name: 'World Field', icon: 'feed', words: 'news mail feed externals connect gmail came in', h: .68, tw: '62%', may: { see: ['news', 'mail', 'event'], change: ['news', 'mail', 'event'] },
    card() { const l = ['news', 'mail', 'event'].flatMap(k => all(k)), n = l.filter(i => !i.f.read).length; return { title: n ? `${many(n, 'thing')} came in` : l.length ? 'All caught up' : 'Bring the world in', sub: l.length ? 'Mail, news and dates, as one kind of thing.' : 'Connect your mail or any feed.', art: ART.field() }; } },
  { id: 'tasks', name: 'Tasks', icon: 'check', words: 'to do remind reminder due bills list', h: .64, tw: '66%', may: { see: ['task'], add: ['task'], change: ['task'] },
    card() { const l = all('task').filter(t => !t.f.done).sort((a, b) => (a.f.due ?? 9e15) - (b.f.due ?? 9e15)), t = l[0]; return { title: t ? String(t.f.title).slice(0, 42) : 'Nothing waiting', sub: t?.f.due ? due(t.f.due) + (l.length > 1 ? `, and ${l.length - 1} more` : '') : l.length > 1 ? `and ${l.length - 1} more` : t ? '' : 'Add one, or just rest.', art: ART.tasks(new Date(t?.f.due ?? Date.now()).getDate()) }; } },
  { id: 'notes', name: 'Notes', icon: 'pen', words: 'write text idea page draft', h: .62, tw: '58%', may: { see: ['note'], add: ['note'], change: ['note'] },
    card() { const l = all('note'); return { title: l[0]?.f.title ? String(l[0].f.title).slice(0, 34) : 'Write it down', sub: l.length ? many(l.length, 'note') : 'One line or a whole chapter.', art: ART.notes() }; } },
  { id: 'media', name: 'Media', icon: 'mic', words: 'voice sound record picture photo video clip kept file', h: .64, tw: '50%', may: { see: ['media'], add: ['media'], change: ['media'] },
    card() { const l = all('media'); return { title: 'Sounds, shots, clips', sub: l.length ? many(l.length, 'thing') + ' kept' : 'Record something.', art: ART.media() }; } },
  { id: 'masters', name: 'Masters', icon: 'copy', words: 'template invoice quote blank fill document drop poster', h: .64, tw: '54%', may: { see: ['master'], add: ['master', 'note'], change: ['master'] },
    card() { const l = all('master'); return { title: 'Make it once, use it forever', sub: many(l.length, 'master'), art: ART.masters() }; } },
  { id: 'songs', name: 'Songs', icon: 'note', words: 'music maker madeus beat chords play', h: .6, tw: '56%', may: { see: ['song'], add: ['song'], change: ['song'] },
    card() { const l = all('song'); return { title: l[0]?.f.title ? String(l[0].f.title).slice(0, 26) : 'Write a song', sub: 'A few sentences, and it plays.', art: ART.songs() }; } },
  { id: 'games', name: 'Games', icon: 'game', words: 'play quiz climb fives word tower stack', h: .62, tw: '56%', may: { see: ['score'], add: ['score'] },
    card() { const l = all('score'), top = l.reduce((b, s) => (s.f.n > (b?.f.n ?? -1) && s.f.game === 'Tower' ? s : b), null); return { title: 'Take ten minutes', sub: top ? `Your tallest tower: ${top.f.n}` : 'The Climb, Fives and Tower.', art: ART.games() }; } },
  { id: 'clock', name: 'Clock', icon: 'timer', words: 'timer stopwatch alarm countdown time', h: .6, tw: '50%',
    card() { return { title: new Date().toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }), sub: 'Timer and stopwatch', art: ART.clock() }; } },
  { id: 'inside', name: 'Inside', icon: 'win', words: 'browser web site page iframe open link html', h: .62, tw: '56%', may: { see: ['page'], add: ['page'], change: ['page'] },
    card() { return { title: 'Look inside anything', sub: 'Sites and your own pages, right here.', art: ART.inside() }; } },
  { id: 'store', name: 'Store', icon: 'store', words: 'skins apps games personas get add install remove', h: .62, tw: '56%',
    card() { return { title: 'Skins, apps, people', sub: 'Everything in it is free.', art: ART.store() }; } },
];
export const byId = id => APPS.find(a => a.id === id) ?? (String(id).startsWith('link-') ? linkApp(id) : null);
/** Something you put on the wall yourself: any web address, opened Inside. */
function linkApp(id) { let i; try { i = me().get(id.slice(5)); } catch { /* gone */ } if (!i) return null; const n = [...i.id].reduce((a, c) => a + c.charCodeAt(0), 0); return { id, name: i.f.title, icon: 'win', words: i.f.url ?? '', h: .58, tw: '60%', link: i, n, card: () => ({ title: i.f.title, sub: i.f.url ? new URL(i.f.url).hostname : 'Your own page', art: ART.inside() }) }; }
const LOAD = { spaces: () => import('./apps/spaces.js'), field: () => import('./apps/field.js'), tasks: () => import('./apps/tasks.js'), notes: () => import('./apps/notes.js'), media: () => import('./apps/media.js'), masters: () => import('./apps/masters.js'), songs: () => import('./apps/songs.js'), games: () => import('./apps/games.js'), clock: () => import('./apps/clock.js'), orders: () => import('./apps/orders.js'), inside: () => import('./apps/inside.js'), store: () => import('./apps/store.js') };
export const code = async a => (await (a.link ? LOAD.inside : LOAD[a.id])()).default;
/** What is on the wall, in your order. */
export const pins = () => { let l = kv.get('pins', ['tasks', 'notes', 'field', 'songs', 'masters', 'inside']); try { const own = home().as().find({ kind: 'link', limit: 40 }).map(i => 'link-' + i.id); l = l.filter(i => !i.startsWith('link-') || own.includes(i)); } catch { l = l.filter(i => !i.startsWith('link-')); } return l; };
export const setPins = l => kv.set('pins', l), pin = id => { const l = pins(); if (!l.includes(id)) setPins([...l, id]); };
/** Once home has drawn and the phone is idle, each app's code is fetched, so opening one is instant. */
export function preload() { const l = Object.values(LOAD), idle = globalThis.requestIdleCallback ?? (f => setTimeout(f, 60)), next = () => { const f = l.shift(); if (f) f().catch(() => {}).finally(() => idle(next)); }; setTimeout(() => idle(next), 300); }
/** Speaks to a space as an app, adding the app there the first time if you may. */
export function appIn(room, id) { const a = byId(id); if (!a?.may) return room.as(); const p = room.about(); if (!p.programs[id]) { if (p.you !== 'manage') return room.as(); room.as().install(id, { sort: 'app', ...a.may }); } return room.as(id); }

// ── ready made personas. Each is a face, a few habits, and exactly what she may see ──
export const CAST = [
  { name: 'Ife', look: '0ife', about: 'Keeps your day. Calm, brief, a little funny.', dna: ['brief', 'funny'], see: ['message', 'task', 'note', 'event', 'media', 'song'], add: ['message', 'task', 'note'] },
  { name: 'Scout', look: '1scout', about: 'Tells you what came in from outside.', dna: ['brief'], see: ['message', 'news', 'mail', 'event'], add: ['message'] },
  { name: 'Biscuit', look: '2biscuit', about: 'A cat. Guards the scores, judges quietly.', dna: ['funny'], see: ['message', 'score'], add: ['message'], lines: [{ when: 'good cat', say: 'Obviously.' }, { when: 'food', say: 'Yes. Now.' }] },
  { name: 'Foreman', look: '3foreman', about: 'Writes jobs down and reads them back.', dna: ['plain'], see: ['message', 'task'], add: ['message', 'task'] },
];
export function addPersona(room, c, channels) { const about = room.about(); let id = c.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'persona'; while (about.programs[id] || about.members[id]) id += '2'; room.as().install(id, { sort: 'persona', see: [...new Set(['message', ...c.see])], add: [...new Set(['message', ...c.add])] }); return room.as().put('persona', { name: c.name, look: c.look, about: c.about, dna: c.dna, lines: c.lines ?? [], program: id, ...channels }).id; }

/** A new Home gets these, and nothing pretends to be real news or real people. */
export function furnish(room) {
  const w = (f) => { try { return f(); } catch (e) { console.warn(e); } }, a = room.as(); for (const x of APPS) if (x.may) w(() => a.install(x.id, { sort: 'app', ...x.may }));
  w(() => a.put('channel', { title: 'General' }, 'seed-general')); w(() => a.put('channel', { title: 'Ife' }, 'seed-ife')); w(() => addPersona(room, CAST[0], { home: 'seed-ife' }));
  w(() => room.as('ife').put && a.put('task', { title: 'Ask Ife to remind you of something' }, 'seed-task'));
  w(() => a.put('note', { title: 'Start here', text: 'Start here\n\nThe plus makes anything: a note, a task, a recording.\n\nHold a card on the wall to move it, or an app to put it there.\n\nSettings has the skin. Its sentences are yours to edit: try “Make the cards paper folders”.\n\nEverything you make stays on this phone until you sign in.' }, 'seed-note'));
  w(() => a.put('song', { title: 'Rainy walk', say: 'Play Am F C G.\nKick on every beat.\nClap on 2 and 4.\nHats twice a beat.\nBass on 1 and 3.\n96 bpm.' }, 'seed-song'));
  const M = [['Quote', 'Hello [client name],\n\nThank you for asking about [the work]. Here is my quote.\n\n[what is included]\n\nPrice: [price]\nReady by: [date]\n\nHalf is due before I start. This quote is good for 14 days.\n\n[my name]'], ['Invoice', 'INVOICE [number]\n\nTo: [client name]\nDate: [date]\n\nFor: [the work]\nAmount: [price]\n\nPay to: [bank details]\nPlease pay by [due date]. Thank you.\n\n[my name]'], ['Launch post', '[thing] is here.\n\n[what it does, in one line]\n\nI made it because [reason].\n\nIt is for [who]. [where to get it]'], ['Weekly update', 'This week I finished [done].\n\nNext week: [next].\n\nI need [need] from you by [date].']];
  M.forEach(([title, text], i) => w(() => a.put('master', { title, text }, 'seed-master' + i)));
  w(() => a.put('page', { title: 'Wikipedia', url: 'https://en.m.wikipedia.org/wiki/Special:Random' }, 'seed-page')); w(() => a.put('page', { title: 'Map', url: 'https://www.openstreetmap.org/export/embed.html?bbox=-25%2C-35%2C60%2C38&layer=mapnik' }, 'seed-page2'));
}
export { files };
