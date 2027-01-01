// What Morgana comes with, and what is active: only this loads at the start, and a spell's own code comes when it is opened.
// `may` is what a spell is allowed, and the kernel holds it to that. `book` is the spellbook it sits in.
import { ART } from './art.js';
import { here, home, files, spaces, nameIt } from './rooms.js';
import { unreadIn } from './notices.js';
import { due, clock } from './ui.js';
import { live } from './bar.js';
import { kv } from './db.js';
const me = () => here().as(), who = (r, by) => { try { const p = r.as().find({ kind: 'persona', limit: 60 }).find(p => p.f.program === by); return p ? p.f.name : by === r.you ? 'You' : by.split('@').at(-1); } catch { return by; } };
const all = (...kinds) => ({ see: kinds, add: kinds, change: kinds });
export const SPELLS = [
  { id: 'chat', name: 'Chat', icon: 'chat', place: 1, words: 'spaces message channel people persona group talk members' },
  { id: 'spells', name: 'Spells', icon: 'orders', place: 1, words: 'automation every when schedule cron run rule godtongue order orders apps spellbook', may: all('spell') },
  { id: 'field', name: 'Field', icon: 'feed', place: 1, words: 'world news mail feed stream externals connect gmail came in jobs', may: { see: ['news', 'mail', 'event'], change: ['news', 'mail', 'event'] } },
  { id: 'tasks', name: 'Tasks', icon: 'check', book: 'Every day', about: 'What to do, and when', words: 'to do remind reminder due bills list', may: all('task') },
  { id: 'notes', name: 'Notes', icon: 'pen', book: 'Every day', about: 'One line or a whole chapter', words: 'write text idea page draft', may: all('note') },
  { id: 'media', name: 'Files', icon: 'pic', book: 'Every day', about: 'Folders, documents, media', words: 'media voice sound record picture photo video clip kept file folder document pdf', may: all('media', 'folder') },
  { id: 'masters', name: 'Masters', icon: 'copy', book: 'Make', about: 'Make it once, fill it in again', words: 'template invoice quote blank fill document drop poster', may: { see: ['master'], add: ['master', 'note'], change: ['master'] } },
  { id: 'songs', name: 'Songs', icon: 'note', book: 'Make', about: 'A few sentences, and it plays', words: 'music maker madeus beat chords play', may: all('song') },
  { id: 'games', name: 'Games', icon: 'game', hidden: 1, words: '', may: { see: ['score'], add: ['score'] } },
  { id: 'clock', name: 'Clock', icon: 'timer', book: 'Every day', about: 'Timer and stopwatch', words: 'timer stopwatch alarm countdown time' },
  { id: 'inside', name: 'Sites', icon: 'win', book: 'Every day', about: 'Any site, sealed off', words: 'inside browser web site page iframe open link', may: all('page') },
  { id: 'store', name: 'More', icon: 'store', hidden: 1, words: 'store skins personas packs get add' },
  ...[['climb', 'The Climb', 'up', 'Fifteen questions, three ways out', 'quiz'], ['fives', 'Fives', 'hash', 'Find the word in six goes', 'word'], ['tower', 'Tower', 'stack', 'Drop each floor on the last', 'stack']].map(([id, name, icon, about, w]) => ({ id, name, icon, about, book: 'Play', game: 1, words: 'game play ' + w })),
];
export const artOf = a => ART[a.game ? 'games' : a.id]?.(a.id === 'tasks' ? new Date().getDate() : undefined) ?? ART.orders();
export const byId = id => SPELLS.find(a => a.id === id) ?? (/^(link|spell)-/.test(id ?? '') ? own(id) : null);
/** Something of your own: a site, or a spell you or an AI made. */
function own(id) {
  let i; const cut = id.indexOf('-'), kind = id.slice(0, cut); try { i = me().get(id.slice(cut + 1)) ?? (kind === 'link' ? home().as().get(id.slice(cut + 1)) : null); } catch { /* gone */ } if (!i || i.kind !== kind) return null; const n = [...i.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return kind === 'link' ? { id, name: i.f.title, icon: 'win', about: new URL(i.f.url).hostname, words: i.f.url ?? '', link: i, n } : { id, name: i.f.title, icon: i.f.html ? 'win' : 'orders', about: String(i.f.say ?? '').split('\n')[0], words: i.f.say ?? '', spell: i, n };
}

// ── what you were last in, and how far. It stays on this phone ──
const seenOf = room => kv.get('seen:' + room.id, []);
/** `id` is a spell's name, "spell-…", or an item. `more` can hold p, how far through (0 to 1), and t, the second it stopped at. */
export function touch(room, id, more = {}) { const l = seenOf(room), had = l.find(x => x.id === id); kv.set('seen:' + room.id, [{ ...had, ...more, id, at: Date.now() }, ...l.filter(x => x.id !== id)].slice(0, 60)); }
export const forget = (room, id) => kv.set('seen:' + room.id, seenOf(room).filter(x => x.id !== id));
export const seen = (room, id) => seenOf(room).find(x => x.id === id);
const spelly = id => /^(spell|link)-/.test(id) || SPELLS.some(a => a.id === id);
/** Spells you used last, then the ones you keep on the wall. */
export const active = () => [...new Set([...seenOf(here()).map(x => x.id).filter(spelly), ...pins()])].filter(i => { const a = byId(i); return a && !a.place && !a.hidden; }).slice(0, 9);
const LAST = { note: 'text', master: 'text', media: 0 }, newest = kinds => kinds.flatMap(kind => { try { return me().find({ kind, limit: 60 }); } catch { return []; } }).sort((a, b) => b.at - a.at);
/** Documents, or media, that you opened last, then the newest. */
export function lately(what) { const fits = i => what === 'docs' ? i.kind === 'note' || i.kind === 'master' || i.f.type === 'file' : i.kind === 'media' && i.f.type !== 'file', ids = seenOf(here()).map(x => x.id).filter(i => !spelly(i)), l = ids.map(i => { try { return me().get(i); } catch { return null; } }).filter(i => i && i.kind in LAST && fits(i)); return [...new Map([...l, ...newest(Object.keys(LAST)).filter(fits)].map(i => [i.id, i])).values()].slice(0, 9); }

/** The carousel: what is live, what wants you, and what to go on with. A card is { id, tag, title, sub, n (its colour), go }, with nums, p, or an item or spell to show. */
export function cards() {
  const now = Date.now(), end = new Date().setHours(23, 59, 59, 999), out = [], put = c => out.push(c), at = r => r === here() ? '' : ' in ' + nameIt(r), on = live(); if (on) put({ id: 'live', tag: 'Live', title: on.what, live: on.clock, n: 3, go: on.go });
  for (const r of spaces()) try { const n = unreadIn(r); if (n) { const m = r.as().find({ kind: 'message', limit: 60 }).find(m => m.by !== r.you); put({ id: 'chat-' + r.id, tag: (n === 1 ? 'New message' : `${n} new messages`) + at(r), title: who(r, m.by), sub: m.f.text || 'Sent something', icon: 'chat', n: 0, go: `chat:${r.id}/${m.f.channel}` }); } } catch { /* still coming */ }
  const l = me().find({ kind: 'task', limit: 300 }).filter(t => !t.f.done && t.f.due && t.f.due <= end).sort((a, b) => a.f.due - b.f.due), e = me().find({ kind: 'event', limit: 200 }).filter(e => e.f.start > now - 36e5 && e.f.start <= end).sort((a, b) => a.f.start - b.f.start), late = l.filter(t => t.f.due < now).length, first = l[0] ?? e[0];
  put({ id: 'today', tag: 'Today', title: first ? first.f.title : 'Nothing due', sub: first ? (l[0] ? l[0].f.due < now ? `Late, was due ${clock(l[0].f.due)}` : due(l[0].f.due) : clock(e[0].f.start)) : new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), nums: first ? [[l.length + e.length, 'today'], ...(late ? [[late, 'late']] : [])] : [], icon: 'check', n: 5, go: first && !l[0] ? `field:${here().id}/${e[0].id}` : 'tasks' });
  const go = seenOf(here()).filter(x => !spelly(x.id) && !(x.p >= .97)).map(x => { try { return [x, me().get(x.id)]; } catch { return [x]; } }).filter(([, i]) => i && i.kind in LAST && i.f.type !== 'picture'), some = go.length ? go.slice(0, 2) : newest(['note']).slice(0, 1).map(i => [{}, i]);
  for (const [x, i] of some) put({ id: 'on-' + i.id, tag: (go.length ? 'Continue ' : 'Start ') + (i.f.type === 'clip' ? 'watching' : i.f.type === 'sound' ? 'listening' : i.kind === 'media' || !go.length ? 'reading' : 'writing'), title: i.f.title || 'Untitled', p: x.p, item: i, n: 1, go: `${{ note: 'notes', master: 'masters', media: 'media' }[i.kind]}:${here().id}/${i.id}` });
  for (const id of active().filter(id => !byId(id).link).slice(0, 2)) { const a = byId(id); put({ id: 'spell-' + id, tag: 'Active spell', title: a.name, sub: a.about, spell: a, n: 2, go: id }); }
  const f = newest(['news', 'mail']).filter(i => !i.f.read); if (f.length) put({ id: 'field', tag: 'Just came in', title: f[0].f.title, sub: f[0].f.from ?? '', nums: [[f.length, 'new']], icon: 'feed', n: 4, go: `field:${here().id}/` });
  return out;
}
const LOAD = { chat: () => import('./spells/chat.js'), spells: () => import('./spells/list.js'), field: () => import('./spells/field.js'), tasks: () => import('./spells/tasks.js'), notes: () => import('./spells/notes.js'), media: () => import('./spells/media.js'), masters: () => import('./spells/masters.js'), songs: () => import('./spells/songs.js'), games: () => import('./spells/games.js'), clock: () => import('./spells/clock.js'), inside: () => import('./spells/inside.js'), store: () => import('./spells/store.js') };
export const code = async a => (await (a.link ? LOAD.inside : a.game ? LOAD.games : LOAD[a.id])()).default;
/** The spells you keep on the wall of this space. */
const wallOf = () => here() === home() ? 'pins' : 'pins:' + here().id;
export const pins = () => kv.get(wallOf(), ['tasks', 'notes', 'spell-seed-split', 'masters', 'songs']).map(i => ({ spaces: 'chat', orders: 'spells' })[i] ?? i).filter((i, n, l) => byId(i) && l.indexOf(i) === n);
export const setPins = l => kv.set(wallOf(), l), pin = id => { const l = pins(); if (!l.includes(id)) setPins([...l, id]); };
/** Once the wall has drawn and the phone is idle, each spell's code is fetched, so opening one is instant. */
export function preload() { const l = Object.values(LOAD), idle = globalThis.requestIdleCallback ?? (f => setTimeout(f, 60)), next = () => { const f = l.shift(); if (f) f().catch(() => {}).finally(() => idle(next)); }; setTimeout(() => idle(next), 300); }
/** Speaks to a space as a spell, adding the spell there the first time if you may. */
export function appIn(room, id) { const a = byId(id); if (!a?.may) return room.as(); const p = room.about(), had = p.programs[id]; if (!had || a.may.see.some(k => !had.see?.includes(k))) { if (p.you !== 'manage') return room.as(); room.as().install(id, { sort: 'app', ...a.may }); } return room.as(id); }

