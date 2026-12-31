// How a persona answers. No model: she looks things up, and does small jobs, with only what she was given. The same code
// runs on the phone and in the space on the server, so she says the same thing in both.
/** @typedef {{ name: string, hears: 'mention'|'always', dna?: string[], lines?: {when: string, say: string}[] }} Persona */
const pick = (a, seed) => a[[...String(seed)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % a.length], DAY = 864e5;
const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1), title = i => i.f.title || String(i.f.text ?? '').slice(0, 60);
export const NAMES = { task: 'tasks', note: 'notes', song: 'songs', news: 'the World Field', mail: 'mail', score: 'game scores', media: 'recordings and pictures', event: 'your calendar', message: 'messages here' };

/** "tomorrow at 6", "in 10 minutes", "friday". Returns the time, and the words without it. */
export function when(text, now, zone = 0) {
  const local = new Date(now - zone * 6e4), at = (d, h, m = 0) => Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d, h, m) + zone * 6e4; let rest = text, day = null, hour = null, min = 0, m, exact = null;
  const cut = r => { rest = rest.replace(r, ' '); };
  if ((m = /\bin (\d+|an?|half an) (minute|min|hour|day|week)s?\b/i.exec(rest))) { const n = /half/i.test(m[1]) ? .5 : /^an?$/i.test(m[1]) ? 1 : +m[1]; exact = now + n * { minute: 6e4, min: 6e4, hour: 36e5, day: DAY, week: 7 * DAY }[m[2].toLowerCase()]; cut(m[0]); }
  if ((m = /\b(today|tonight|tomorrow)\b/i.exec(rest))) { day = /tomorrow/i.test(m[1]) ? 1 : 0; if (/tonight/i.test(m[1])) hour = 20; cut(m[0]); }
  else if ((m = /\b(?:on |next )?(sun|mon|tues|wednes|thurs|fri|satur)day\b/i.exec(rest))) { const d = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'].indexOf(m[1].toLowerCase()); day = (d - local.getUTCDay() + 7) % 7 || 7; cut(m[0]); }
  if ((m = /\b(?:at |by )(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?\b/i.exec(rest) ?? /\b(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)\b/i.exec(rest)) && +m[1] < 25) { hour = +m[1] % 24; min = +(m[2] ?? 0); if (/pm/i.test(m[3] ?? '') && hour < 12) hour += 12; if (/am/i.test(m[3] ?? '') && hour === 12) hour = 0; if (!m[3] && hour > 0 && hour < 8) hour += 12; cut(m[0]); }
  if (exact === null && (day !== null || hour !== null)) { exact = at(day ?? 0, hour ?? 9, min); if (exact <= now && day === null) exact += DAY; if (exact <= now && day === 0) exact = now + 36e5; }
  return { at: exact, rest: rest.replace(/\s+/g, ' ').trim() };
}
const soon = (t, now, zone) => { const d = Math.floor((t - zone * 6e4) / DAY) - Math.floor((now - zone * 6e4) / DAY), x = new Date(t - zone * 6e4), h = x.getUTCHours(), c = `${h % 12 || 12}${x.getUTCMinutes() ? ':' + String(x.getUTCMinutes()).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; return d < 0 ? 'late' : d === 0 ? 'today at ' + c : d === 1 ? 'tomorrow at ' + c : d < 7 ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getUTCDay()] + ' at ' + c : x.toUTCString().slice(5, 11); };

/** Is this message for her? In a channel of her own she answers everything. Elsewhere, only when she is named. */
export const heard = (p, text) => p.hears === 'always' || new RegExp(`(^|[^\\w])@?${p.name.replace(/[^\w ]/g, '')}\\b`, 'i').test(text);

/** @returns {{ text: string, did?: {kind: string, id?: string} }} */
export function answer(p, me, message, { now, zone = 0, from = '' }) {
  const her = `@?\\b${p.name.replace(/[^\w ]/g, '')}\\b[,:]?`, after = message.split(new RegExp(her, 'i')).slice(1).join(' ').trim(),
    // “Hi Ada. Foreman, remind us to…”: what follows her name is for her. “What is due, Ife?”: all of it is
    said = (/\w+\W+\w/.test(after) ? after : message.replace(new RegExp(her, 'ig'), ' ')).replace(/\s+/g, ' ').trim(), t = said.toLowerCase(), brief = p.dna?.includes('brief'), fun = p.dna?.includes('funny'), sure = k => { try { me.find({ kind: k, limit: 1 }); return me.sees(k); } catch { return false; } };
  for (const l of p.lines ?? []) if (l.when && t.includes(l.when.toLowerCase())) return { text: l.say };
  const cant = k => ({ text: `I can’t see ${NAMES[k] ?? k} here.` + (brief ? '' : ' Someone who manages this space can change that.') });
  let m;
  if (!t || /^(hi|hey|hello|yo|morning|good (morning|evening|afternoon)|sup|how far)\b/.test(t)) return { text: pick([`Hi${from ? ' ' + from : ''}.`, `Hello${from ? ' ' + from : ''}. What do you need?`, 'I am here.'], message + now % 7) };
  if (/\b(thanks|thank you|cheers|nice one)\b/.test(t)) return { text: pick(['Any time.', 'Of course.', fun ? 'I accept tips in compliments.' : 'Glad to help.'], message) };
  if (/\bwho are you|what can you (do|see)|help\b/.test(t)) { const s = Object.keys(NAMES).filter(k => k !== 'message' && sure(k)).map(k => NAMES[k]); return { text: `I am ${p.name}. ${s.length ? `I can see ${list(s)}.` : 'I can only see what is said here.'} Try “what is due”, “find …”, “add a task …” or “remind me to … at 6”.` }; }
  if ((m = /^(?:please )?(?:remind (?:me|us)(?: to)?|add (?:a )?task(?: to)?:?|todo:?|note that i (?:must|should|have to))\s+(.+)/i.exec(said))) {
    if (!me.adds('task')) return { text: 'I can’t add tasks here.' };
    const w = when(m[1], now, zone), name = w.rest.replace(/^to /i, '').replace(/[.!]+$/, '') || 'Something', r = me.put('task', { title: name[0].toUpperCase() + name.slice(1), ...(w.at && { due: w.at }) });
    return { text: `Added: ${name}${w.at ? ', ' + soon(w.at, now, zone) : ''}.`, did: { kind: 'task', id: r.id } };
  }
  if ((m = /^(?:please )?(?:make|take|write|add) (?:a )?note:?\s+(.+)/i.exec(said))) { if (!me.adds('note')) return { text: 'I can’t write notes here.' }; const r = me.put('note', { title: m[1].slice(0, 80), text: m[1] }); return { text: 'Written down.', did: { kind: 'note', id: r.id } }; }
  if (/\b(due|tasks?|to ?do|what('s| is) next|today)\b/.test(t)) { if (!sure('task')) return cant('task'); const l = me.find({ kind: 'task', limit: 100 }).filter(i => !i.f.done).sort((a, b) => (a.f.due ?? 9e15) - (b.f.due ?? 9e15)); if (!l.length) return { text: fun ? 'Nothing. Suspicious, but nothing.' : 'Nothing is waiting.' }; return { text: l.slice(0, 4).map(i => title(i) + (i.f.due ? ', ' + soon(i.f.due, now, zone) : '')).join('\n') + (l.length > 4 ? `\nand ${l.length - 4} more` : '') }; }
  if (/\b(came in|news|new today|field|mail)\b/.test(t)) { const k = /mail/.test(t) ? 'mail' : 'news'; if (!sure(k)) return cant(k); const l = me.find({ kind: k, limit: 3 }); return { text: l.length ? l.map(title).join('\n') : 'Nothing new.' }; }
  if (/\b(score|record|best|winning)\b/.test(t)) { if (!sure('score')) return cant('score'); const l = me.find({ kind: 'score', limit: 60 }), best = {}; for (const i of l) if (!(best[i.f.game]?.n >= i.f.n)) best[i.f.game] = i.f; return { text: Object.keys(best).length ? Object.entries(best).map(([g, s]) => `${g}: ${s.n}`).join('\n') : 'No games played yet.' }; }
  if ((m = /\b(?:flip|toss) a coin\b/.exec(t))) return { text: pick(['Heads.', 'Tails.'], now) };
  if ((m = /^(?:what(?:'s| is)\s+)?([\d\s.+*/x×÷()-]{3,40})\??$/.exec(t)) && /\d\s*[-+*/x×÷]\s*\d/.test(m[1])) { const v = sum(m[1]); if (v !== null) return { text: String(+v.toFixed(8)) }; }
  m = /^(?:please )?(?:find|search(?: for)?|look for|where is|show me)\s+(?:my |the )?(.+?)\??$/i.exec(said); const w = m?.[1] ?? said.replace(/[?!.]/g, ''), l = me.find({ words: w, limit: 12 }).filter(i => i.kind !== 'message' && i.kind !== 'channel').slice(0, 4);
  if (l.length) return { text: l.map(i => `${title(i)} (${i.kind})`).join('\n'), did: { kind: l[0].kind, id: l[0].id } };
  return { text: m ? `I found nothing for “${w}”.` : pick([`I don’t know that yet.${brief ? '' : ' Ask me “what can you do”.'}`, fun ? 'That went over my head, and I am mostly head.' : 'I am not sure what you mean.'], message) };
}
/** Adding up, without running anyone's words as code. */
export function sum(s) {
  const t = s.replace(/[x×]/g, '*').replace(/÷/g, '/').match(/\d+(?:\.\d+)?|[-+*/()]/g) ?? []; let i = 0;
  const atom = () => { const x = t[i++]; if (x === '(') { const v = expr(); if (t[i++] !== ')') throw 0; return v; } if (x === '-') return -atom(); if (x === undefined || !/^\d/.test(x)) throw 0; return +x; }, term = () => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; }, expr = () => { let v = term(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + term() : v - term(); return v; };
  try { const v = expr(); return i === t.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
/** Lets every persona in a space answer one message. `k` is the kernel. Personas never answer each other, so nothing loops. */
export function respond(k, space, owner, id, o) {
  const all = k.as(owner, space), msg = all.get(id), about = all.about(); if (!msg || msg.kind !== 'message' || about.programs[msg.by]?.sort === 'persona') return [];
  const out = [];
  for (const it of all.find({ kind: 'persona', limit: 30 })) {
    const pid = it.f.program, prog = about.programs[pid], ch = msg.f.channel; if (prog?.sort !== 'persona' || !prog.see?.includes('message') || (it.f.channels?.length && !it.f.channels.includes(ch))) continue;
    const p = { name: it.f.name, dna: it.f.dna ?? [], lines: it.f.lines ?? [], hears: ch && it.f.home === ch ? 'always' : 'mention' }; if (!heard(p, msg.f.text ?? '')) continue;
    const me = k.as(pid, space); me.sees = x => prog.see.includes(x) || prog.see.includes('*'); me.adds = x => !!(prog.add?.includes(x) || prog.add?.includes('*'));
    const a = answer(p, me, msg.f.text ?? '', { from: msg.by, ...o }); out.push(me.put('message', { channel: ch, text: a.text, ...(a.did && { about: a.did }) }));
  }
  return out;
}
