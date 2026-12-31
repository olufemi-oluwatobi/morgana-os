// A card grows into its page on a spring, and the page can be pulled back down. Inside a page, screens slide over it.
import { $, calm, View, layer, icon, play, buzz } from './ui.js';
import { skin, colours, PULL } from './skin.js';
import { byId, APPS, code } from './apps.js';
import { home, isReady } from './rooms.js';
const os = $('os'), wallEl = $('home'), page = $('page'), roll = page.querySelector('.roll'), hero = page.querySelector('.hero'), mix = (a, b, k) => a + (b - a) * k;
export const look = a => colours(a.id, a.link ? a.n : APPS.indexOf(a));
let bodyEl = page.querySelector('.body'), app = null, view = null, el = null, from = null, forget = null, run = 0, t0 = 0, dx = 0, dy = 0; const sp = { x: 0, v: 0, to: 0 };
export const showing = () => app?.id ?? null;
function step(dt) { const n = Math.ceil(dt / .004), q = dt / n, [k, c] = PULL[skin.st.ease]; for (let i = 0; i < n; i++) { sp.v += ((sp.to - sp.x) * k - sp.v * c) * q; sp.x += sp.v * q; } if (Math.abs(sp.v) < .01 && Math.abs(sp.to - sp.x) < .001) { sp.x = sp.to; sp.v = 0; return false; } return true; }
function put(k) {
  const W = os.clientWidth, H = os.clientHeight, q = Math.max(0, Math.min(1.02, k)), s0 = from.w / W, g = 1 - Math.min(1, q), r = skin.st.r, R = skin.st.mat === 'pixel' ? 0 : mix(r / s0, r && q < .999 ? r : 0, Math.min(1, q));
  page.style.transform = q >= .9999 && q <= 1 ? 'none' : `translate(${mix(from.l, 0, q) + dx * g}px,${mix(from.t, 0, q) + dy * g * .35}px) scale(${mix(s0, 1, q)})`; page.style.clipPath = `inset(0 0 ${Math.max(0, H - mix(from.h / s0, H, Math.min(1, q)))}px 0 round ${R}px)`;
  page.style.opacity = Math.min(1, q / .1); if (el) el.style.opacity = q > .1 ? 0 : 1; wallEl.style.transform = `scale(${1 - .07 * Math.min(1, q)})`; $('shut').style.opacity = Math.max(0, q * 3 - 2); bodyEl.style.opacity = Math.max(0, Math.min(1, q * 2.2 - 1));
}
function tick(t) { const dt = Math.min(.032, (t - t0) / 1000 || .016); t0 = t; const more = step(dt); put(sp.x); if (more) run = requestAnimationFrame(tick); else { run = 0; if (!sp.to) gone(); } }
const wake = () => { if (calm) { sp.x = sp.to; put(sp.x); if (!sp.to) gone(); return; } if (!run) { t0 = performance.now(); run = requestAnimationFrame(tick); } };
function measure() { const o = os.getBoundingClientRect(), b = el?.isConnected ? el.getBoundingClientRect() : { left: o.left + o.width * .3, top: o.top + o.height * .5, width: o.width * .4, height: 120 }; from = { l: b.left - o.left, t: b.top - o.top, w: b.width, h: b.height }; }
function gone() { page.style.visibility = 'hidden'; page.setAttribute('aria-hidden', 'true'); if (el) el.style.opacity = ''; wallEl.style.transform = ''; const id = app?.id; view?.end(); view = null; app = null; dx = dy = 0; bodyEl.innerHTML = ''; os.classList.remove('paged'); document.querySelector(`#cards [data-id="${CSS.escape(id ?? '')}"]`)?.focus({ preventScroll: true }); drawWall(); }
let drawWall = () => {}, faceOf = () => ''; export const usePage = (d, f) => { drawWall = d; faceOf = f; };

