// The bar at the top is one object: search, a notice, a recording or whatever is running, and a quick word.
import { $, icon, esc, setTell, play, buzz } from './ui.js';
import { face, badge } from './art.js';
import { notices, onNotice, dismiss } from './notices.js';
const bar = $('bar'); let quiet = 0, busy = null;
const state = s => { bar.dataset.s = s; clearTimeout(quiet); }, rest = () => state(busy?.kind === 'rec' ? 'rec' : 'idle');
setTell(t => { $('said').textContent = t; state('ok'); bar.classList.add('show'); quiet = setTimeout(() => { bar.classList.remove('show'); rest(); }, 1100 + t.length * 45); });
export const pic = n => n.look ? face(n.look) : n.who ? badge(n.who) : `<i class="dot">${icon(n.icon ?? 'bell')}</i>`;
let shown; let doOpen = () => {}; export const useOpen = f => { doOpen = f; };
/** Shows a notice in the bar for a few seconds. */
export function show(n) {
  if (busy?.kind === 'rec' || $('find').classList.contains('on')) return; const acts = n.acts ?? [['Open', () => { dismiss(n.id); n.open && doOpen(...n.open); }], ['Later', () => {}]];
  shown = n.id; const box = bar.querySelector('.note'); box.innerHTML = `${pic(n)}<p><b>${esc(n.title).slice(0, 90)}</b>${esc(String(n.text ?? '').slice(0, 70))}</p><div class="btns">${acts.map((a, i) => `<button${i ? '' : ' class="y"'} data-n="${i}">${a[0]}</button>`).join('')}</div>`;
  box.onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; play('tap'); bar.classList.remove('show'); rest(); acts[b.dataset.n][1](); }; state('note'); bar.classList.add('show'); quiet = setTimeout(() => { bar.classList.remove('show'); rest(); }, 7000);
}
/** Something going on. A recording ('rec') takes the bar, in red. A song or a timer ('live') is a card on the wall. */
const heard = new Set(); export const onLive = f => heard.add(f); export const live = () => busy?.kind === 'live' ? { what: busy.name, clock: busy.time, stop: busy.stop, go: busy.go } : null; const told = () => { for (const f of heard) f(); };
export function begin(kind, what, stop, label = 'Stop', go = '') {
  if (busy) busy.end(); const rec = kind === 'rec', lev = [...$('lev').children]; if (rec) { $('what').textContent = what; $('clock').textContent = ''; $('fill').style.transform = 'scaleX(0)'; $('stop').textContent = label; $('stop').onclick = () => { play('tap'); stop(); }; }
  const me = busy = { kind, name: what, time: '', stop, go, what: t => { me.name = t; if (busy === me && rec) $('what').textContent = t; }, clock: t => { if (busy !== me || me.time === t) return; me.time = t; const e = $(rec ? 'clock' : 'livenow'); if (e) e.textContent = t; }, fill: k => { if (busy === me && rec) $('fill').style.transform = `scaleX(${k})`; }, level: v => { if (busy === me && rec) lev.forEach((x, i) => { x.style.transform = `scaleY(${.15 + v * .85 * (.45 + .55 * Math.abs(Math.sin(i * 1.7 + performance.now() / 160)))})`; }); }, end: () => { if (busy !== me) return; busy = null; $('os').classList.remove('live'); bar.classList.remove('show'); if (bar.dataset.s === 'rec') state('idle'); if (!rec) told(); } };
  if (rec) { state('rec'); bar.classList.add('show'); } else told(); return me;
}
export const isBusy = () => busy?.kind === 'rec';
$('lev').innerHTML = '<i></i>'.repeat(20);
let who = () => ''; export const count = f => { if (f) who = f; $('who').innerHTML = who() + `<span id="num">${notices().length || ''}</span>`; $('who').setAttribute('aria-label', notices().length ? `${notices().length} notices` : 'Notices'); };
onNotice((n, hush) => { count(); if (n && !hush) return show(n); if (!n && shown && bar.dataset.s === 'note' && !notices().some(x => x.id === shown)) { shown = null; clearTimeout(quiet); bar.classList.remove('show'); rest(); } }); // answered somewhere else: it goes
export { buzz };
