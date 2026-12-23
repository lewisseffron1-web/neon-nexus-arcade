'use strict';
const test = require('node:test'), assert = require('node:assert');
const { user, call, member, party, until, sleep, store } = require('./helper');

test('you must be signed in', async () => {
  assert.equal((await call(null, '/api/party/create', {})).status, 401);
  assert.equal((await call(null, '/api/party/join', { code: 'ABCDE' })).status, 401);
});

test('coming back after a refresh keeps your seat, points and id', async () => {
  const [a, b] = await party(2);
  b.close(); await until(() => a.party.members.find(m => m.name === 'Ben').online === false);
  const again = await member(await user('Ben'), a.code);
  assert.equal(again.id, b.id);
  await until(() => a.party.members.every(m => m.online));
  assert.equal(a.party.members.length, 2);
});

test('a full or locked party turns people away, and a kicked player can’t return', async () => {
  const ps = await party(8);
  assert.equal((await call(await user('Ivy'), '/api/party/join', { code: ps[0].code })).status, 409);
  assert.equal(new Set(ps[0].party.members.map(m => m.color)).size, 8);
  assert.equal((await ps[1].act('kick', { id: ps[2].id })).status, 403);
  await ps[0].act('kick', { id: ps[7].id }); await until(() => ps[7].out);
  assert.equal((await call(await user('Hal'), '/api/party/join', { code: ps[0].code })).status, 403);
  await ps[0].act('lock', { on: true });
  assert.equal((await call(await user('Ivy'), '/api/party/join', { code: ps[0].code })).status, 403);
});

test('quick-fire runs, scores on the server, and party wins go on the board', async () => {
  const [a, b, c] = await party(3);
  assert.equal((await b.act('start', { game: 'quickfire' })).status, 403);
  await a.act('start', { game: 'quickfire' });
  for (let r = 1; r <= 10; r++) {
    await until(() => a.view && a.view.round === r && a.view.phase === 'go', 8000, 'round ' + r);
    const high = a.view.kind === 'mash';
    await a.play({ value: high ? 40 : 200 }); await b.play({ value: high ? 30 : 400 }); await c.play({ value: 1, fail: true });
    await until(() => a.view.phase === 'show');
    assert.deepEqual(a.view.table.map(t => t.pts), [5, 4, 0]);
  }
  await until(() => a.party.result, 6000);
  assert.deepEqual(a.party.result.places.map(p => [p.name, p.place, p.points]), [['Ann', 1, 10], ['Ben', 2, 7], ['Cat', 3, 5]]);
  await until(async () => true); await sleep(50);
  assert.deepEqual((await store.hgetall('h2h:ann|ben')).ann, 1);
  const rec = await call(await user('Ben'), '/api/party/record?with=Ann');
  assert.deepEqual([rec.you, rec.them], [0, 1]);
  assert.equal((await call(await user('Ben'), '/api/score', { board: 'partywins', value: 999 })).status, 400);
});

test('a tie gives points but no win', async () => {
  const [a, b] = await party(2);
  await a.act('start', { game: 'quickfire' });
  for (let r = 1; r <= 10; r++) {
    await until(() => a.view && a.view.round === r && a.view.phase === 'go', 8000, 'round ' + r);
    await a.play({ value: 1, fail: true }); await b.play({ value: 1, fail: true });
    await until(() => a.view.phase === 'show');
  }
  await until(() => a.party.result, 6000);
  assert.deepEqual(a.party.result.places.map(p => p.place), [1, 1]);
  assert.deepEqual(a.party.members.map(m => [m.points, m.wins]), [[10, 0], [10, 0]]);
});

test('leaving in the middle ends a two-player game without points', async () => {
  const [a, b] = await party(2);
  await a.act('start', { game: 'quickfire' }); await until(() => b.view);
  await call(null, '/api/party/leave', { code: b.code, token: b.token });
  await until(() => a.party.result && !a.party.playing);
  assert.equal(a.party.members[0].points, 0);
});

test('chat is cleaned and one person can’t flood the party', async () => {
  const [a, b] = await party(2);
  await a.act('chat', { text: ' hi <b>there</b>\n' }); await until(() => b.chat.some(l => l.from));
  assert.equal(b.chat.find(l => l.from).text, 'hi bthere/b');
  const codes = await Promise.all(Array.from({ length: 40 }, () => a.act('react', { e: '🔥' })));
  assert.ok(codes.some(c => c.status === 429));
});
