// The parts every screen is made of: views that redraw themselves, pages on a spring, sheets, and small helpers.
import { icon } from './art.js';
import { play, buzz } from './sounds.js';
import { onChange, No } from './rooms.js';
export const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const lines = s => esc(s).replace(/\n/g, '<br>');
export const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
export const ago = t => { const s = (Date.now() - t) / 1e3; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min' : new Date(t).toDateString() === new Date().toDateString() ? clock(t) : s < 6 * 86400 ? new Date(t).toLocaleDateString('en-GB', { weekday: 'short' }) : day(t); };
export const due = t => { const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return (d < 0 ? 'Late' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d < 7 ? new Date(t).toLocaleDateString('en-GB', { weekday: 'long' }) : day(t)) + (d >= 0 && d < 7 ? ', ' + clock(t) : ''); };
let tell = () => {}; export const setTell = f => { tell = f; }; export const say = (t, bad) => { tell(t, bad); if (bad) { play('no'); buzz([20, 40, 20]); } };
/** Runs something that may be refused, and says why if it is. */
export function attempt(fn) { try { const r = fn(); if (r?.catch) return r.catch(oops); return r; } catch (e) { oops(e); } } const oops = e => { if (!(e instanceof No)) console.error(e); say(e.message || 'That didn’t work.', true); };

/** A part of the screen that draws itself from `html()` and handles its own touches: data-do="name:argument". It redraws when
    anything changes, but never under a finger that is typing. */
export class View {
  /** `into` is the part that redraws, if the rest should stay as it is. */
  constructor(el, { room, into = el } = {}) { this.el = el; this.into = into; this.room = room; this.acts = {}; this.off = onChange((r, news, no) => { if (no) return; if (!this.room || r === this.room) this.soon(); }); for (const [e, f] of [['click', this.#click], ['submit', this.#submit], ['input', this.#input]]) el.addEventListener(e, f); }
  #act(name, arg, t, e) { const f = this.acts[name]; if (f) attempt(() => f(arg, t, e)); }
  #click = e => { const t = e.target.closest('[data-do]'); if (!t || t.tagName === 'FORM' || !this.el.contains(t)) return; const [n, ...a] = t.dataset.do.split(':'); if (!('quiet' in t.dataset)) play('tap'); this.#act(n, a.join(':'), t, e); };
  #submit = e => { e.preventDefault(); const t = e.target; if (!t.dataset.do) return; const [n, ...a] = t.dataset.do.split(':'); this.#act(n, a.join(':'), t, e); };
  #input = e => { const n = e.target.dataset?.in; if (n) this.#act(n, e.target.value, e.target, e); };
  soon() { if (this.due) return; this.due = requestAnimationFrame(() => { this.due = 0; this.draw(); }); }
  draw(force) {
    if (!this.html || this.dead) return; const a = document.activeElement, typing = a && this.into.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName); if (typing && !force) { this.stale = true; a.addEventListener('blur', () => this.stale && this.soon(), { once: true }); return; }
    const h = this.html(); if (h === this.was && !force) return; this.was = h; this.stale = false; this.into.innerHTML = h; this.after?.(this.into);
  }
  end() { this.dead = true; this.off(); cancelAnimationFrame(this.due); this.gone?.(); }
}
// ── ordinary pieces ──
export const row = (ic, title, sub, right = '', act = '') => `<li${act ? ` data-do="${act}" role="button" tabindex="0"` : ''}>${ic.startsWith('<') ? ic : `<i class="dot">${icon(ic)}</i>`}<div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${right}</li>`;
export const sw = (on, act, label) => `<button class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-do="${act}"><i></i></button>`;
export const empty = (title, text, btn = '') => `<div class="empty"><h3 class="big">${title}</h3><p>${text}</p>${btn}</div>`;

// ── layers: whatever is on top closes first, by the phone's own back button too ──
const layers = [], depth = () => history.state?.l ?? 0; let settle = 0, going = 0;
/** Makes the browser's history as deep as our layers, once things have stopped changing and one step at a time. */
const sync = () => { clearTimeout(settle); settle = setTimeout(() => { if (going) return; const d = layers.length - depth(); try { if (d > 0) for (let i = depth() + 1; i <= layers.length; i++) history.pushState({ l: i }, ''); else if (d < 0) { going = setTimeout(() => { going = 0; }, 600); history.go(d); } } catch { /* not allowed in this frame */ } }, 40); };
export function layer(close) { layers.push(close); sync(); return () => { const i = layers.indexOf(close); if (i >= 0) { layers.splice(i, 1); sync(); } }; }
addEventListener('popstate', () => { if (going) { clearTimeout(going); going = 0; return sync(); } for (let n = layers.length; layers.length > depth() && n--;) layers.at(-1)(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && layers.length) { e.preventDefault(); layers.at(-1)(); } if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });

// ── a sheet from the bottom ──
export function sheet(cls, build) {
  const el = document.createElement('section'), veil = $('veil'); el.className = 'sheet ' + cls; $('os').append(el); const v = new View(el); let shut = false;
  v.close = () => { if (shut) return; shut = true; forget(); el.classList.remove('on'); $('os').classList.remove('sided'); if (!document.querySelector('.sheet.on')) veil.classList.remove('on'); $('dock').classList.toggle('away', !!document.querySelector('.sheet.on') || $('os').classList.contains('paged')); setTimeout(() => { v.end(); el.remove(); }, calm ? 0 : 420); v.closed?.(); };
  const forget = layer(v.close); build(v); v.draw(true); if (cls === 'side') $('os').classList.add('sided'); veil.classList.toggle('on', cls !== 'look'); veil.onclick = () => layers.at(-1)?.(); $('dock').classList.add('away'); el.offsetHeight; el.classList.add('on'); play('open');
  const side = cls === 'side', at = e => side ? -e.touches[0].clientX : e.touches[0].clientY; let y = 0, d = 0, ok = false; el.addEventListener('touchstart', e => { y = at(e); d = 0; ok = (side || el.scrollTop <= 0) && !e.target.closest('textarea,input,.slide,.swipe'); }, { passive: true }); el.addEventListener('touchmove', e => { if (!ok) return; d = at(e) - y; if (d > (side ? 14 : 6)) { if (e.cancelable) e.preventDefault(); el.style.transition = 'none'; el.style.transform = side ? `translateX(${-d}px)` : `translateY(${d}px)`; } }, { passive: false }); el.addEventListener('touchend', () => { el.style.transition = el.style.transform = ''; if (ok && d > 80) v.close(); d = 0; });
  return v;
}
/** Asks for a few words. Fields: [name, label, value, type]. Resolves to them, or null. */
export const askFor = (title, fields, button = 'Save', note = '') => new Promise(ok => { let got = null; const v = sheet('ask', v => { v.html = () => `<h2 class="big">${title}</h2><form data-do="go" class="form">${fields.map(([n, l, val = '', type = 'text']) => type === 'long' ? `<label>${l}<textarea name="${n}" id="f-${n}" rows="4">${esc(val)}</textarea></label>` : Array.isArray(type) ? `<label>${l}<select name="${n}" id="f-${n}">${type.map(([k, t]) => `<option value="${k}"${k === val ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : `<label>${l}<input name="${n}" id="f-${n}" type="${type}" value="${esc(val)}" autocomplete="off"></label>`).join('')}<button class="btn">${button}</button></form>${note ? `<p class="fine">${note}</p>` : ''}`; v.acts.go = (_, f) => { got = Object.fromEntries(new FormData(f)); v.close(); }; v.closed = () => ok(got); }); setTimeout(() => v.el.querySelector('input,textarea')?.focus(), calm ? 0 : 350); });
/** A few choices. Each is [name, icon, words]. Resolves to a name, or null. */
export const choose = (title, options, note = '') => new Promise(ok => { let got = null; sheet('pick', v => { v.html = () => `<h2 class="big">${title}</h2>${note ? `<p class="fine">${note}</p>` : ''}<ul class="picks">${options.filter(Boolean).map(([n, i, t]) => `<li><button data-do="go:${esc(n)}">${i.startsWith('<') ? i : icon(i)}<span>${t}</span></button></li>`).join('')}</ul>`; v.acts.go = n => { got = n; v.close(); }; v.closed = () => ok(got); }); });
export const copy = async t => { try { await navigator.clipboard.writeText(t); say('Copied'); play('done'); } catch { say('This phone wouldn’t let me copy that.', true); } };
export { icon, play, buzz };
