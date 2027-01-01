// Files: folders, and anything you put in them. Pictures, sounds, clips and documents, and notes, masters, songs and spells too.
import { esc, icon, say, choose, askFor, play, buzz, attempt } from '../ui.js';
import { thumb, tile, blank, tabs, folderThumb, fill, extOf } from '../thumbs.js';
import { sub, open } from '../page.js';
import { nameIt, here, files } from '../rooms.js';
import { appIn, touch, seen } from '../book.js';
import { record, clip, bring, bringIn, snap, save } from '../tools.js';
import { pick, roomOf } from './where.js';
const CHIPS = [['', 'All'], ['docs', 'Docs'], ['picture', 'Photos'], ['clip', 'Clips'], ['sound', 'Sounds']], KEEP = ['media', 'folder', 'note', 'master', 'song', 'spell', 'page'], many = n => !n ? 'Empty' : n === 1 ? '1 thing' : `${n} things`;
const byNew = (a, b) => b.at - a.at, find = (room, kinds, f) => kinds.flatMap(kind => { try { return room.as().find({ kind, limit: 500 }); } catch { return []; } }).filter(f).sort(byNew);
export const inside = (room, id) => find(room, KEEP, i => i.f.in === id), folders = (room, at = null) => find(room, ['folder'], f => (f.f.in ?? null) === at || at === null && f.f.in && !room.as().get(f.f.in));
export const folderTile = (room, f, act) => { const l = inside(room, f.id); return tile(act, folderThumb(l.filter(i => i.kind !== 'folder')), f.f.title, many(l.length)); };
/** Makes a folder, inside another one if you are in it. */
export async function newFolder(room = here(), at = null) { const r = await askFor('New folder', [['t', 'What goes in it?', '']], 'Make it'); if (!r?.t.trim()) return null; const { id } = appIn(room, 'media').put('folder', { title: r.t.trim().slice(0, 60), ...(at && { in: at }) }); play('good'); return id; }
/** Everything that can be put here. */
export async function add(room = here(), at = null) {
  const k = await choose(at ? 'Put something in it' : 'Add to Files', [['file', 'pic', 'Photos, documents, any file'], ['snap', 'shot', 'Take a photo'], ['voice', 'mic', 'Record a voice note'], ['note', 'pen', 'Write a note'], ['site', 'win', 'Keep a site'], at && ['have', 'copy', 'Something I already have'], ['folder', 'stack', at ? 'A folder inside it' : 'New folder']]); if (!k) return;
  const put = (kind, f) => room.as().put(kind, { ...f, ...(at && { in: at }) }).id;
  if (k === 'file') await bring(room, at); if (k === 'snap') await snap(room, at); if (k === 'voice') await record('voice', { room, done: id => { if (at) room.as().change(id, { in: at }); say('It is in Files'); } });
  if (k === 'note') open('notes', room.id + '/' + put('note', { title: '', text: '' })); if (k === 'folder') { const id = await newFolder(room, at); if (id && !at) show1(room, id); } if (k === 'have') have(room, at);
  if (k === 'site') { const r = await askFor('Keep a site', [['t', 'Name', ''], ['u', 'Address', 'https://', 'url']], 'Keep it'); if (r?.t.trim()) { let u; try { u = new URL(r.u.trim()); if (u.protocol !== 'https:') throw 0; } catch { return say('Use an address that starts with https', true); } put('page', { title: r.t.trim().slice(0, 60), url: u.href }); play('good'); } }
}
const go = (room, i) => i.kind === 'media' ? show(i, room, appIn(room, 'media')) : i.kind === 'folder' ? show1(room, i.id) : i.kind === 'spell' ? open('spell-' + i.id) : open({ note: 'notes', master: 'masters', song: 'songs', page: 'inside' }[i.kind], room.id + '/' + i.id);
/** Which folder should these go in? */
async function move(room, ids) {
  const all = find(room, ['folder'], f => !ids.includes(f.id)), at = new Set(ids.map(i => room.as().get(i)?.f.in ?? null)); let k = await choose('Put it where?', [...all.map(f => [f.id, 'stack', esc(f.f.title)]), ['+', 'plus', 'A new folder'], [...at].some(Boolean) && ['out', 'x', 'Out of its folder']]); if (k === '+') k = await newFolder(room); if (!k) return false;
  const { doIt } = await import('../api.js'); for (const id of ids) await doIt('media.move', { id, ...(k !== 'out' && { folder: k }) }, room); say(k === 'out' ? 'It is out' : `In ${room.as().get(k).f.title}`); play('done'); return true;
}
/** A grid of things, with a way to pick several. Used by Files and by every folder. */
function grid(v, room, list) {
  let on = null, hold = 0, held = false; const foot = () => { v.footer.innerHTML = on ? `<div class="btns" style="flex-wrap:nowrap"><button class="btn" data-do="move"${on.size ? '' : ' disabled'}>Move ${on.size || ''}</button><button class="chip" data-do="away"${on.size ? '' : ' disabled'}>Take away</button><button class="chip" data-do="done">Done</button></div>` : ''; };
  const flip = id => { on ??= new Set(); if (!on.delete(id)) on.add(id); foot(); v.draw(true); };
  v.into.addEventListener('pointerdown', e => { const b = e.target.closest('[data-t]'); clearTimeout(hold); held = false; if (b && !on) hold = setTimeout(() => { held = true; buzz(20); flip(b.dataset.t); }, 480); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) v.into.addEventListener(n, () => clearTimeout(hold)); v.into.addEventListener('scroll', () => clearTimeout(hold), { passive: true }); v.into.addEventListener('contextmenu', e => e.preventDefault());
  Object.assign(v.acts, { open: id => { if (held) { held = false; return; } if (on) return flip(id); go(room, room.as().get(id)); }, move: async () => { if (await move(room, [...on])) v.acts.done(); }, away: async () => { const n = on.size; room.as().bin(...on); say(n === 1 ? 'Gone' : `${n} things gone`); v.acts.done(); }, done: () => { on = null; foot(); v.draw(true); }, select: () => { on = new Set(); foot(); v.draw(true); } });
  // files can be dropped in from a computer
  v.el.addEventListener('dragover', e => e.preventDefault()); v.el.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer?.files.length) attempt(() => bringIn([...e.dataTransfer.files], room, v.folder ?? null)); });
  return () => list().slice(0, 240).map(m => tile(`data-do="open:${m.id}" data-t="${m.id}"`, thumb(m), m.f.title || (m.kind === 'note' ? String(m.f.text ?? '').slice(0, 30) : '') || 'Untitled', small(m), on ? ` aria-pressed="${on.has(m.id)}"` : '')).join('');
}
const small = m => m.kind === 'media' ? { picture: 'Photo', clip: 'Clip', sound: 'Sound' }[m.f.type] ?? extOf(m.f).toUpperCase() : { note: 'Note', master: 'Master', song: 'Song', spell: 'Spell', page: 'Site' }[m.kind] ?? '';
export default function (v, { arg }) {
  const { room, id } = roomOf(/^(docs|media)$/.test(arg ?? '') ? '' : arg); let sort = arg === 'docs' ? 'docs' : ''; const doc = i => i.kind !== 'media' || i.f.type === 'file', loose = () => sort === 'docs' ? find(room, ['media', 'note', 'master'], doc) : sort ? find(room, ['media'], m => m.f.type === sort) : find(room, ['media'], m => !m.f.in || !room.as().get(m.f.in)), things = grid(v, room, loose);
  v.right(`<button class="tap" data-do="select" aria-label="Pick several">${icon('check')}</button>`);
  v.html = () => `${tabs(CHIPS, sort, 'sort')}<div class="list3">${blank('data-do="add"', 'Add')}${sort ? '' : blank('data-do="new"', 'New folder') + folders(room).map(f => folderTile(room, f, `data-do="folder:${f.id}"`)).join('')}${things()}</div>`;
  v.after = el => fill(el, room);
  Object.assign(v.acts, { sort: k => { sort = k; v.draw(true); }, folder: i => show1(room, i), new: async () => { const i = await newFolder(room); if (i) show1(room, i); }, add: () => add(room), clip });
  if (arg === 'add') setTimeout(() => attempt(() => add(room)), 0); else if (arg === 'new') setTimeout(v.acts.new, 0); else if (id) { const m = room.as().get(id); if (m?.kind === 'folder') show1(room, id); else if (m) show(m, room, appIn(room, 'media')); }
}
/** One folder, open. */
function show1(room, id) {
  sub(room.as().get(id).f.title, v => { v.folder = id; const things = grid(v, room, () => inside(room, id).filter(i => i.kind !== 'folder'));
    v.right(`<button class="tap" data-do="select" aria-label="Pick several">${icon('check')}</button><button class="tap" data-do="more" aria-label="More">${icon('more')}</button>`);
    v.html = () => { const f = room.as().get(id); if (!f) { setTimeout(v.close, 0); return ''; } const l = folders(room, id), t = things(), n = inside(room, id).length; v.title(f.f.title, many(n)); return `<div class="list3">${blank('data-do="add"', 'Add')}${l.map(x => folderTile(room, x, `data-do="folder:${x.id}"`)).join('')}${t}</div>${n ? '' : '<p>Photos, documents, recordings, notes, sites. Anything can go in.</p>'}`; };
    v.after = el => fill(el, room);
    Object.assign(v.acts, { folder: i => show1(room, i), add: () => add(room, id), more: async () => { const f = room.as().get(id), k = await choose(esc(f.f.title), [['name', 'pen', 'Rename it'], ['move', 'stack', 'Put it in another folder'], ['bin', 'x', 'Take the folder away, keep what is in it'], ['all', 'bin', 'Take away the folder and everything in it']]);
      if (k === 'name') { const r = await askFor('Rename it', [['t', 'Name', f.f.title]]); if (r?.t.trim()) room.as().change(id, { title: r.t.trim().slice(0, 60) }); } if (k === 'move') await move(room, [id]);
      if (k === 'bin') { for (const i of inside(room, id)) room.as().change(i.id, { in: f.f.in ?? null }); room.as().bin(id); say('Gone. What was in it is still here'); } if (k === 'all') { const deep = i => [i, ...inside(room, i).flatMap(x => x.kind === 'folder' ? deep(x.id) : [x.id])], l = deep(id); if (await choose(`Take away ${many(l.length)}?`, [['yes', 'bin', 'Yes, all of it'], ['no', 'back', 'No']]) === 'yes') { room.as().bin(...l); say('Gone'); } } } });
  });
}
/** Pick from what this space already has. */
function have(room, at) { const on = new Set(); sub('Pick some', v => { const foot = () => { v.footer.innerHTML = `<button class="btn wide" data-do="put"${on.size ? '' : ' disabled'}>${on.size ? `Put ${many(on.size)} in` : 'Tap what goes in'}</button>`; }; v.html = () => { const l = find(room, KEEP.filter(k => k !== 'folder'), i => i.f.in !== at); return l.length ? `<div class="list3">${l.slice(0, 240).map(m => tile(`data-do="flip:${m.id}"`, thumb(m), m.f.title || 'Untitled', small(m), ` aria-pressed="${on.has(m.id)}"`)).join('')}</div>` : '<p>There is nothing else here yet.</p>'; }; v.after = el => fill(el, room); foot(); Object.assign(v.acts, { flip: id => { if (!on.delete(id)) on.add(id); foot(); v.draw(true); }, put: () => { for (const id of on) room.as().change(id, { in: at }); play('good'); v.close(); } }); }); }

