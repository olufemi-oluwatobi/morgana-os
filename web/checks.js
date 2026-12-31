// The first stage's tests. They run the same in Node and on a phone. Each returns a line to show, or throws.
import { Kernel, No } from './morgana.js';
const is = (a, b, why) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${why}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
const no = (fn, why) => { try { fn(); } catch (e) { if (e instanceof No) return e.message; throw e; } throw new Error(why + ': it was allowed'); };
/** Made up, but the same every time. */
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const WORDS = 'mail bill proof printer song chorus drum bass video clip skin metal paper rain night market story rule focus peak zone letter invoice due studio rent book page drawing colour yellow field quiet morning deck stage light river garden kitchen bread coffee ticket flight music agent persona order wall media master store'.split(' ');
const make = async (wasm, o) => { let t = 1767200000000; return Kernel.start(wasm, { now: () => (t += 1000), ...o }); };

export function busy(k, n, seed = 7) {   // three people and an app, all changing things at random
  const r = dice(seed), pick = a => a[r() * a.length | 0], say = m => Array.from({ length: m }, () => pick(WORDS)).join(' ');
  const S = 'studio', tobi = k.as('tobi', S); k.open('tobi', S, 'Studio');
  tobi.invite('ada', 'change'); tobi.invite('kemi', 'manage'); tobi.install('madeus', { sort: 'app', see: ['song'], add: ['song'], change: ['song'] });
  const who = ['tobi', 'ada', 'kemi', 'madeus'].map(w => k.as(w, S)), base = tobi.print(); let steps = 0;
  while (steps < n) { const w = pick(who), song = w === who[3], roll = r(), kind = song ? 'song' : pick(['song', 'note', 'mail']); let out;
    try { if (roll < .4) out = w.put(kind, { title: say(3), text: say(9) });
      else { const l = w.find({ kind, limit: 40 }); if (!l.length) continue;
        out = roll < .85 ? w.change([pick(l).id, { [pick(['title', 'text', 'mood'])]: r() < .1 ? null : say(4) }]) : roll < .92 ? w.bin(pick(l).id) : roll < .97 ? w.undo() : w.redo(); }
    } catch (e) { if (e instanceof No) continue; throw e; }
    if (out.step) steps++; }
  return { who, base };
}

