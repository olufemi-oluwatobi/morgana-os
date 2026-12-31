// The same API on the phone: what it can reach here, small apps speaking through their sealed window, and AIs you let in.
import { act, ACTIONS, KINDS, grants } from '../api.js';
import { No } from '../morgana.js';
import { esc, icon, row, say, choose, askFor, copy, play, ago, attempt, helperName as nameOf } from './ui.js';
import { rooms, home, files, isReady, makeRoom, nameIt, onChange } from './rooms.js';
import { account, api } from './account.js';
import { kv } from './db.js';
import { APPS, CAST, addPersona, pins, setPins, pin } from './apps.js';
import { notice, notices, dismiss, clear } from './notices.js';
import { open, plain } from './page.js';

const host = (room, who) => ({
  file: async n => { const b = await files.get(n, room); return b && { type: b.type, bytes: await b.arrayBuffer() }; }, keep: async (bytes, type) => files.put(new Blob([bytes], { type }), room),
  notify: async n => { notice({ title: n.title, text: n.text, icon: 'bell', open: n.thing ? where(room, n.thing) : n.open === 'asks' ? ['asks'] : undefined }); return { told: true }; },
  remind: async (name, at, n) => { const id = `rem-${who}-${name}`, l = kv.get('later', []).filter(r => r.id !== id); if (at) l.push({ id, at, ...n }); kv.set('later', l); if (account.id && room.shared) api('POST', 'reminders', { name: id, at, title: n.title ?? '', text: n.text ?? '', space: room.id, open: 'spaces' }).catch(() => {}); return { set: !!at }; },
  spaces: () => [...rooms.values()].filter(isReady).map(r => ({ id: r.id, name: nameIt(r), people: Object.keys(r.about().members).length, shared: r.shared })), makeSpace: async name => ({ id: (await makeRoom(name)).id }),
  invite: async (who, role) => { if (!room.shared) throw new No('This space is only on this phone.'); const r = await api('POST', 'spaces/' + room.id, { do: 'invite', who: who.trim().toLowerCase(), role }); if (r.no) throw new No(r.no); return { asked: who }; },
  notices: () => notices().map(({ id, title, text, at }) => ({ id, title, text, at: new Date(at).toISOString() })), clearNotices: id => { id ? dismiss(id) : clear(); return { ok: true }; },
  open: (id, thing) => { open(id, thing); return { open: id }; }, pin: (id, on) => { on ? pin(id) : setPins(pins().filter(x => x !== id)); return { pins: pins() }; },
  store: async sort => { const { SKIN } = await import('./skin.js'), l = [...Object.keys(SKIN).map(n => ({ id: 'skin/' + n, sort: 'skins', name: n })), ...CAST.map(c => ({ id: 'persona/' + c.name, sort: 'personas', name: c.name, about: c.about })), ...APPS.map(a => ({ id: 'app/' + a.id, sort: 'apps', name: a.name }))]; return { store: l.filter(x => !sort || x.sort === sort) }; },
  storeGet: async id => { const [s, n] = id.split('/'); if (s === 'skin') { (await import('./app.js')).wear(n); return { on: n }; } if (s === 'app') { pin(n); return { pinned: n }; } const c = CAST.find(c => s === 'persona' && c.name === n); if (!c) throw new No('The Store has no such thing.'); return { id: addPersona(room, c, {}) }; },
  persona: f => ({ id: addPersona(room, { name: String(f.name ?? 'Someone').slice(0, 24), look: String(f.look ?? '1'), about: String(f.about ?? ''), dna: Array.isArray(f.dna) ? f.dna : [], lines: Array.isArray(f.lines) ? f.lines : [], see: ['message'], add: ['message'] }, {}) }),
  record: async (what, seconds) => { const t = await import('./tools.js'); const id = await (what === 'screenshot' ? t.shot() : t.record(what === 'clip' ? 'camera' : 'voice', { length: seconds ?? 0, room })); return { id }; },
});
const where = (room, id) => { const k = room.as().get(id)?.kind, a = { note: 'notes', task: 'tasks', media: 'media', master: 'masters', song: 'songs', order: 'orders', page: 'inside', mail: 'field', news: 'field', event: 'field' }[k]; return a ? [a, room === home() ? id : room.id + '/' + id] : ['spaces', room.id]; };
const caller = (room, program) => { const k = room.as(program); return { k, who: program ? `${program}@${room.you}` : room.you, now: Date.now(), own: !program, host: host(room, program ?? room.you) }; };
/** You, doing something. The app's own way in, and yours in a console: morgana.do('things.find', { kind: 'note' }) */
export const doIt = (action, input, room = home()) => act(action, input, caller(room));
// reminders set through the API ring here while Morgana is open
setInterval(() => { const l = kv.get('later', []), due = l.filter(r => r.at <= Date.now()); if (!due.length) return; kv.set('later', l.filter(r => r.at > Date.now())); for (const r of due) notice({ id: r.id, title: r.title, text: r.text, icon: 'timer' }, { sound: 'ring' }); }, 5000);

