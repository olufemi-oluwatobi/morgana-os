// The tile everything is listed with: a small upright picture, its name, and one quiet line. Three across, everywhere.
import { esc, icon } from './ui.js';
import { files } from './rooms.js';
import { ART } from './art.js';
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const wave = p => { const a = [...String(p || '2345654345676543')].filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 14)) === 0).slice(0, 14); return `<svg class="wave" viewBox="0 0 70 70" aria-hidden="true">${a.map((c, i) => `<rect x="${5 + i * 60 / a.length}" y="${35 - 2 - c * 1.8}" width="${28 / a.length}" height="${4 + c * 3.6}" rx="1" fill="currentColor"/>`).join('')}</svg>`; };
const SORT = { pdf: 2, doc: 4, docx: 4, xls: 3, xlsx: 3, csv: 3, ppt: 5, pptx: 5, zip: 0 }, tint = id => [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;
export const extOf = f => f.ext || { 'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv', 'text/markdown': 'md' }[f.mime] || 'file';
/** The picture for a thing. Photos and clips arrive a moment later, through `fill`. */
export function thumb(i, inside) {
  const f = i.f; if (i.kind === 'spell') return f.html ? `<span class="th pg"><iframe sandbox="" loading="lazy" tabindex="-1" aria-hidden="true" srcdoc="${esc(String(f.html).slice(0, 60_000).replace(/<script[\s\S]*?(<\/script>|$)/gi, ''))}"></iframe></span>` : `<span class="th c${tint(i.id)}">${ART.orders()}</span>`;
  if (i.kind === 'page') return `<span class="th c6">${icon('win')}</span>`; if (i.kind === 'song') return `<span class="th c5">${ART.songs()}</span>`; if (i.kind === 'folder') return `<span class="th fold">${icon('stack')}</span>`;
  if (i.kind === 'master' && !f.file || i.kind === 'note') return `<span class="th doc"><b>${esc(f.title ?? '')}</b>${esc(String(f.text ?? '').slice(0, 300).replace(f.title ?? '', '').trim())}</span>`; const type = i.kind === 'master' ? 'picture' : f.type;
  if (type === 'sound') return `<span class="th c0">${wave(f.peaks)}${f.secs && !inside ? `<small>${mmss(f.secs)}</small>` : ''}</span>`; if (type !== 'picture' && type !== 'clip') return `<span class="th file"><em class="c${SORT[extOf(f)] ?? 1}">${esc(extOf(f))}</em></span>`;
  const u = files.urls.get('t:' + f.file); return `<span class="th" ${u ? '' : `data-th="${esc(f.file)}" data-ty="${type}"`}>${u ? `<img src="${u}" alt="">` : ''}${type === 'clip' ? `<i>${icon('play')}</i>` : ''}</span>`;
}
/** A folder shows the first four things in it. */
export const folderThumb = things => `<span class="th fold${things.length ? ' some' : ''}">${things.length ? things.slice(0, 4).map(t => thumb(t, 1)).join('') : icon('stack')}</span>`;
/** One tile. `act` is what it does, as an attribute. */
export const tile = (act, pic, name, small = '', more = '') => `<button class="tl" ${act} data-quiet${more}>${pic}<b>${esc(name)}</b>${small ? `<small>${esc(small)}</small>` : ''}</button>`;
/** The empty one, that makes a new one. */
export const blank = (act, name) => tile(act, `<span class="th blank">${icon('plus')}</span>`, name);
/** The small tabs above a list. */
export const tabs = (list, on, act) => `<div class="tabs">${list.map(([k, n, c]) => `<button data-do="${act}:${esc(k)}" aria-pressed="${k === on}">${esc(n)}${c ? ` <i>${c}</i>` : ''}</button>`).join('')}</div>`;
/** Loads the ones that are on screen, and only those. */
export function fill(el, room) {
  const l = el.querySelectorAll('[data-th]'); if (!l.length) return; const see = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); const t = e.target, n = t.dataset.th; files.thumb(n, room, t.dataset.ty).then(u => { if (u && t.isConnected) { t.insertAdjacentHTML('afterbegin', `<img src="${u}" alt="">`); t.removeAttribute('data-th'); } else if (t.isConnected && !t.querySelector('svg')) t.insertAdjacentHTML('afterbegin', icon('pic')); }); } }, { root: null, rootMargin: '200px' }); l.forEach(t => see.observe(t));
}
