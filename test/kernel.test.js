import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { CHECKS, print, speed, busy } from '../web/checks.js'; import { Kernel, No } from '../web/morgana.js';
const wasm = await WebAssembly.compile(readFileSync(new URL('../web/kernel.wasm', import.meta.url)));
for (const [name, run] of CHECKS) test(name, async t => t.diagnostic(await run(wasm)));
test('the same events give the same space', async t => { const a = await print(wasm), b = await print(wasm); assert.equal(a, b); t.diagnostic(a); });
test('forty random spaces survive a reload, and all their undos', async () => {
  for (let seed = 1; seed <= 40; seed++) { const kept = []; const k = await Kernel.start(wasm, { now: () => 1, keep: (s, x) => kept.push(x) }); const { who } = busy(k, 250, seed * 101), was = who[0].print();
    const k2 = await Kernel.start(wasm); k2.load('studio', kept); assert.equal(k2.as('tobi', 'studio').print(), was);
    for (const w of who) for (let i = 0; ; i++) { assert.ok(i < 400); try { w.undo(); } catch (e) { if (e.message === 'Nothing to undo.') break; throw e; } } } });
test('nonsense gets a sentence, not a crash', async () => {
  const k = await Kernel.start(wasm); k.open('t', 's', 'S'); for (const x of [{}, { do: 'fly' }, { do: 'put' }, { as: 't', space: 's', do: 'put', kind: '' }, { as: 't', space: 's', do: 'change', edits: [{ id: 9 }] }, { as: 't', space: 's', do: 'install', id: 't', program: { sort: 'app' } }, { as: 't', space: 's', do: 'invite', who: 't', role: 'look' }, { as: 't', space: 's', do: 'invite', who: 'a b', role: 'look' }, { do: 'load', space: 's', saved: { n: 'x' } }, { do: 'load', space: 's', log: [{ n: 5, at: 1, by: 't', turn: 'undo', of: 99, ops: [] }] }, { as: 't', space: 's', do: 'put', kind: 'note', f: { text: 'x'.repeat(200001) } }, [], 'é😀', null]) assert.throws(() => k.raw(x), No);
  const id = k.as('t', 's').put('note', { title: 'É😀 naïve ünïcode' }).id; assert.equal(k.as('t', 's').find('ünï')[0].id, id); });
test('speed with 50,000 items', async t => { const s = await speed(wasm); t.diagnostic(JSON.stringify(s)); assert.ok(s.find < 100); });
