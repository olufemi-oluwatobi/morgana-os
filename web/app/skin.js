// The skin: a few Godtongue sentences, read here and turned into the look of everything. A skin is only its sentences.
// This reads the skin's own small set of words. Orders, which use the whole kernel, come with live Godtongue.
import { kv } from './db.js';
import { useSet, SETS } from './sounds.js';
export const COL = { yellow: '#ffd21a', black: '#000000', white: '#ffffff', pink: '#ff5caa', blue: '#2b4dff', red: '#e8301c', orange: '#ff6a3d', mint: '#9af0c2', green: '#1fae6a', lilac: '#c5b5ff', purple: '#6d3fd1', sky: '#b9c6ea', brown: '#7a4a2c', grey: '#c9ccd2', gray: '#c9ccd2', gold: '#d9c07a', silver: '#d3d6dc', navy: '#12205c', peach: '#ffcf9e' };
const MAT = ['flat', 'paper', 'glass'], SHAPE = { folders: 'slab', slabs: 'slab', blocks: 'block' }, COR = { sharp: 0, soft: 16, round: 28 }, SIZE = { small: .84, normal: 1, big: 1.1, huge: 1.24 };
export const EASE = { calm: 'cubic-bezier(.3,.7,.2,1)', quick: 'cubic-bezier(.2,.95,.3,1)', bouncy: 'cubic-bezier(.2,1.5,.35,1)' }, PULL = { calm: [190, 27], quick: [420, 40], bouncy: [330, 29] };
const BLOCK = [['#2b4dff', '#ffffff', '#ffd21a', '#ff5caa'], ['#ff5caa', '#15100a', '#ffffff', '#15100a'], ['#ffffff', '#15100a', '#15100a', '#ff4a1c'], ['#ff6a3d', '#15100a', '#ffd21a', '#2b4dff'], ['#9af0c2', '#15100a', '#2b4dff', '#ff5caa'], ['#15100a', '#ffd21a', '#ff5caa', '#9af0c2'], ['#c5b5ff', '#15100a', '#2b4dff', '#ffd21a'], ['#1fae6a', '#06130c', '#ffd21a', '#ffffff'], ['#d42a17', '#ffffff', '#ffd21a', '#15100a'], ['#0f6f78', '#ffffff', '#9af0c2', '#ffd21a'], ['#6d3fd1', '#ffffff', '#ffd21a', '#ff5caa'], ['#b9c6ea', '#15100a', '#d42a17', '#2b4dff']];
const POP = [['#ab57db', '#0d0d0d', '#0d0d0d', '#f1b8a8'], ['#f1b8a8', '#0d0d0d', '#0d0d0d', '#e5549d'], ['#f45b27', '#0d0d0d', '#0d0d0d', '#f1b8a8'], ['#14ab53', '#0d0d0d', '#efe9e1', '#0d0d0d'], ['#4a59e6', '#ffffff', '#f1b8a8', '#0d0d0d'], ['#e5549d', '#0d0d0d', '#efe9e1', '#0d0d0d'], ['#efe9e1', '#0d0d0d', '#f45b27', '#0d0d0d'], ['#e5549d', '#0d0d0d', '#0d0d0d', '#f1b8a8'], ['#ab57db', '#0d0d0d', '#efe9e1', '#0d0d0d'], ['#f45b27', '#0d0d0d', '#efe9e1', '#0d0d0d'], ['#14ab53', '#0d0d0d', '#0d0d0d', '#f1b8a8'], ['#f1b8a8', '#0d0d0d', '#ab57db', '#0d0d0d']];
const PRESS = [['#e4572e', '#1d1410', '#fff4e2', '#1d1410'], ['#f4c95d', '#1d1410', '#1d1410', '#e4572e'], ['#fffaf0', '#1d1410', '#1d1410', '#2a7f8e'], ['#7fb7a3', '#1d1410', '#fff4e2', '#1d1410'], ['#2b3a67', '#fff4e2', '#f4c95d', '#e4572e'], ['#e8a5a0', '#1d1410', '#2b3a67', '#fff4e2'], ['#23707e', '#ffffff', '#f4c95d', '#fff4e2'], ['#8c3b2a', '#fff4e2', '#f4c95d', '#7fb7a3'], ['#d9d0bd', '#1d1410', '#e4572e', '#2b3a67'], ['#5d7a4c', '#ffffff', '#f4c95d', '#1d1410'], ['#c9a0b4', '#1d1410', '#2b3a67', '#fff4e2'], ['#1d1410', '#f4c95d', '#e4572e', '#7fb7a3']];
export const SKIN = {
  Pop: { say: 'Make the screen #121212.\nMake the cards flat slabs.\nMake the corners round.\nWrite everything in Inter.\nMake things calm.\nMake the sounds soft.', pal: POP },
  Block: { say: 'Make the screen yellow.\nMake the cards flat slabs.\nMake the corners soft.\nWrite everything in Archivo.\nMake things bouncy.\nMake the sounds wood.', pal: BLOCK },
  Press: { say: 'Make the screen #ece4d4.\nMake the cards paper slabs.\nMake the corners sharp.\nWrite everything in Archivo.\nMake things calm.\nMake the sounds soft.', pal: PRESS },
  Haze: { say: 'Make the screen #7d8cff.\nMake the cards glass slabs.\nMake the corners round.\nWrite everything in Inter.\nMake things bouncy.\nMake the sounds soft.', pal: BLOCK },
};
const FONT = { archivo: { big: 'Archivo,system-ui,sans-serif', w: 650, s: '100%', t: '-.02em', l: 1.15, body: 'Archivo,system-ui,sans-serif' }, inter: { big: 'Inter,system-ui,sans-serif', w: 600, s: '100%', t: '-.02em', l: 1.15, body: 'Inter,system-ui,sans-serif' } };
const lum = c => { const v = [1, 3, 5].map(i => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }; export const on = c => lum(c) > .19 ? '#15100a' : '#ffffff';
const colour = w => COL[w] || (/^#[0-9a-f]{6}$/.test(w) ? w : /^#[0-9a-f]{3}$/.test(w) ? '#' + [...w.slice(1)].map(c => c + c).join('') : null);
const near = (w, list) => { const d = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; }, best = [...list].sort((a, b) => d(w, a) - d(w, b))[0]; return best && d(w, best) <= 2 ? best : null; };
let cardNames = {}; export const nameCards = m => { cardNames = m; };

/** Reads one sentence into `st`. Says what it did, or what it didn't know. */
export function read(line, st) {
  const s = line.toLowerCase().replace(/[.!]+$/, '').trim(); if (!s) return null; let m;
  const bad = (w, l) => { const g = near(w, l); return { no: `I don’t know “${w}”.` + (g ? ` Did you mean ${g}?` : ` Try ${l.slice(0, 4).join(', ')}.`) }; };
  if ((m = s.match(/^(?:write|set) (?:everything|the words|words) in (.+)$/))) { const f = m[1].split(' ')[0]; if (!FONT[f]) return bad(f, Object.keys(FONT)); st.font = f; return { ok: 'everything is written in ' + f }; }
  if ((m = s.match(/^(?:make|cut) (?:the )?cards? (?:like )?(.+)$/))) { for (const w of m[1].split(' ')) { if (MAT.includes(w)) st.mat = w; else if (SHAPE[w]) st.shape = SHAPE[w]; else if (colour(w)) st.all = colour(w); else return bad(w, [...MAT, ...Object.keys(SHAPE)]); } return { ok: 'the cards are ' + m[1] }; }
  if ((m = s.match(/^make (?:the )?(.+?)(?: card)? (\S+)$/))) { const [, t, v] = m;
    if (t === 'screen') { const c = colour(v); if (!c) return bad(v, Object.keys(COL)); st.scr = c; return { ok: 'the screen is ' + v }; }
    if (/^corners?$/.test(t)) { if (!(v in COR)) return bad(v, Object.keys(COR)); st.r = COR[v]; return { ok: 'the corners are ' + v }; }
    if (/^words?$/.test(t)) { if (!SIZE[v]) return bad(v, Object.keys(SIZE)); st.size = SIZE[v]; return { ok: 'the words are ' + v }; }
    if (t === 'letters') { if (!['low', 'normal'].includes(v)) return bad(v, ['low', 'normal']); st.low = v === 'low'; return { ok: 'the letters are ' + v }; }
    if (/^sounds?$/.test(t)) { if (!SETS.includes(v)) return bad(v, SETS); st.sound = v; return { ok: 'the sounds are ' + v }; }
    if (/^(things|everything|it)$/.test(t)) { if (!EASE[v]) return bad(v, Object.keys(EASE)); st.ease = v; return { ok: 'things move ' + (v === 'calm' ? 'calmly' : v === 'quick' ? 'quickly' : 'with a bounce') }; }
    if (cardNames[t]) { const c = colour(v); if (!c) return bad(v, Object.keys(COL)); st.own[cardNames[t]] = c; return { ok: `${t} is ${v}` }; }
    return bad(t, ['screen', 'cards', 'corners', 'words', 'things', 'sounds', ...Object.keys(cardNames)]); }
  return { no: 'I can’t read that yet. Start with “Make the…” or “Write everything in…”.' };
}
export const skin = { name: 'Pop', say: SKIN.Pop.say, st: null };
{ const k = kv.get('skin'); if (Array.isArray(k) && SKIN[k[0]] && typeof k[1] === 'string') { skin.name = k[0]; skin.say = k[1]; } }
export const saveSkin = () => kv.set('skin', [skin.name, skin.say]);
/** Dresses the page. Returns the last thing it understood and the last it didn't. */
export function apply(os) {
  const st = skin.st = { scr: '#121212', mat: 'flat', shape: 'slab', r: 28, font: 'inter', ease: 'calm', sound: 'soft', size: 1, low: false, own: {}, all: null }; let last = null, no = null;
  for (const l of skin.say.split('\n')) { const r = read(l, st); if (r?.ok) last = r.ok; if (r?.no) no = r.no; }
  const f = FONT[st.font], ink = on(st.scr), night = lum(st.scr) < .03, set = (k, v) => os.style.setProperty(k, v), root = document.documentElement; useSet(st.sound);
  root.style.setProperty('--scr', st.scr); root.style.colorScheme = ink === '#ffffff' ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]').content = st.scr; os.dataset.mat = st.mat; os.dataset.shape = st.shape; os.dataset.font = st.font; os.toggleAttribute('data-low', st.low); const pop = skin.name === 'Pop' && night, strip = pop ? '#f1b8a8' : night ? '#efe9e1' : ink;
  const e = { '--scr': st.scr, '--ink': ink, '--big': f.big, '--bw': f.w, '--bs': f.s, '--bt': f.t, '--bl': f.l, '--body': f.body, '--k': st.size, '--r': st.r + 'px', '--rb': (st.r ? st.r > 20 ? 24 : 14 : 0) + 'px', '--rbar': (st.r ? st.r > 20 ? 27 : 18 : 0) + 'px', '--rs': (st.r ? st.r + 8 : 0) + 'px', '--rt': (st.r ? st.r > 20 ? 20 : 14 : 0) + 'px', '--ease': EASE[st.ease], '--rs1': (st.r ? 12 : 0) + 'px', '--go': pop ? '#14ab53' : strip, '--gof': on(pop ? '#14ab53' : strip), '--dk': night ? 'linear-gradient(180deg,#1b1617,#171314 50%,#3a231c)' : mix(st.scr, ink, .1), '--st': strip, '--stf': on(strip), '--bb': night ? '#1d1d1f' : ink, '--bf': night ? '#ffffff' : st.scr, '--sb': night ? '#1d1c1d' : '#ffffff', '--sf': night ? '#ffffff' : '#15100a', '--panel': night ? '#222022' : mix(st.scr, ink, .09) };
  for (const k in e) set(k, e[k]); return { last, no };
}
/** A card's colours: background, words, and two for its picture. */
export function colours(id, i) { const st = skin.st; let p = SKIN[skin.name].pal[i % SKIN[skin.name].pal.length]; const own = st.own[id] || st.all; if (own) p = [own, on(own), p[2] === own ? on(own) : p[2], p[3] === own ? on(own) : p[3]]; return `--c:${p[0]};--f:${p[1]};--a:${p[2]};--b:${p[3]};--af:${on(p[2])}`; }
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** The same app when it is open: the main page's background, with the app's own colour at the top and on its buttons. */
export function room(id, i) { const v = Object.fromEntries(colours(id, i).split(';').map(x => x.split(':'))), c = v['--c'], f = v['--f'], bg = skin.st.scr, ink = on(bg), [hi, lo] = [lum(c), lum(bg)].sort((a, b) => b - a), seen = (hi + .05) / (lo + .05) > 1.45; return `--c:${bg};--f:${ink};--a:${seen ? c : ink};--b:${mix(seen ? c : ink, ink === '#ffffff' ? '#ffffff' : '#15100a', .55)};--af:${f};--m:${seen ? c : ink};--mf:${seen ? f : bg};--pc:${c};--pf:${f}`; }
/** Puts a sentence in, taking out the one it replaces. */
export function addLine(a) { const key = a.toLowerCase().match(/^(make the \S+( card)?|make (the )?things|write everything)/)?.[0], L = skin.say.split('\n').filter(l => l.trim() && !(key && l.toLowerCase().startsWith(key))); if (/cards \S+\.?$/.test(a) && MAT.includes(a.match(/(\S+?)\.?$/)[1])) a = a.replace(/\.?$/, ` ${(skin.say.match(/folders|slabs|blocks/) || ['slabs'])[0]}.`); skin.say = [...L, a.replace(/\.*$/, '.')].join('\n'); }
