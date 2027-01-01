// Inside: other sites, in a sealed window. Nothing in there can reach your things.
import { esc, icon, say, choose, askFor, play } from '../ui.js';
import { sub } from '../page.js';
import { here } from '../rooms.js';
import { appIn, pin } from '../book.js';
import { roomOf } from './where.js';
import { thumb, tile } from '../thumbs.js';
const tidy = a => { a = a.trim(); if (!a) return null; if (!/^https?:\/\//i.test(a)) a = /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(a) ? 'https://' + a : 'https://en.m.wikipedia.org/w/index.php?search=' + encodeURIComponent(a); try { const u = new URL(a); return u.protocol === 'http:' ? u.href.replace('http:', 'https:') : u.href; } catch { return null; } };
// A window gets its page before it is put in, so it never adds a step to the back button
const frame = (title, may) => { const f = document.createElement('iframe'); f.title = title; f.setAttribute('sandbox', may); f.referrerPolicy = 'no-referrer'; return f; };
/** A sealed window. `allow-same-origin` is given to other sites only, never to a page kept here. */
export function look(title, { url }, me, id) {
  sub(title, v => { v.right(`<button class="tap" data-do="out" aria-label="Open in your browser">${icon('go')}</button><button class="tap" data-do="more" aria-label="More">${icon('more')}</button>`);
    v.html = () => `<div class="frame"><div class="load"><div class="ld"><i></i><i></i><i></i></div></div></div>`; let t; v.after = el => { const f = frame(title, `allow-scripts allow-forms allow-popups${new URL(url).origin !== location.origin ? ' allow-same-origin' : ''}`), l = el.querySelector('.load'); f.onload = () => { l.style.opacity = 0; setTimeout(() => l.remove(), 300); }; t = setTimeout(() => { l.style.opacity = 0; }, 8000); f.src = url; el.querySelector('.frame').prepend(f); }; v.gone = () => clearTimeout(t); v.footer.innerHTML = '<p class="fine">Still blank? Some sites won’t open inside anything. Use the arrow above.</p>';
    Object.assign(v.acts, { out: () => window.open(url, '_blank', 'noopener'), more: async () => { const k = await choose(esc(title), [['wall', 'pin', 'Put it on the wall'], !id && ['keep', 'plus', 'Keep the address'], id && ['bin', 'bin', 'Take it away']]); if (k === 'wall') { const r = await askFor('Name the card', [['t', 'Name', title.slice(0, 24)]]); if (r?.t.trim()) { pin('link-' + here().as().put('link', { title: r.t.trim(), url }).id); say('It is on your wall'); play('good'); } } if (k === 'keep') { me.put('page', { title, url }); say('Kept'); } if (k === 'bin') { me.bin(id); v.close(); } } });
  }, { cls: 'web' });
}
export default function (v, { arg, app }) {
  const me = appIn(here(), 'inside'), go = i => { const p = me.get(i); look(p.f.title, p.f, me, i); };
  v.html = () => { const l = me.find({ kind: 'page', limit: 100 }).filter(p => p.f.url).reverse(); return `<form class="addr" data-do="go"><input name="a" id="addr" placeholder="An address, or words to look up" autocomplete="off" autocapitalize="off" aria-label="Address"><button class="btn" style="padding:0" aria-label="Go">${icon('go')}</button></form><div class="list3">${l.map(p => tile(`data-do="open:${p.id}"`, thumb(p), p.f.title, new URL(p.f.url).hostname.replace(/^www\./, ''))).join('')}</div><p>Other sites open sealed off from your things. A few don’t allow it, and those open in your browser.</p>`; };
  Object.assign(v.acts, { go: (_, f) => { const u = tidy(f.a.value); if (!u) return say('That isn’t an address', true); look(new URL(u).hostname.replace(/^(www|en\.m)\./, ''), { url: u }, me); }, open: go });
  if (app.link) look(app.link.f.title, app.link.f, me); else if (/^https:\/\//.test(arg ?? '')) look(new URL(arg).hostname, { url: arg }, me); else { const { id } = roomOf(arg); if (id && me.get(id)) go(id); }
}
