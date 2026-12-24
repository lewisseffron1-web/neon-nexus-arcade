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
test('every model the golf game places is in the file of models, and the site hands that file out', async () => {
  const fs = require('node:fs'), web = require('node:path').join(__dirname, '../nimbus/web/');
  const ex = (await WebAssembly.instantiate(fs.readFileSync(web + 'nimbus.wasm'), {})).instance.exports; ex.init();
  const { kit } = JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ex.info_ptr(), ex.info_len())));
  const b = Buffer.from(await (await fetch(H.BASE + '/nimbus/kit.bin')).arrayBuffer()), n = b.readUInt32LE(0), table = JSON.parse(b.toString('utf8', 4, 4 + n));
  assert.ok(kit.length > 30); assert.deepEqual(kit.filter(k => !table[k]?.[1]), []);
  const last = Math.max(...Object.values(table).map(m => m[0] + m[1])), at = b.length - last * 4, points = (at - 4 - n) / 16;
  let most = 0; for (let i = at; i < b.length; i += 4) most = Math.max(most, b.readUInt32LE(i));
  assert.equal(points % 1, 0); assert.ok(most < points, 'a triangle points past the end of the list');
  // every row names a model that exists, on every hole
  for (let h = 0; h < 27; h++) { ex.load_hole(h, 5); ex.frame(.016, 1.6); for (const m of [0, 1]) { const d = new Float32Array(ex.memory.buffer, ex.props_ptr(m), ex.props_len(m)); for (let i = 0; i < d.length; i += 17) assert.ok(kit[d[i]] && d.subarray(i, i + 17).every(Number.isFinite), `hole ${h + 1}`); } }
});
