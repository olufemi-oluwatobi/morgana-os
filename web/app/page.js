// Where screens go. There is one outlet: a screen opens in it, in place, and what was there goes to sleep underneath.
// Four places are always there: the wall, chat, spells and the field. Everything else opens over the place you are in.
import { $, View, layer, icon, play, sheet, esc } from './ui.js';
import { room as roomLook, colours } from './skin.js';
import { byId, SPELLS, code, touch } from './book.js';
import { rooms, here, goTo, nameIt } from './rooms.js';
import { KINDS } from '../api.js';
const os = $('os'), outlet = $('outlet'), wall = $('home'), nav = $('nav'), bar = $('bar'), stack = [];
const at = a => a.n ?? SPELLS.indexOf(a); export const look = a => colours(a.id, at(a)), PLACES = ['home', 'chat', 'spells', 'field'];
let place = 'home', drawHome = () => {}, extra = {}; export const usePage = (d, e = {}) => { drawHome = d; extra = e; };
export const showing = () => stack.at(-1)?.id ?? null, atHome = () => !stack.length;

/** Wakes the screen on top and puts the rest to sleep. A sleeping screen isn't drawn, and catches up when it wakes. */
function settle() {
  const top = stack.at(-1), full = !!top?.full; stack.forEach(v => { v.el.classList.toggle('asleep', v !== top); v.el.inert = v.asleep = v !== top; }); wall.classList.toggle('asleep', !!top); wall.inert = !!top; os.classList.toggle('full', full); bar.classList.toggle('up', !!top);
  nav.querySelectorAll('[data-d]').forEach(b => b.toggleAttribute('aria-current', false)); nav.querySelector(`[data-d=${place}]`)?.setAttribute('aria-current', 'page'); if (!top) drawHome(); else if (top.missed) { top.missed = false; top.draw(); }
}
function drop(v) { const i = stack.indexOf(v); if (i < 0) return; for (const x of stack.splice(i).reverse()) { x.closing?.(); x.forget?.(); x.end(); x.el.remove(); } if (!stack.length) place = 'home'; }
const FULL = /\b(chat|game|web|writing)\b/;
function push(title, build, { cls = '', right = '', style = '', id = null, tab = false, room } = {}) {
  const s = document.createElement('section'); s.className = 'route new ' + cls; s.tabIndex = -1; s.style.cssText = style;
  s.innerHTML = `<header>${tab ? '' : `<button class="tap" data-do="back" data-quiet aria-label="Back">${icon('back')}</button>`}<button class="t" data-do="title" data-quiet><h2 class="big"></h2></button><div></div></header><div class="mid body"></div><footer></footer>`;
  const head = s.querySelector('header'), v = new View(s, { room, into: s.querySelector('.mid') }), h2 = head.querySelector('h2'); v.mid = v.into; v.footer = s.querySelector('footer'); v.id = id; v.full = FULL.test(cls) && !tab; if (v.full) s.classList.add('full');
  v.title = (t, small = '') => { h2.textContent = t; h2.nextElementSibling?.remove(); if (small) h2.insertAdjacentHTML('afterend', `<small>${small}</small>`); }; v.right = h => { head.lastElementChild.innerHTML = h; }; v.title(title); v.right(right);
  v.close = () => { if (!stack.includes(v)) return; document.activeElement?.blur?.(); drop(v); settle(); }; v.acts.back = () => { play('close'); v.close(); }; v.forget = layer(() => v.close()); stack.push(v); outlet.append(s); build(v); v.draw(true); settle(); s.focus({ preventScroll: true }); return v;
}
/** A screen inside the one you are on, in the same colours. */
export const sub = (title, build, o = {}) => push(title, build, { style: stack.at(-1)?.el.style.cssText ?? '', ...o, cls: (stack.at(-1)?.el.classList.contains('plain') ? 'plain ' : '') + (o.cls ?? '') });
/** A screen that belongs to Morgana, not to a spell. */
export const plain = (title, build, o = {}) => push(title, build, { ...o, cls: 'plain ' + (o.cls ?? '') });

