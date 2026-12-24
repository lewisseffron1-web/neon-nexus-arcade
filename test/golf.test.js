'use strict';
// Friends playing Nimbus Nine together: rooms of up to 8, joining part-way, and seats that keep their scores.
const test = require('node:test'), assert = require('node:assert'), H = require('./helper');
const post = (p, b) => H.call(null, '/api/play/' + p, b);

test('golf rooms take 8, keep the round for late joiners, and never hand out a seat with scores', async () => {
  const host = await post('create', { game: 'nimbus', name: 'Ann' });
  assert.equal(host.seat, 0);
  const join = name => post('join', { game: 'nimbus', code: host.code, name });
  const ben = await join('Ben'); assert.equal(ben.seat, 1);
  const say = (p, data) => post('send', { code: host.code, token: p.token, data });
  await say(host, { t: 'reset' }); await say(host, { t: 'hole', h: 9, w: 5 }); await say(ben, { t: 'done', h: 9, n: 4 });
  await post('leave', { code: host.code, token: ben.token });
  const cat = await join('Cat'); assert.equal(cat.seat, 2, 'seat 1 still has a score on it');
  const res = await fetch(`${H.BASE}/api/play/events?code=${host.code}&token=${cat.token}`), rd = res.body.getReader();
  let got = ''; while (!got.includes('event: init')) got += new TextDecoder().decode((await rd.read()).value);
  assert.match(got, /"t":"hole","h":9/); await rd.cancel();
  for (const n of ['D', 'E', 'F', 'G', 'H']) assert.ok((await join(n)).ok);
  assert.equal((await join('I')).status, 409);
  assert.match((await post('join', { game: 'pong', code: host.code })).error, /Nimbus Nine/);
});
test('two-player rooms still take two', async () => {
  const a = await post('create', { game: 'pong' });
  assert.equal((await post('join', { code: a.code })).seat, 1);
  assert.equal((await post('join', { code: a.code })).status, 409);
});
test('today’s golf board: fewest strokes first, ties share a place, and a worse second go changes nothing', async () => {
  const day = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 864e5) + 1;
  const [ann, ben, cat, dan] = await Promise.all(['Golf Ann', 'Golf Ben', 'Golf Cat', 'Golf Dan'].map(H.user));
  const send = (u, value, d = day) => H.call(u, '/api/score', { board: 'golf', value, day: d });
  for (const [u, v] of [[ann, 12], [ben, 10], [cat, 12], [dan, 15], [ben, 14]]) assert.ok((await send(u, v)).ok);
  const b = await H.call(dan, `/api/leaderboard?board=golf&day=${day}&names=Golf%20Cat`);
  assert.deepEqual(b.top.map(r => [r.rank, r.name, r.value]), [[1, 'Golf Ben', 10], [2, 'Golf Ann', 12], [2, 'Golf Cat', 12], [4, 'Golf Dan', 15]]);
  assert.equal(b.me.rank, 4); assert.deepEqual(b.friends, [{ rank: 2, name: 'Golf Cat', value: 12 }]); assert.equal(b.players, 4);
  assert.equal((await send(null, 9)).status, 401);
  for (const bad of [2, 31, 'x']) assert.equal((await send(ann, bad)).status, 400);
  assert.equal((await send(ann, 9, day - 3)).status, 400);
});
