// Media: sounds, pictures and clips you recorded or brought in.
import { esc, icon, say, choose, askFor, play } from '../ui.js';
import { thumb, fill } from '../thumbs.js';
import { sub, open } from '../page.js';
import { nameIt, home, files } from '../rooms.js';
import { appIn } from '../apps.js';
import { record, shot, clip, bring, save, mmss } from '../tools.js';
import { place, roomOf } from './where.js';
const SORTS = [['', 'All'], ['picture', 'Photos'], ['sound', 'Sounds'], ['clip', 'Clips'], ['page', 'Pages']];
export default function (v, { arg }) {
  let { room, id } = roomOf(arg), me = appIn(room, 'media'), sort = '';
  const all = () => { const l = [...(!sort || sort !== 'page' ? me.find({ kind: 'media', limit: 500 }).filter(m => !sort || m.f.type === sort) : []), ...(!sort || sort === 'page' ? ['page', 'master'].flatMap(kind => room.as().find({ kind, limit: 60 })).filter(p => sort || p.f.html !== undefined || p.f.file) : [])]; return l.sort((a, b) => b.at - a.at); };
  v.html = () => { const l = all(); return `${place(room)}<div class="btns" style="flex-wrap:nowrap"><button class="btn" data-do="voice">${icon('mic')}Voice</button><button class="btn" data-do="clip">${icon('film')}Clip</button><button class="btn" data-do="bring">${icon('plus')}Add</button></div><div class="segs">${SORTS.map(([k, n]) => `<button data-do="sort:${k}" aria-pressed="${k === sort}">${n}</button>`).join('')}</div>${l.length ? `<div class="thumbs">${l.slice(0, 240).map(m => `<button data-do="open:${m.id}" data-quiet>${thumb(m)}<span>${esc(m.f.title ?? 'Untitled')}</span></button>`).join('')}</div>` : `<p>${sort ? 'None of these yet.' : 'Nothing kept yet. A voice note is the quickest way to start.'}</p>`}`; };
  v.after = el => fill(el, room);
  Object.assign(v.acts, { place: async () => { const r = await place.pick(room); if (r) { room = r; me = appIn(room, 'media'); v.draw(true); } }, sort: k => { sort = k; v.draw(true); }, voice: () => record('voice', { room }), clip, bring: () => bring(room), open: i => { const m = room.as().get(i), at = room === home() ? i : room.id + '/' + i; m.kind === 'media' ? show(m, room, me) : open(m.kind === 'page' ? 'inside' : 'masters', at); } });
  if (id && me.get(id)) show(me.get(id), room, me);
}
/** One thing, big. Also used by the chat for what people send. */
export function show(m, room, me) {
  const f = m.f; sub(f.title ?? 'File', v => { let url = '';
    v.html = () => `<div class="play1">${!url ? '<div class="ld"><i></i><i></i><i></i></div>' : f.type === 'picture' ? `<img src="${url}" alt="${esc(f.title)}">` : f.type === 'clip' ? `<video src="${url}" controls playsinline></video>` : f.type === 'sound' ? `<svg viewBox="0 0 320 120" style="width:100%" aria-hidden="true">${[...(f.peaks || '23456543456765434567654345676543')].map((c, i, a) => `<rect x="${i * 320 / a.length}" y="${60 - 4 - c * 6}" width="${Math.max(2, 220 / a.length)}" height="${8 + c * 12}" rx="2" fill="currentColor"/>`).join('')}</svg><audio src="${url}" controls></audio>` : `<p>${esc(f.title)}</p>`}</div><div class="btns"><button class="btn" data-do="share">Share or save</button>${f.type === 'picture' ? '<button class="chip" data-do="poster">Make a master from it</button>' : ''}<button class="chip" data-do="send">Send to a space</button>${me ? '<button class="chip" data-do="name">Rename</button><button class="chip" data-do="bin">Take it away</button>' : ''}</div>`;
    files.url(f.file, room).then(u => { url = u; if (!u) say('This file isn’t on this phone', true); v.draw(true); });
    Object.assign(v.acts, { share: async () => { const b = await files.get(f.file, room), ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/pdf': 'pdf', 'text/plain': 'txt' }[f.mime] ?? 'bin'; if (b) save(b, `${String(f.title).replace(/[^\w ]/g, ' ').trim() || 'file'}.${ext}`); },
      poster: () => { appIn(home(), 'masters').put('master', { title: f.title, file: f.file, marks: [{ say: '[headline]', x: 50, y: 78, s: 11, c: '#ffffff' }] }); say('It is in Masters'); play('done'); v.close(); setTimeout(() => open('masters', home().as().find({ kind: 'master', limit: 1 })[0].id), 0); },
      send: async () => { const r = await place.pick(null); if (!r) return; const b = await files.get(f.file, room); await files.put(b, r); const ch = r.as().find({ kind: 'channel', limit: 100 }).at(-1); r.as().put('message', { channel: ch?.id, text: '', file: f.file, type: f.type, title: f.title, mime: f.mime }); say(`Sent to ${nameIt(r)}`); play('send'); },
      name: async () => { const r = await askFor('Rename it', [['title', 'Name', f.title]]); if (r?.title.trim()) { me.change(m.id, { title: r.title.trim() }); v.title(r.title.trim()); } }, bin: () => { me.bin(m.id); say('Gone'); v.close(); } });
  });
}