export const CHECKS = [
  ['Undo a thousand changes', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Mine'); const me = k.as('tobi', 's'), r = dice(3);
    const a = me.put('note', { title: 'First' }).id, start = me.print(); let n = 0;
    while (n < 1000) { const l = me.find({ limit: 30 }), x = l[r() * l.length | 0], out = r() < .4 || !x ? me.put('note', { title: 'n' + n }) : r() < .9 ? me.change([x.id, { title: 't' + n, mood: n % 7 }]) : x.id === a ? {} : me.bin(x.id); if (out.step) n++; }
    const end = me.print(); for (let i = 0; i < 1000; i++) me.undo(); is(me.print(), start, 'after undoing all'); for (let i = 0; i < 1000; i++) me.redo(); is(me.print(), end, 'after redoing all');
    return 'Back to the start, then forward to the end, exactly.'; }],
  ['Your undo leaves others alone', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Shared'); const t = k.as('tobi', 's'); t.invite('ada', 'change'); const a = k.as('ada', 's');
    const id = t.put('note', { title: 'Plan', text: 'one' }).id; t.change([id, { title: 'Plan A', text: 'two' }]); a.change([id, { text: 'three' }]);
    const u = t.undo(); is([t.get(id).f, u.left], [{ text: 'three', title: 'Plan' }, 1], 'undo'); a.undo(); is(t.get(id).f.text, 'two', "Ada's own undo");
    return 'Ada’s words stayed when Tobi took his back.'; }],
  ['Permission holds', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Mine'); const t = k.as('tobi', 's'); t.install('ife', { sort: 'persona', see: ['bill'], change: ['bill'], add: ['mail'] }); const ife = k.as('ife', 's');
    const m = t.put('mail', { title: 'Secret letter' }).id, b = t.put('bill', { title: 'Internet' }).id;
    is([ife.find('secret'), ife.get(m), ife.find({ kind: 'mail' })], [[], null, []], 'looking for mail');
    is(no(() => ife.change([m, { title: 'x' }]), 'changing hidden mail'), no(() => ife.change(['nope', { title: 'x' }]), 'changing nothing'), 'hidden and missing must sound the same');
    no(() => ife.change([b, { title: 'ok' }], [m, { title: 'x' }]), 'a mixed change'); is(t.get(b).f.title, 'Internet', 'half a change');
    let heard = []; ife.watch('*', ids => heard.push(...ids)); t.change([m, { title: 'Still secret' }]); t.change([b, { due: 'Friday' }]); is(heard, [b], 'news');
    for (const f of [() => ife.invite('eve', 'manage'), () => ife.install('eve', { sort: 'app', see: ['*'] }), () => ife.uninstall('ife'), () => ife.put('bill', {}), () => k.as('eve', 's').find(), () => k.as('eve', 's').print()]) no(f, String(f));
    t.invite('ada', 'look'); const a = k.as('ada', 's'); is(a.find('secret').length, 1, 'Ada can look'); for (const f of [() => a.put('note', {}), () => a.change([b, { title: 'x' }]), () => a.bin(b), () => a.invite('ada', 'manage')]) no(f, String(f));
    return 'Hidden things look exactly like missing things.'; }],
  ['Spaces stay apart', async wasm => {
    const k = await make(wasm); k.open('tobi', 'home', 'Home'); k.open('tobi', 'band', 'The band'); const home = k.as('tobi', 'home'), band = k.as('tobi', 'band'); band.invite('ada', 'change');
    home.put('note', { title: 'Private rain' }); const s = band.put('note', { title: 'Loud rain' }).id;
    is([k.as('tobi', '').find('rain').length, k.as('ada', '').find('rain').map(i => i.f.title)], [2, ['Loud rain']], 'searching everywhere');
    no(() => k.as('ada', 'home').find(), 'Ada at home'); const ada = k.as('ada', 'band'); ada.change([s, { title: 'Louder' }]); band.remove('ada'); no(() => ada.undo(), 'undo after leaving'); no(() => band.remove('tobi'), 'the last manager leaving');
    band.invite('kemi', 'manage'); k.as('kemi', 'band').install('bot', { sort: 'app', see: ['*'], change: ['*'] }); const bot = k.as('bot', 'band'); is(bot.find('louder').length, 1, 'the bot works'); band.invite('kemi', 'look'); no(() => bot.change([s, { title: 'x' }]), 'a bot with more power than its owner');
    band.install('app', { sort: 'app', see: ['*'], add: ['*'], change: ['*'] }); band.invite('ada', 'look'); const mine = k.as('app@tobi', 'band'), hers = k.as('app@ada', 'band');
    mine.change([s, { title: 'By app' }]); is(hers.find('app').length, 1, 'Ada looking through the app'); no(() => hers.change([s, { title: 'x' }]), 'Ada using the app to do more than she may'); no(() => k.as('app@eve', 'band').find(), 'a stranger using the app'); no(() => k.as('tobi@ada', 'band').find(), 'a person dressed as a program'); no(() => band.invite('a@b', 'look'), 'a name with an @');
    band.remove('kemi'); no(() => bot.find(), 'a bot whose owner left'); return 'Leave a space and your programs leave too.'; }],
  ['Externals don’t repeat or overwrite', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Mine'); const t = k.as('tobi', 's'); t.install('gmail', { sort: 'external', add: ['mail'] }); const g = k.as('gmail', 's');
    const id = g.put('mail', { title: 'Proof', text: 'v1' }, 'm1').id; is(g.put('mail', { title: 'Proof', text: 'v1' }, 'm1').same, true, 'the same mail twice'); is([t.find().length, t.get(id).outside], [1, true], 'one item, marked outside');
    t.change([id, { title: 'My name for it' }]); g.put('mail', { title: 'Proof 2', text: 'v2' }, 'm1'); is(t.get(id).f, { text: 'v2', title: 'My name for it' }, 'an update over your edit');
    const p = g.pour('mail', [{ f: { title: 'A' }, source: 'a' }, { f: { title: 'Proof 2', text: 'v2' }, source: 'm1' }, { f: { title: 'B' }, source: 'b' }, { f: { title: 'A' }, source: 'a' }]); is([p.fresh, p.ids.length, t.find().length, g.pour('mail', [{ f: { title: 'B' }, source: 'b' }]).same], [2, 3, 3, true], 'many at once, some twice');
    is(g.find(), [], 'an external reading'); no(() => g.change([id, { text: 'x' }]), 'an external changing'); return 'One mail, one item, and your edit stayed.'; }],
  ['Breaks, then carries on', async wasm => {
    const kept = []; const k = await make(wasm, { keep: (s, step) => kept.push(JSON.stringify(step)) }); const { who } = busy(k, 400); const was = who[0].print();
    k.restart(); no(() => who[0].find(), 'an empty kernel'); k.load('studio', kept.map(s => JSON.parse(s))); is(who[0].print(), was, 'after a restart'); who[0].undo(); who[0].redo(); is(who[0].print(), was, 'undo still works');
    no(() => k.load('studio', [JSON.parse(kept[1])]), 'a log with a hole'); is(who[0].print(), was, 'after a bad log');
    const saved = [...k.save('studio')], more = kept.length; who[1].put('note', { title: 'é “quoted” 😀', n: 1.5, deep: { a: [1, null, 'x'] } }); const now = who[0].print(); k.restart(); k.load('studio', kept.slice(more).map(s => JSON.parse(s)), saved); is(who[0].print(), now, 'from a saved copy'); who[1].undo(); is(who[0].print(), was, 'undo after a saved copy'); return `${kept.length} steps read back, nothing lost.`; }],
  ['A phone names its own things', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Mine'); const t = k.as('tobi', 's'); is(t.put('note', { title: 'x' }, undefined, 'p7abc').id, 'p7abc', 'the name it asked for'); no(() => t.put('note', { title: 'y' }, undefined, 'p7abc'), 'the same name twice'); no(() => t.put('note', {}, undefined, 'a b'), 'a bad name'); t.undo(); no(() => t.put('note', {}, undefined, 'p7abc'), 'the name of a thing in the bin'); return 'No name is ever used twice.'; }],
  ['A second device keeps up', async wasm => {
    const steps = [], a = await make(wasm, { keep: (s, step) => steps.push(step) }), b = await make(wasm, { device: 'b' }), heard = []; a.open('tobi', 's', 'Song'); const t = a.as('tobi', 's'); t.install('madeus', { sort: 'app', see: ['song'] }); t.put('mail', { title: 'x' });
    b.load('s', steps.splice(0)); b.as('madeus@tobi', 's').watch('*', ids => heard.push(ids.length)); t.pour('song', [{ f: { title: 'One' } }, { f: { title: 'Two' } }]); t.put('mail', { title: 'y' }); t.undo(); b.follow('s', steps.splice(0));
    is([b.as('tobi', 's').print() === t.print(), heard], [true, [2]], 'the copy'); return 'Same space on both, and only the songs were news.'; }],
  ['Two that never meet', async wasm => {
    const k = await make(wasm); k.open('tobi', 's', 'Song'); const t = k.as('tobi', 's'); const song = { see: ['song'], change: ['song'] }; t.install('madeus', { sort: 'app', ...song }); t.install('agent', { sort: 'persona', ...song });
    const id = t.put('song', { title: 'Night sketch', text: 'Am F C G' }).id, played = [], m = k.as('madeus', 's'), a = k.as('agent', 's'); m.watch('song', ([i]) => played.push(m.get(i).f.text));
    a.change([id, { text: 'Am F C G\nStrings in the chorus' }]); a.undo(); t.uninstall('agent'); t.change([id, { text: 'Am F C G\nDrums' }]); is(played, ['Am F C G\nStrings in the chorus', 'Am F C G', 'Am F C G\nDrums'], 'what Madeus heard');
    let turns = 0; t.install('echo', { sort: 'app', ...song }); const e = k.as('echo', 's'); e.watch('song', ([i]) => e.change([i, { n: ++turns }])); m.watch('song', ([i]) => m.change([i, { n: -++turns }]));
    let stopped = false; try { t.change([id, { text: 'loop' }]); } catch (x) { stopped = /kept answering/.test(x.message); } is(stopped, true, 'an endless argument'); return 'The agent wrote, Madeus heard. Neither knew the other.'; }],
];
/** The same 1,000 events must give this number everywhere. */
export async function print(wasm) { const k = await make(wasm); const { who } = busy(k, 1000); return who[0].print(); }