// ── small apps: a page you or an AI made, in a sealed window, speaking this API ──
const PRE = up => `<script>(()=>{const up=${up};let n=0;const w={};addEventListener('message',e=>{if(e.source!==up)return;const p=w[e.data&&e.data.re];if(!p)return;delete w[e.data.re];'no'in e.data?p[1](new Error(e.data.no)):p[0](e.data.ok)});window.morgana={do:(action,input)=>new Promise((a,b)=>{w[++n]=[a,b];up.postMessage({morgana:n,action,input:input||{}},'*')})}})()<\/script>`;
const SHUT = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">`;
const mark = async h => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(h))).slice(0, 8), x => x.toString(16).padStart(2, '0')).join('');
/** Fills a window with a small app. Until you let it see something it is an ordinary sealed page. Once you do, it can no
    longer reach the internet: it may see your things or go online, never both. If its page changes, it has to ask again. */
export async function run(holder, room, item) {
  const id = item.id, prog = 'page-' + id, html = String(item.f.html ?? ''), h = await mark(html), let1 = kv.get('let', {}); let given = room.about().programs[prog]; if (given && let1[id] !== h) { if (room.about().you === 'manage') attempt(() => room.as().uninstall(prog)); given = null; }
  const f = document.createElement('iframe'); f.title = String(item.f.title ?? 'App'); f.setAttribute('sandbox', given ? 'allow-scripts' : 'allow-scripts allow-forms allow-popups');
  const page = PRE(given ? 'parent.parent' : 'parent') + html; f.srcdoc = given ? `<!doctype html>${SHUT}<style>*{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="allow-scripts" srcdoc="${page.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe>` : page; holder.replaceChildren(f);
  let asking = false; const off = () => removeEventListener('message', hear), hear = async e => {
    if (!f.isConnected) return off(); const m = e.data, from = given ? f.contentWindow?.[0] : f.contentWindow; if (!from || e.source !== from || !m || typeof m.morgana !== 'number') return; const back = r => from.postMessage({ re: m.morgana, ...r }, '*');
    try {
      const a = Object.hasOwn(ACTIONS, m.action) ? ACTIONS[m.action] : null; if (!a || a.own) throw new No('There is no such action.');
      let needs; try { needs = a.may(m.input ?? {}, { k: room.as() }); } catch { needs = []; } const has = given ?? {}, lacks = needs.filter(([how, k]) => !has[how]?.includes(k)); if (needs.some(([, k]) => ['persona', 'proposal'].includes(k))) throw new No('An app can’t have that.');
      if (!given || lacks.length) {
        if (asking) return back({ no: 'Wait for the answer first.' }); if (room.about().you !== 'manage') throw new No('Someone who manages this space has to let this app in.'); asking = true;
        const words = [...new Set(lacks.map(([how, k]) => `${{ see: 'See', add: 'Add to', change: 'Change' }[how]} ${k === 'notice' ? 'your notices' : 'your ' + (KINDS[k] ?? k).toLowerCase()}`))], yes = await choose(`“${esc(f.title)}” would like to`, [['yes', 'check', esc(words.join(', ') || 'Know the name of this space')], ['no', 'x', 'No']], 'It will be cut off from the internet while it can. You can take it back from the page’s menu.'); asking = false; if (yes !== 'yes') return back({ no: 'The person said no.' });
        const j = how => [...new Set([...(has[how] ?? []), ...lacks.filter(x => x[0] === how).map(x => x[1])])]; room.as().install(prog, { sort: 'app', see: j('see'), add: j('add'), change: j('change') }); kv.set('let', { ...kv.get('let', {}), [id]: h }); if (!given) { off(); return run(holder, room, item); } given = room.about().programs[prog];
      }
      back({ ok: await act(m.action, m.input ?? {}, { ...caller(room, prog), name: f.title }) });
    } catch (x) { if (!(x instanceof No)) console.error(x); back({ no: x instanceof No ? x.message : 'That didn’t work.' }); }
  }; addEventListener('message', hear);
}
export const isIn = (room, id) => !!room.about().programs['page-' + id], shutOut = (room, id) => room.as().uninstall('page-' + id);