export function open(id, arg) {
  const a = byId(id); if (!a) return; if (!isReady(home())) return;
  if (app && !sp.to) { cancelAnimationFrame(run); run = 0; sp.x = 0; gone(); }
  if (app) { for (const s of [...subs]) s.close(true); view?.end(); if (el) el.style.opacity = ''; app = a; el = cardEl(id); measure(); fill(a, arg); put(1); return; }
  app = a; el = cardEl(id); measure(); fill(a, arg); os.classList.add('paged'); wallEl.inert = true; page.style.visibility = 'visible'; page.setAttribute('aria-hidden', 'false'); sp.x = 0; sp.v = 0; sp.to = 1; dx = dy = 0; put(0); forget = layer(shut); wake(); play('open'); buzz(8);
  $('dock').classList.add('away'); $('bar').classList.add('up'); $('topfade').style.opacity = 0; setTimeout(() => $('shut').focus({ preventScroll: true }), 60);
}
const cardEl = id => document.querySelector(`#cards [data-id="${CSS.escape(id)}"]`);
function drawHero() { if (!app) return; page.style.cssText += ';' + look(app); hero.style.height = `calc(${Math.round(os.clientWidth * app.h + 34)}px + var(--sat))`; hero.style.setProperty('--tw', app.tw); hero.innerHTML = faceOf(app); }
async function fill(a, arg) {
  page.className = 'm'; page.style.cssText = page.style.cssText.replace(/--(c|f|a|b|af):[^;]*;?/g, ''); drawHero(); roll.scrollTop = 0; const b = bodyEl.cloneNode(false); bodyEl.replaceWith(b); bodyEl = b; b.innerHTML = '<div class="ld" aria-label="Opening"><i></i><i></i><i></i></div>';
  const v = view = new View(b); v.app = a; try { const make = await code(a); if (view !== v) return; await make(v, { arg, app: a }); v.draw(true); const d = v.draw; v.draw = f => { d.call(v, f); if (!v.dead) drawHero(); }; } catch (e) { console.error(e); b.innerHTML = '<p>This app couldn’t open. Check your connection and try again.</p>'; }
}
export function shut() { if (!app || !sp.to) return; for (const s of [...subs]) s.close(true); document.activeElement?.blur?.(); forget?.(); measure(); sp.to = 0; wake(); play('close'); $('dock').classList.remove('away'); wallEl.inert = false; $('bar').classList.remove('up'); $('topfade').style.opacity = 1; }
$('shut').onclick = shut; export const redress = () => { if (app) drawHero(); };
{ let y0 = 0, x0 = 0, on = false, can = false, lt = 0, ly = 0, v = 0;
  const down = (x, y) => { y0 = y; x0 = x; on = false; can = roll.scrollTop <= 0 && !subs.length; ly = y; lt = performance.now(); v = 0; }, move = (x, y, e) => { if (!can || !app || !sp.to && !on) return; const d = y - y0; if (!on) { if (d < -4 || Math.abs(x - x0) > Math.abs(d) + 4) { can = false; return; } if (d < 9) return; on = true; cancelAnimationFrame(run); run = 0; y0 = y; } if (e.cancelable) e.preventDefault(); const t = performance.now(); v = v * .6 + .4 * (y - ly) / Math.max(1, t - lt); ly = y; lt = t; const q = Math.max(0, y - y0); dy = q; dx = x - x0; sp.x = Math.max(.28, 1 - q / (os.clientHeight * .95)); sp.v = 0; put(sp.x); }, up = () => { if (!on) return; on = false; can = false; if (sp.x < .84 || v > .55) shut(); else { sp.to = 1; wake(); } };
  const skip = e => e.target.closest('input,textarea,.slide,[data-hold]');
  roll.addEventListener('touchstart', e => { if (!skip(e)) down(e.touches[0].clientX, e.touches[0].clientY); else can = false; }, { passive: true }); roll.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false }); roll.addEventListener('touchend', up); roll.addEventListener('touchcancel', up);
  hero.addEventListener('mousedown', e => { down(e.clientX, e.clientY); const m = e => move(e.clientX, e.clientY, e), u = () => { up(); removeEventListener('mousemove', m); removeEventListener('mouseup', u); }; addEventListener('mousemove', m); addEventListener('mouseup', u); }); }

// ── screens inside a page ──
const subs = [], still = () => { roll.inert = subs.length > 0; subs.forEach((v, i) => { v.el.inert = i < subs.length - 1; }); }; // what is covered can't be touched or tabbed to
export const inSub = () => subs.length > 0;
/** build(v) sets v.html, v.acts, and may set v.foot (html, once) and v.right (html for the top corner). */
export function sub(title, build, { room, cls = '', right = '' } = {}) {
  const s = document.createElement('section'); s.className = 'sub ' + cls; s.innerHTML = `<header><button class="tap" data-do="back" data-quiet aria-label="Back">${icon('back')}</button><button data-do="title" data-quiet><h2 class="big"></h2></button><div></div></header><div class="mid"></div><footer></footer>`; page.append(s);
  const [head, mid, foot] = s.children, v = new View(s, { room, into: mid }); v.mid = mid; v.footer = foot; v.title = (t, small = '') => { head.querySelector('h2').textContent = t; head.querySelector('small')?.remove(); if (small) head.querySelector('h2').insertAdjacentHTML('afterend', `<small>${small}</small>`); }; v.right = h => { head.children[2].innerHTML = h; }; v.title(title); v.right(right);
  let shut = false; v.close = now => { if (shut) return; shut = true; subs.splice(subs.indexOf(v), 1); still(); forget(); s.classList.remove('on'); document.activeElement?.blur?.(); if (!now) play('close'); v.closing?.(); setTimeout(() => { v.end(); s.remove(); }, now || calm ? 0 : 430); };
  const forget = layer(() => v.close()); v.acts.back = () => v.close(); subs.push(v); still(); s.tabIndex = -1; build(v); v.draw(true); s.offsetHeight; s.classList.add('on'); s.focus({ preventScroll: true }); play('open'); return v;
}
