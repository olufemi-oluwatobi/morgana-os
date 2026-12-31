// Thumbnails: one small square for anything that can be looked at or heard. Used on home, in Media and wherever a thing is shown small.
import { esc, icon } from './ui.js';
import { files } from './rooms.js';
import { mmss } from './tools.js';
const wave = p => { const a = [...String(p || '2345654345676543')].filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 14)) === 0).slice(0, 14); return `<svg viewBox="0 0 70 70" aria-hidden="true">${a.map((c, i) => `<rect x="${5 + i * 60 / a.length}" y="${35 - 3 - c * 2.4}" width="${40 / a.length}" height="${6 + c * 4.800}" rx="1.500" fill="currentColor"/>`).join('')}</svg>`; };
/** The picture for a thing. Photos and clips arrive a moment later, through `fill`. */
export function thumb(i) {
  const f = i.f; if (i.kind === 'page') return f.html !== undefined ? `<span class="th pg"><iframe sandbox="" loading="lazy" tabindex="-1" aria-hidden="true" srcdoc="${esc(String(f.html).slice(0, 60_000).replace(/<script[\s\S]*?(<\/script>|$)/gi, ""))}"></iframe></span>` : `<span class="th">${icon('win')}</span>`;
  if (i.kind === 'master' && !f.file || i.kind === 'note') return `<span class="th doc"><b>${esc(f.title ?? '')}</b>${esc(String(f.text ?? '').slice(0, 260))}</span>`; const type = i.kind === 'master' ? 'picture' : f.type;
  if (type === 'sound') return `<span class="th m snd">${wave(f.peaks)}${f.secs ? `<small>${mmss(f.secs)}</small>` : ''}</span>`; if (type !== 'picture' && type !== 'clip') return `<span class="th">${icon('copy')}</span>`;
  const u = files.urls.get('t:' + f.file); return `<span class="th" ${u ? '' : `data-th="${esc(f.file)}" data-ty="${type}"`}>${u ? `<img src="${u}" alt="">` : ''}${type === 'clip' ? `<i>${icon('play')}</i>` : ''}</span>`;
}
/** Loads the ones that are on screen, and only those. */
export function fill(el, room) {
  const l = el.querySelectorAll('[data-th]'); if (!l.length) return; const see = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); const t = e.target, n = t.dataset.th; files.thumb(n, room, t.dataset.ty).then(u => { if (u && t.isConnected) { t.insertAdjacentHTML('afterbegin', `<img src="${u}" alt="">`); t.removeAttribute('data-th'); } else if (t.isConnected && !t.querySelector('svg')) t.insertAdjacentHTML('afterbegin', icon('pic')); }); } }, { root: null, rootMargin: '200px' }); l.forEach(t => see.observe(t));
}