// ── what helpers asked for ──
export const asks = () => [...rooms.values()].filter(isReady).flatMap(r => { try { return r.as().find({ kind: 'proposal', limit: 100 }).filter(p => !p.f.answer).map(p => ({ r, p })); } catch { return []; } });
export async function answer(r, p, yes) { if (yes) await act(p.f.action, p.f.input, caller(r)); r.as().change(p.id, { answer: yes ? 'yes' : 'no' }); play(yes ? 'good' : 'tap'); say(yes ? 'Done' : 'Left as it was'); }
onChange((r, news) => { for (const p of (news ?? []).filter(i => i.kind === 'proposal')) notice({ id: 'ask-' + p.id, title: `${nameOf(p.by)} asks`, text: String(p.f.says ?? '').slice(0, 120), icon: 'people', open: ['asks'], acts: [['Look', () => { dismiss('ask-' + p.id); open('asks'); }], ['Later', () => {}]] }); });
/** The whole of what was asked, so nothing is agreed to unseen. */
const big = (k, v, p) => k !== 'data' ? `<div class="wait" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:40vh;overflow:auto;font-weight:450">${esc(typeof v === 'string' ? v : JSON.stringify(v, null, 1))}</div>` : /^image\/(png|jpeg|webp|gif)$/.test(p.f.input.type) ? `<img alt="The picture it wants to add" style="max-width:100%;max-height:50vh;border-radius:14px" src="data:${esc(p.f.input.type)};base64,${esc(String(v).replace(/^data:[^,]*,/, ''))}">` : `<div class="wait">A file of about ${Math.max(1, Math.round(String(v).length * .75 / 1000))} KB</div>`;
const whole = p => Object.entries(p.f.input ?? {}).flatMap(([k, v]) => v && typeof v === 'object' ? Object.entries(v) : [[k, v]]).filter(([k]) => k !== 'id').map(([k, v]) => `<div><small style="font-weight:650">${esc(k)}</small>${big(k, v, p)}</div>`).join('');
export const asksPage = () => plain('Asking first', v => { for (const { p } of asks()) dismiss('ask-' + p.id); v.html = () => { const l = asks(); return l.length ? l.map(({ r, p }) => `<div style="display:grid;gap:10px"><h3 class="big">${esc(nameOf(p.by))}</h3><p style="overflow-wrap:anywhere">${esc(p.f.says)}</p>${whole(p)}<small style="opacity:.75">In ${esc(nameIt(r))}, ${ago(p.at)}</small><div class="btns"><button class="btn" data-do="yes:${r.id}/${p.id}">Yes, do it</button><button class="btn line" data-do="no:${r.id}/${p.id}">No</button></div></div>`).join('') : '<div class="empty"><h3 class="big">Nothing to answer</h3><p>When a helper wants to change something you told it to ask about, it waits here.</p></div>'; }; const go = yes => async a => { const [r, id] = a.split('/'), room = rooms.get(r); await answer(room, room.as().get(id), yes); dismiss('ask-' + id); v.draw(true); }; Object.assign(v.acts, { yes: go(true), no: go(false) }); });

/** Every action there is, read from the same list that does them. */
const PARTS = { things: 'Things', spaces: 'Spaces', notices: 'Notices', apps: 'Apps', store: 'Store', media: 'Media', asks: 'Asking first' };
export const listPage = () => plain('What can be done', v => { v.html = () => `<p>Helpers and the small apps you make all use this list. The ones marked “only you” can never be done for you.</p>${Object.entries(PARTS).map(([p, n]) => `<div><h3 class="big">${n}</h3><div>${Object.entries(ACTIONS).filter(([k]) => k.startsWith(p + '.')).map(([k, a]) => `<div class="did"><b>${esc(k)}</b><span>${esc(a.says)}${a.own ? ' Only you.' : ''}</span></div>`).join('')}</div></div>`).join('')}`; });