// ── ready made personas. Each is a face, a few habits, and exactly what she may see ──
export const CAST = [
  { name: 'Ife', look: '0ife', about: 'Keeps your day. Calm, brief, a little funny.', dna: ['brief', 'funny'], see: ['message', 'task', 'note', 'event', 'media', 'song'], add: ['message', 'task', 'note'] },
  { name: 'Scout', look: '1scout', about: 'Tells you what came in from outside.', dna: ['brief'], see: ['message', 'news', 'mail', 'event'], add: ['message'] },
  { name: 'Biscuit', look: '2biscuit', about: 'A cat. Guards the scores, judges quietly.', dna: ['funny'], see: ['message', 'score'], add: ['message'], lines: [{ when: 'good cat', say: 'Obviously.' }, { when: 'food', say: 'Yes. Now.' }] },
  { name: 'Foreman', look: '3foreman', about: 'Writes jobs down and reads them back.', dna: ['plain'], see: ['message', 'task'], add: ['message', 'task'] },
];
export function addPersona(room, c, channels) { const about = room.about(); let id = c.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'persona'; while (about.programs[id] || about.members[id]) id += '2'; room.as().install(id, { sort: 'persona', see: [...new Set(['message', ...c.see])], add: [...new Set(['message', ...c.add])] }); return room.as().put('persona', { name: c.name, look: c.look, about: c.about, dna: c.dna, lines: c.lines ?? [], program: id, ...channels }).id; }