export async function speed(wasm, n = 50000) {
  const k = await make(wasm), r = dice(11), t0 = performance.now(), say = m => Array.from({ length: m }, () => WORDS[r() * WORDS.length | 0] + (r() < .35 ? r() * 900 | 0 : '')).join(' '), log = [{ n: 1, at: 1, by: 'tobi', turn: 'do', ops: [{ op: 'name', now: 'Big' }, { op: 'member', who: 'tobi', now: 'manage' }] }];
  for (let i = 0; i < n; i += 500) log.push({ n: log.length + 1, at: i, by: 'tobi', turn: 'do', ops: Array.from({ length: Math.min(500, n - i) }, (_, j) => ({ op: 'add', item: { id: 'a' + (i + j), kind: ['mail', 'song', 'note', 'clip'][j & 3], by: 'tobi', at: i + j, f: { title: say(6), text: say(30) } } })) });
  k.load('big', log); const pages = [...k.save('big')]; k.restart(); const t1 = performance.now(); k.load('big', [], pages); const load = performance.now() - t1, me = k.as('tobi', 'big'), time = (f, m) => { const a = []; for (let i = 0; i < m; i++) { const s = performance.now(); f(i); a.push(performance.now() - s); } return a.sort((x, y) => x - y); };
  const Q = ['bil', 'printer pro', 'due inv', 'metal', 'rain nig', 'stud', 'zebra', 'market868 rain'], q = time(i => me.find(Q[i % Q.length]), 40), w = time(i => me.change(['a' + i * 37, { title: 'new ' + i }]), 400), u = time(() => me.undo(), 400);
  return { items: n, load, find: q[20], findWorst: q.at(-1), change: w[200], undo: u[200], memory: k.memory };
}