// ── helpers: letting an AI in ──
const LEVELS = [['', 'Off'], ['see', 'See'], ['ask', 'Ask'], ['do', 'Do']], OFFER = ['note', 'task', 'message', 'media', 'page', 'master', 'song', 'order', 'news', 'mail', 'event'];
export const helpersPage = () => plain('AI helpers', v => {
  let list = null, room = home(), wrong = ''; const get = async () => { if (!room.shared) return; try { const r = await api('GET', `spaces/${room.id}/helpers`); if (r.no) wrong = r.no; else { list = r.ok; wrong = ''; } } catch { wrong = 'There is no connection right now.'; } v.dead || v.draw(true); };
  v.html = () => `<p>Let an AI you already use, such as Claude or ChatGPT, see and edit what is in one space. You choose what, and you can take it back any time.</p>${!account.id ? `<p class="wait">Helpers reach Morgana over the internet, so this needs an account. ${account.available ? 'Sign in from Settings.' : 'This copy of Morgana isn’t online yet.'}</p>` : `${rooms.size > 1 ? `<button class="chip" style="justify-self:start" data-do="space">${esc(nameIt(room))}</button>` : ''}${wrong ? `<p>${esc(wrong)}</p>` : ''}${list?.length ? `<ul class="rows">${list.map(h => row('people', esc(h.name), h.seen ? 'Last here ' + ago(h.seen) : 'Hasn’t come yet', icon('go'), 'one:' + h.id)).join('')}</ul>` : ''}<div class="btns"><button class="btn" data-do="new">${icon('plus')}Let one in</button></div>`}<ul class="rows">${row('find', 'See', 'It can read them')}${row('people', 'Ask', 'It can suggest a change. You say yes or no')}${row('check', 'Do', 'It can change them. You can undo it')}</ul><button class="chip" style="justify-self:start" data-do="all">Everything that can be done</button>`;
  Object.assign(v.acts, { all: listPage, space: async () => { const { place } = await import('./apps/where.js'), r = await place.pick(room); if (r) { room = r; list = null; v.draw(true); get(); } }, new: () => helper(room, null, get), one: id => helper(room, list.find(h => h.id === id), get) }); get();
});
function helper(room, h, done) {
  let name = h?.name ?? '', may = { ...(h?.may ?? { note: 'ask', task: 'do', message: 'see', media: 'see', page: 'ask' }) }, key = '';
  plain(h ? h.name : 'Let an AI in', v => {
    v.html = () => key ? `<p>${esc(name)} has a key. Copy it now: it is only shown this once.</p><label>Address<input readonly value="${esc(location.origin)}/mcp"></label><button class="btn" data-do="copyurl">Copy the address</button><label>Key<input readonly value="${esc(key)}"></label><button class="btn" data-do="copykey">Copy the key</button><p class="wait">In your AI app, add a custom connector with that address. Choose no sign in, then add a request header called <b>Authorization</b> with <b>Bearer</b>, a space, and the key.</p><p class="fine">Anyone with the key can do what you allowed. If it gets out, let the helper go and make a new one.</p>`
      : `${h ? '' : `<label>Which AI is it?<input data-in="name" value="${esc(name)}" placeholder="Claude" maxlength="40"></label>`}<div>${OFFER.map(k => `<div class="set" style="display:grid;grid-template-columns:minmax(0,1fr) 210px;padding:5px 0"><span>${KINDS[k]}</span><div class="segs">${LEVELS.filter(([l]) => l !== 'ask' || k !== 'news' && k !== 'mail' && k !== 'event').map(([l, n]) => `<button style="min-height:38px;font-size:14px" data-do="set:${k}/${l}" aria-pressed="${(may[k] ?? '') === l}">${n}</button>`).join('')}</div></div>`).join('')}<div class="set"><span>Send you notices</span><button class="sw" role="switch" aria-checked="${!!may.notice}" aria-label="Notices" data-do="notice"><i></i></button></div></div><div class="btns"><button class="btn" data-do="save">${h ? 'Save' : 'Make its key'}</button>${h ? '<button class="chip" data-do="undo">Undo its last change</button><button class="chip" data-do="go">Let it go</button>' : ''}</div>`;
    const call = async (m, p, b) => { const r = await api(m, p, b); if (r.no) throw new No(r.no); return r.ok; }, at = `spaces/${room.id}/helpers`;
    Object.assign(v.acts, { name: t => { name = t; }, set: a => { const [k, l] = a.split('/'); if (l) may[k] = l; else delete may[k]; v.draw(true); }, notice: () => { may.notice = may.notice ? undefined : 'do'; if (!may.notice) delete may.notice; v.draw(true); }, save: async () => { if (h) { await call('POST', `${at}/${h.id}`, { may }); say('Saved'); done(); return v.close(); } if (!name.trim()) return say('Which AI is it?', true); key = (await call('POST', at, { name, may })).key; play('good'); done(); v.draw(true); }, copyurl: () => copy(location.origin + '/mcp'), copykey: () => copy(key), undo: async () => { await call('POST', 'spaces/' + room.id, { do: 'undo', as: h.id }); say('Undone'); }, go: async () => { if (await choose(`Let ${esc(h.name)} go?`, [['yes', 'x', 'Yes. Its key stops working'], ['no', 'back', 'Keep it']]) !== 'yes') return; await call('DELETE', `${at}/${h.id}`); say(`${h.name} is out`); done(); v.close(); } });
  });
}
