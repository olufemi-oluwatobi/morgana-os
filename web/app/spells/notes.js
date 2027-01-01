// Notes: the first line is the title. It saves as you write.
import { esc, icon, say, copy, ago, choose, play } from '../ui.js';
import { sub } from '../page.js';
import { nameIt, here, rooms } from '../rooms.js';
import { appIn, touch } from '../book.js';
import { thumb, tile, blank } from '../thumbs.js';
import { pick, roomOf } from './where.js';
export default function (v, { arg }) {
  let { room, id } = roomOf(arg), me = appIn(room, 'notes');
  v.html = () => `<div class="list3">${blank('data-do="new"', 'New note')}${me.find({ kind: 'note', limit: 500 }).sort((a, b) => (b.f.at ?? b.at) - (a.f.at ?? a.at)).map(n => tile(`data-do="open:${n.id}"`, thumb(n), n.f.title || 'Untitled', ago(n.f.at ?? n.at))).join('')}</div>`;
  const edit = id => sub('Note', s => { touch(room, id); let t = 0; const n = me.get(id); s.right(`<button class="tap" data-do="undo" aria-label="Undo">${icon('undo')}</button><button class="tap" data-do="more" aria-label="More">${icon('more')}</button>`); s.html = () => `<textarea id="note" class="bare" data-in="type" placeholder="Write. The first line is the title." aria-label="Note">${esc(me.get(id)?.f.text ?? n?.f.title ?? '')}</textarea>`; const box = () => s.el.querySelector('#note'), save = () => { clearTimeout(t); const x = box(); if (!x || !me.get(id)) return; const text = x.value; if (text !== (me.get(id).f.text ?? '')) me.change(id, { text, title: text.trim().split('\n')[0].slice(0, 80), at: Date.now() }); };
    s.closing = () => { save(); const m = me.get(id); if (m && !String(m.f.text ?? '').trim()) me.bin(id); }; Object.assign(s.acts, { type: () => { clearTimeout(t); t = setTimeout(save, 600); }, undo: () => { save(); me.undo(); s.draw(true); }, more: async () => { save(); const text = me.get(id).f.text ?? '', k = await choose('This note', [['copy', 'copy', 'Copy the words'], ['master', 'copy', 'Make a master from it'], ['send', 'chat', 'Send it to a space'], ['bin', 'bin', 'Take it away']]); if (k === 'copy') copy(text); if (k === 'master') { appIn(here(), 'masters').put('master', { title: me.get(id).f.title || 'Untitled', text }); say('It is in Masters'); play('done'); } if (k === 'send') { const r = await pick(null); if (r) { const ch = r.as().find({ kind: 'channel', limit: 100 }).at(-1); r.as().put('message', { channel: ch?.id, text }); say(`Sent to ${nameIt(r)}`); play('send'); } } if (k === 'bin') { me.bin(id); say('Gone'); s.close(); } } }); }, { cls: 'writing' });
  Object.assign(v.acts, { open: edit, new: () => { const { id } = me.put('note', { title: '', text: '' }); edit(id); setTimeout(() => document.getElementById('note')?.focus(), 0); } });
  if (arg === 'new') setTimeout(() => v.acts.new(), 0); else if (id && me.get(id)) edit(id);
}