/** A spell with a screen of its own, to show what one can be. */
export const SPLIT = `<!doctype html><meta name="viewport" content="width=device-width"><style>
body{margin:0;padding:24px;background:#d0b96f;color:#141004;font:600 17px/1.3 system-ui}h1{font-size:40px;line-height:1;letter-spacing:-.04em;margin:0 0 22px}
label{display:block;margin:0 0 16px}input{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:14px;border:0;border-radius:14px;background:#fff6d8;color:inherit;font:700 24px system-ui}
b{display:block;font-size:64px;letter-spacing:-.05em;line-height:1;margin:26px 0 4px;overflow-wrap:anywhere}</style>
<h1>Split the bill</h1><label>The bill<input id="n" type="number" inputmode="decimal" value="120"></label><label>People<input id="p" type="number" inputmode="numeric" value="4"></label><label>Tip, in percent<input id="t" type="number" inputmode="decimal" value="10"></label><b id="o">33.00</b>each
<script>const go=()=>{const v=k=>+document.getElementById(k).value||0;document.getElementById('o').textContent=(v('n')*(1+v('t')/100)/Math.max(1,v('p'))).toFixed(2)};addEventListener('input',go);go()</script>`;
const HELLO = 'Start here\n\nThe wall shows what is live, what to go on with, and your spells, docs and media.\n\nTap the name at the top to change space or make a new one.\n\nThe plus makes anything: a note, a task, a recording, a spell.\n\nHold a spell to keep it on the wall.\n\nSettings has the skin. Its sentences are yours to edit: try “Make the corners soft”.\n\nEverything you make stays on this phone until you sign in.';
/** The first note explains the wall. If it was never changed, it follows when the wall does. */
export function renote(room) { try { const a = room.as(), n = a.get('seed-note'); if (n && !n.f.at && n.f.text !== HELLO) a.change('seed-note', { text: HELLO }); } catch { /* it was taken away */ } }
/** A new Home gets these, and nothing pretends to be real news or real people. */
export function furnish(room) {
  const w = (f) => { try { return f(); } catch (e) { console.warn(e); } }, a = room.as(); for (const x of SPELLS) if (x.may) w(() => a.install(x.id, { sort: 'app', ...x.may }));
  w(() => a.put('channel', { title: 'General' }, 'seed-general')); w(() => a.put('channel', { title: 'Ife' }, 'seed-ife')); w(() => addPersona(room, CAST[0], { home: 'seed-ife' }));
  w(() => a.put('task', { title: 'Ask Ife to remind you of something' }, 'seed-task'));
  w(() => a.put('note', { title: 'Start here', text: HELLO }, 'seed-note'));
  w(() => a.put('song', { title: 'Rainy walk', say: 'Play Am F C G.\nKick on every beat.\nClap on 2 and 4.\nHats twice a beat.\nBass on 1 and 3.\n96 bpm.' }, 'seed-song'));
  w(() => a.put('spell', { title: 'Split the bill', html: SPLIT }, 'seed-split'));
  const M = [['Quote', 'Hello [client name],\n\nThank you for asking about [the work]. Here is my quote.\n\n[what is included]\n\nPrice: [price]\nReady by: [date]\n\nHalf is due before I start. This quote is good for 14 days.\n\n[my name]'], ['Invoice', 'INVOICE [number]\n\nTo: [client name]\nDate: [date]\n\nFor: [the work]\nAmount: [price]\n\nPay to: [bank details]\nPlease pay by [due date]. Thank you.\n\n[my name]'], ['Launch post', '[thing] is here.\n\n[what it does, in one line]\n\nI made it because [reason].\n\nIt is for [who]. [where to get it]'], ['Weekly update', 'This week I finished [done].\n\nNext week: [next].\n\nI need [need] from you by [date].']];
  M.forEach(([title, text], i) => w(() => a.put('master', { title, text }, 'seed-master' + i)));
  w(() => a.put('page', { title: 'Wikipedia', url: 'https://en.m.wikipedia.org/wiki/Special:Random' }, 'seed-page')); w(() => a.put('page', { title: 'Map', url: 'https://www.openstreetmap.org/export/embed.html?bbox=-25%2C-35%2C60%2C38&layer=mapnik' }, 'seed-page2'));
}
export { files };