/** One thing, big. Also used by the chat for what people send. */
export function show(m, room, me) {
  const f = m.f, ext = extOf(f), wordy = f.type === 'file' && /^(txt|md|csv|json|docx|html?|js|css|py|log)$/.test(ext); const mine = !!me; if (mine) touch(room, m.id); sub(f.title ?? 'File', v => { let url = '', text = null, set = false; const had = mine && seen(room, m.id);
    v.html = () => `<div class="play1">${!url ? '<div class="ld"><i></i><i></i><i></i></div>' : f.type === 'picture' ? `<img src="${url}" alt="${esc(f.title)}">` : f.type === 'clip' ? `<video src="${url}" controls playsinline></video>` : f.type === 'sound' ? `<svg viewBox="0 0 320 120" style="width:100%" aria-hidden="true">${[...(f.peaks || '23456543456765434567654345676543')].map((c, i, a) => `<rect x="${i * 320 / a.length}" y="${60 - 4 - c * 6}" width="${Math.max(2, 220 / a.length)}" height="${8 + c * 12}" rx="2" fill="currentColor"/>`).join('')}</svg><audio src="${url}" controls></audio>` : text !== null ? `<div class="paper" style="width:100%">${esc(text.slice(0, 60_000))}</div>` : `<div class="bigdoc">${thumb(m)}</div>`}</div><div class="btns">${ext === 'pdf' && url ? '<button class="btn" data-do="see">Open it</button>' : ''}<button class="btn" data-do="share">Share or save</button>${me ? '<button class="chip" data-do="move">Put in a folder</button>' : ''}${f.type === 'picture' ? '<button class="chip" data-do="poster">Make a master from it</button>' : ''}<button class="chip" data-do="send">Send to a space</button>${me ? '<button class="chip" data-do="name">Rename</button><button class="chip" data-do="bin">Take it away</button>' : ''}</div>`;
    // where you stopped is kept, so the wall can take you back to it
    v.after = el => { const a = el.querySelector('audio,video'); if (a && mine) { a.addEventListener('loadedmetadata', () => { if (!set && had?.t && had.p < .97) a.currentTime = had.t; set = true; }); let last = 0; const keep = () => { if (a.duration > 0 && isFinite(a.duration)) touch(room, m.id, { t: a.currentTime, p: a.currentTime / a.duration }); }; a.addEventListener('timeupdate', () => { if (Math.abs(a.currentTime - last) > 3) { last = a.currentTime; keep(); } }); a.addEventListener('pause', keep); v.closing = keep; } else if (text !== null && mine) { const b = v.mid; if (!set && had?.p) b.scrollTop = had.p * (b.scrollHeight - b.clientHeight); set = true; let w = 0; b.onscroll = () => { clearTimeout(w); w = setTimeout(() => { const h = b.scrollHeight - b.clientHeight; if (h > 40) touch(room, m.id, { p: Math.min(1, b.scrollTop / h) }); }, 250); }; } };
    files.url(f.file, room).then(async u => { url = u; if (!u) say('This file isn’t on this phone', true); if (u && wordy) try { const { wordsOf } = await import('./masters.js'), b = await files.get(f.file, room); text = await wordsOf(new File([b], 'x.' + ext, { type: ext === 'docx' ? '' : 'text/plain' })); } catch { /* shown as a file */ } if (!v.dead) v.draw(true); });
    Object.assign(v.acts, { see: () => window.open(url, '_blank', 'noopener'), move: () => move(room, [m.id]), share: async () => { const b = await files.get(f.file, room), e = f.type === 'file' ? ext : { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'video/webm': 'webm' }[f.mime] ?? 'bin'; if (b) save(b, `${String(f.title).replace(/[^\w ]/g, ' ').trim() || 'file'}.${e}`); },
      poster: () => { const { id } = appIn(room, 'masters').put('master', { title: f.title, file: f.file, marks: [{ say: '[headline]', x: 50, y: 78, s: 11, c: '#ffffff' }] }); say('It is in Masters'); play('done'); v.close(); setTimeout(() => open('masters', room.id + '/' + id), 0); },
      send: async () => { const r = await pick(null); if (!r) return; const b = await files.get(f.file, room); await files.put(b, r); const ch = r.as().find({ kind: 'channel', limit: 100 }).at(-1); r.as().put('message', { channel: ch?.id, text: '', file: f.file, type: f.type, title: f.title, mime: f.mime }); say(`Sent to ${nameIt(r)}`); play('send'); },
      name: async () => { const r = await askFor('Rename it', [['title', 'Name', f.title]]); if (r?.title.trim()) { me.change(m.id, { title: r.title.trim() }); v.title(r.title.trim()); } }, bin: () => { me.bin(m.id); say('Gone'); v.close(); } });
  });
}
