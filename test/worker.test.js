import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { world, until, mail, FEED, SITE } from './world.js'; import { Kernel } from '../web/morgana.js';
const w = await world(); test.after(() => w.mf.dispose());
const tobi = await w.join('user_tobi', 'Tobi'), ada = await w.join('user_ada', 'ada');

test('only someone Clerk knows gets in', async () => {
  assert.equal((await w.call(null, 'GET', 'me')).status, 401); assert.equal((await w.call(null, 'GET', 'me', null, 'a.b.c')).status, 401);
  for (const bad of [{ iss: 'https://evil.test' }, { exp: 1 }, { azp: 'https://evil.test' }]) assert.equal((await w.call(null, 'GET', 'me', null, await w.token('user_tobi', bad))).status, 401);
  const t = (await w.token('user_eve')).split('.'), forged = [t[0], Buffer.from(JSON.stringify({ iss: 'https://clerk.test', sub: 'user_tobi', exp: 9e9 })).toString('base64url'), t[2]].join('.'); assert.equal((await w.call(null, 'GET', 'me', null, forged)).status, 401);
});
test('a Morgana ID is one person’s', async () => {
  assert.equal(tobi.id && (await tobi.call('GET', 'me')).ok.id, 'tobi'); assert.match((await w.call('user_eve', 'POST', 'me', { id: 'TOBI' })).no, /taken/); assert.match((await tobi.call('POST', 'me', { id: 'other' })).no, /already tobi/);
  for (const id of ['', 'ab', '1abc', 'a@b', 'admin', 'x'.repeat(21)]) assert.ok((await w.call('user_eve', 'POST', 'me', { id })).no, id); assert.equal((await w.call('user_eve', 'POST', 'spaces', { name: 'x' })).status, 403);
});
test('a space is shared by Morgana ID, and only by it', async () => {
  const s = (await tobi.call('POST', 'spaces', { name: 'The band' })).ok.id, note = (await tobi.ask(s, { do: 'put', kind: 'note', f: { title: 'Loud rain' } })).ok.id;
  assert.match((await ada.ask(s, { do: 'find' })).no, /not in that space/); assert.match((await ada.call('GET', 'spaces/' + s)).no, /not in/); assert.equal((await ada.live(s)).status, 403);
  assert.match((await tobi.ask(s, { do: 'invite', who: 'nobody', role: 'change' })).no, /Nobody has/); assert.ok((await tobi.ask(s, { do: 'invite', who: 'Ada', role: 'change' })).ok);
  assert.deepEqual((await ada.call('GET', 'me')).ok.spaces.map(x => x.name), ['Home', 'The band']); assert.equal((await ada.find(s))[0].f.title, 'Loud rain');
  for (const [a, why] of [[{ do: 'find', as: 'tobi' }, /only act as yourself/], [{ do: 'find', as: 'app@tobi' }, /only act as yourself/], [{ do: 'load', log: [] }, /can’t be asked/], [{ do: 'follow', log: [] }, /can’t be asked/], [{ do: 'close' }, /can’t be asked/], [{ do: 'invite', who: 'ada', role: 'manage' }, /can't add people/]]) assert.match((await ada.ask(s, a)).no, why);
  await ada.ask(s, { do: 'change', edits: [{ id: note, set: { title: 'Louder' } }], space: tobi.home, at: 5 }); assert.equal((await tobi.find(s))[0].f.title, 'Louder'); await ada.ask(s, { do: 'undo' }); assert.equal((await tobi.find(s))[0].f.title, 'Loud rain');
});
test('live: everyone hears, a phone can catch up, and leaving closes the door', async () => {
  const s = (await tobi.call('POST', 'spaces', { name: 'Live' })).ok.id; await tobi.ask(s, { do: 'invite', who: 'ada', role: 'change' });
  const T = await tobi.live(s), A = await ada.live(s), phone = await Kernel.start(readFileSync(new URL('../web/kernel.wasm', import.meta.url)), { device: 'p' });
  A.send({ re: 1, since: 0 }); const c = (await until(() => A.got.find(m => m.re === 1))).ok; phone.load(s, c.steps, c.pages); const mine = phone.as('ada', s);
  T.send({ re: 'x', ask: { do: 'put', kind: 'song', f: { title: 'Night sketch' } } }); const step = (await until(() => A.got.find(m => m.steps))).steps; phone.follow(s, step); assert.equal(mine.find('sketch').length, 1); assert.ok((await until(() => T.got.find(m => m.re === 'x'))).ok.id);
  for (let i = 0; i < 3; i++) await tobi.ask(s, { do: 'put', kind: 'note', f: { title: 'n' + i } }); const late = (await ada.call('GET', `spaces/${s}?since=${mine.about().steps}`)).ok; assert.equal(late.steps.length, 3); phone.follow(s, late.steps); assert.equal(mine.find({ kind: 'note' }).length, 3);
  A.send({ re: 2, ask: { do: 'load' } }); assert.match((await until(() => A.got.find(m => m.re === 2))).no, /can’t be asked/);
  await tobi.ask(s, { do: 'remove', who: 'ada' }); assert.equal((await until(() => A.got.find(m => m.closed))).closed, 4403); assert.ok(!(await ada.call('GET', 'me')).ok.spaces.some(x => x.id === s));
});
test('a long log comes back from its copy', async () => {
  const s = (await tobi.call('POST', 'spaces', { name: 'Long' })).ok.id, L = await tobi.live(s); for (let i = 0; i < 650; i++) L.send({ re: i, ask: { do: 'put', kind: 'note', f: { title: 'Note ' + i } } }); await until(() => L.got.find(m => m.re === 649));
  const all = (await tobi.call('GET', 'spaces/' + s)).ok; assert.equal(all.pages.length, 2); const phone = await Kernel.start(readFileSync(new URL('../web/kernel.wasm', import.meta.url))); phone.load(s, all.steps, all.pages); assert.equal(phone.as('tobi', s).find({ limit: 500 }).length, 500);
});
test('Gmail, from connecting to an item, and each mail once', async () => {
  const go = await tobi.call('POST', 'doors/gmail/connect', { space: tobi.home }); assert.match(go.ok.go, /^https:\/\/connect/); assert.equal(w.out.link.user_id, 'mg_user_tobi'); assert.equal(w.out.link.callback_url, SITE + '/?connected=gmail');
  assert.match((await ada.call('POST', 'doors/gmail/connect', { space: tobi.home })).no, /not in that space/);
  w.out.accounts = [{ id: 'ca_1', status: 'INITIATED', user_id: 'mg_user_tobi' }]; assert.deepEqual((await tobi.call('POST', 'doors/gmail/connected')).ok, { added: 0, waiting: true });
  w.out.mail = [mail(1, 'Printer &amp; proof', 'The proof is <b>ready</b>'), mail(2, 'Sent one', 'x', { labelIds: ['SENT'] })]; w.out.accounts = [{ id: 'ca_1', status: 'ACTIVE', user_id: 'mg_user_tobi' }, { id: 'ca_9', status: 'ACTIVE', user_id: 'mg_user_eve' }];
  assert.equal((await tobi.call('POST', 'doors/gmail/connected')).ok.added, 1); const [m] = await until(async () => { const l = await tobi.find(tobi.home, { kind: 'mail' }); return l.length && l; }, 'no mail came');
  assert.deepEqual([m.f.title, m.f.from, m.f.address, m.f.text, m.f.files, m.f.account, m.outside, m.by], ['Printer & proof', 'Kemi Ade', 'kemi@mail.test', 'The proof is ready', ['proof.pdf'], 'tobi@mail.test', true, 'gmail.tobi']);
  const [a] = (await tobi.call('GET', 'doors')).ok.accounts; assert.deepEqual([a.label, a.told, a.trouble], ['tobi@mail.test', true, '']); assert.deepEqual(w.out.watches, ['ca_1']);
});
test('news is believed only when signed, and only once', async () => {
  const before = w.out.calls.length, d = { message_id: 'm7', sender: 'Ada <ada@mail.test>', subject: 'Come over', message_text: 'Now?', message_timestamp: '2026-12-31T20:00:00Z', label_ids: ['INBOX'] }, count = async () => (await tobi.find(tobi.home, { kind: 'mail' })).length;
  assert.equal(await w.news('ca_1', 'mg_user_tobi', d, { secret: 'wrong' }), 401); assert.equal(await w.news('ca_1', 'mg_user_tobi', d, { at: 1000 }), 401); assert.equal(await count(), 1);
  for (let i = 0; i < 2; i++) assert.equal(await w.news('ca_1', 'mg_user_tobi', d, { id: 'same' }), 200); assert.equal(await count(), 2); assert.equal(w.out.calls.length, before, 'news should cost no calls');
  await w.news('ca_1', 'mg_user_ada', d); assert.equal((await ada.find(ada.home, { kind: 'mail' })).length, 0, 'news for the wrong person');
  await tobi.ask(tobi.home, { do: 'change', edits: [{ id: (await tobi.find(tobi.home, { words: 'come' }))[0].id, set: { title: 'Ada’s party' } }] }); await w.news('ca_1', 'mg_user_tobi', { ...d, subject: 'Come over!' }); assert.equal((await tobi.find(tobi.home, { words: 'party' })).length, 1, 'your own name for it stays');
  await w.news('ca_1', 'mg_user_tobi', {}, { type: 'composio.connected_account.expired' }); assert.match((await tobi.call('GET', 'doors')).ok.accounts[0].trouble, /sign in again/);
});
test('a feed needs nothing but its address', async () => {
  w.out.feed = `<?xml version="1.0"?><rss><channel><title>Design &amp; such</title><item><title><![CDATA[A <i>new</i> font]]></title><link>/one</link><guid>1</guid><description>&lt;p&gt;It is &amp;amp; wide&lt;/p&gt;</description><pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad link</title><link>javascript:alert(1)</link><guid>2</guid></item></channel></rss>`;
  for (const [x, why] of [['nope', /not a web/], ['http://news.test/feed.xml', /https/]]) assert.match((await ada.call('POST', 'doors/feed', { address: x, space: ada.home })).no, why); assert.match((await ada.call('POST', 'doors/feed', { address: FEED, space: tobi.home })).no, /not in/);
  assert.equal((await ada.call('POST', 'doors/feed', { address: FEED, space: ada.home })).ok.label, 'Design & such'); const l = await until(async () => { const l = await ada.find(ada.home, { kind: 'news' }); return l.length === 2 && l; });
  const one = l.find(i => i.f.link); assert.deepEqual([one.f.title, one.f.link, one.f.text], ['A new font', 'https://news.test/one', 'It is & wide']); assert.equal(l.find(i => i !== one).f.link, undefined);
});
test('leaving Gmail stops everything', async () => {
  assert.match((await ada.call('DELETE', 'accounts/ca_1')).no, /nothing there/); assert.ok((await tobi.call('DELETE', 'accounts/ca_1')).ok); assert.ok(w.out.calls.includes('DELETE /connected_accounts/ca_1') && w.out.calls.includes('DELETE /trigger_instances/manage/ti_1')); assert.equal((await tobi.call('GET', 'doors')).ok.accounts.length, 0);
});
test('Composio down, or its news already spoken for', async () => {
  const x = await world({ taken: { webhook_url: 'https://kawarimi.test/hook', secret: 'theirs' } }); try { const k = await x.join('user_kemi', 'kemi'); x.out.accounts = [{ id: 'ca_k', status: 'ACTIVE', user_id: 'mg_user_kemi' }]; x.out.mail = [mail(1, 'Hi')];
    x.out.down = true; assert.match((await k.call('POST', 'doors/gmail/connected')).no, /503/); x.out.down = false; assert.equal((await k.call('POST', 'doors/gmail/connected')).ok.added, 1); await until(async () => (await k.find(k.home, { kind: 'mail' })).length); assert.equal((await k.call('GET', 'doors')).ok.accounts[0].told, false); assert.equal(x.out.hook.webhook_url, 'https://kawarimi.test/hook'); } finally { await x.mf.dispose(); }
});
test('switched off and on again, nothing is lost', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs'), persist = mkdtempSync('/tmp/morgana-'); let x = await world({ persist });
  try {
    let t = await x.join('user_tobi', 'tobi'); const L = await t.live(t.home); for (let i = 0; i < 320; i++) L.send({ re: i, ask: { do: 'put', kind: 'note', f: { title: 'Note ' + i } } }); await until(() => L.got.find(m => m.re === 319)); x.out.feed = '<rss><channel><title>F</title><item><title>One</title><guid>1</guid></item></channel></rss>'; await t.call('POST', 'doors/feed', { address: FEED, space: t.home }); await until(async () => (await t.find(t.home, { kind: 'news' })).length);
    const was = (await t.ask(t.home, { do: 'about' })).ok; await x.mf.dispose(); x = await world({ persist }); t = await x.join('user_tobi', 'tobi');
    assert.deepEqual((await t.ask(t.home, { do: 'about' })).ok, was); assert.equal((await t.find(t.home, { words: 'note 319' })).length, 1); assert.ok((await t.ask(t.home, { do: 'undo' })).ok); assert.equal((await t.find(t.home, { words: 'note 319' })).length, 0); assert.equal((await t.call('GET', 'doors')).ok.accounts.length, 1);
  } finally { await x.mf.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