export function go(to, arg) { if (to === place && !arg && stack.length <= (to === 'home' ? 0 : 1)) { (stack[0]?.mid ?? wall).scrollTo({ top: 0, behavior: 'smooth' }); return; } if (stack.length) drop(stack[0]); place = to; if (to === 'home') return settle(); spell(byId(to), arg, true); }
/** Opens a spell, or one of the four places. `arg` says what to go to inside it: an item, or "space/item", which goes to that space first. */
export function open(id, arg) {
  play('tap'); id = { spaces: 'chat', orders: 'spells', wall: 'home', apps: 'spells' }[id] ?? id; const to = /^([a-z0-9]+)(?:\/|$)/.exec(arg ?? '')?.[1], r = to && (id === 'chat' || arg.includes('/')) && rooms.get(to); if (r && r !== here()) { if (stack.length) drop(stack[0]); goTo(r); }
  if (extra[id]) return extra[id](arg); if (PLACES.includes(id)) { if (place === id && arg && stack.length) drop(stack[0]); return go(id, arg); } const a = byId(id); if (!a) return; if (a.spell) return import('./spells/list.js').then(m => m.show(a.spell.id)); if (!a.hidden) touch(here(), id); const same = stack.find(v => v.id === id); if (same) drop(same); spell(a, arg ?? (a.game ? a.id : undefined), false);
}
/** After changing space: whatever was open belonged to the last one. */
export function enter(r) { goTo(r); const p = place; if (stack.length) drop(stack[0]); if (p === 'home') settle(); else { place = 'home'; go(p); } }
function spell(a, arg, tab) {
  const chat = a.id === 'chat'; return push(a.name, v => { v.spell = a; let ready = false; v.html = () => ready ? '' : '<span></span>'; const late = setTimeout(() => { if (!ready && !v.dead) v.into.innerHTML = '<div class="ld" aria-label="Opening"><i></i><i></i><i></i></div>'; }, 250);
    if (tab) { if (!chat) v.title(a.name, esc(nameIt(here()))); v.acts.title = () => extra.space(); } else if (a.may) { v.right(`<button class="tap" data-do="what" aria-label="What it may do">${icon('more')}</button>`); v.acts.what = () => what(a); }
    code(a).then(make => { clearTimeout(late); if (v.dead) return; ready = true; return make(v, { arg, app: a }); }).then(() => { if (!v.dead) v.draw(true); }).catch(e => { clearTimeout(late); console.error(e); if (!v.dead) v.into.innerHTML = '<p>This spell couldn’t open. Check your connection and try again.</p>'; });
  }, { cls: (chat ? 'chat' : 'root') + (tab ? ' tab' : ''), tab, id: a.id, style: roomLook(a.id, at(a)) });
}
/** What a spell is allowed, in words. The kernel holds it to exactly this. */
function what(a) { const l = k => (a.may[k] ?? []).map(x => KINDS[x]?.toLowerCase() ?? x).join(', '); sheet('pick', v => { v.html = () => `<h2 class="big">${esc(a.name)}</h2><p>${esc(a.about)}.</p><ul class="picks">${[['find', 'It can see', 'see'], ['plus', 'It can add', 'add'], ['pen', 'It can change', 'change']].filter(x => a.may[x[2]]?.length).map(([i, t, k]) => `<li><button data-do="ok">${icon(i)}<span>${t} ${l(k)}</span></button></li>`).join('')}</ul><p class="fine">Nothing else, and only in ${esc(nameIt(here()))}.</p>`; v.acts.ok = () => v.close(); }); }
/** After the skin changes: everything open takes its new colours. */
export const redress = () => { for (const v of stack) { const a = v.spell ?? stack.find(x => x.spell)?.spell; if (a && !v.el.classList.contains('plain')) v.el.style.cssText = roomLook(a.id, at(a)); } };
nav.onclick = e => { const d = e.target.closest('button')?.dataset.d; if (d && PLACES.includes(d)) { play('tap'); go(d); } };
