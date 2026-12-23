'use strict';
const test = require('node:test'), assert = require('node:assert');
const { BASE, call, party, until, sleep } = require('./helper');

// a listener on one of the room streams: `s.got.room` is the latest room, and so on
function stream(path) {
  const ctl = new AbortController(), s = { got: {}, all: [], ended: false, status: 0, close: () => ctl.abort() };
  fetch(BASE + path, { signal: ctl.signal }).then(async res => {
    s.status = res.status; let buf = ''; const dec = new TextDecoder();
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, i).match(/^event: (\w+)\ndata: ([\s\S]*)$/); buf = buf.slice(i + 2); if (m) { s.got[m[1]] = JSON.parse(m[2]); s.all.push(m[1]); } }
    }
    s.ended = true;
  }).catch(() => { s.ended = true; });
  return s;
}
const play = (path, body) => call(null, '/api/play/' + path, body);
const events = (kind, j) => stream(`/api/${kind}/events?code=${j.code}&token=${j.token}`);

test('a refresh keeps your seat and gives the game back; a minute away gives the seat up', async () => {
  const a = await play('create', { game: 'four', name: 'Ann' }), b = await play('join', { code: a.code, name: 'Ben' });
  const sa = events('play', a), sb = events('play', b);
  await until(() => sa.got.room && sa.got.room.players.length === 2 && sa.got.room.players.every(p => p.connected));
  await play('send', { code: a.code, token: a.token, data: { t: 'move', c: 3 } });
  await until(() => sb.got.msg);
  sb.close(); await until(() => !sa.got.room.players[1].connected);
  assert.equal((await play('join', { code: a.code, name: 'Cat' })).status, 409, 'the seat is held');
  const back = events('play', b); await until(() => back.got.init && sa.got.room.players[1].connected);
  assert.deepEqual(back.got.init.history, [{ from: 0, data: { t: 'move', c: 3 } }]);
  await sleep(6500); assert.equal(sa.got.room.players.length, 2, 'coming back stops the clock'); // 6 seconds is the test's minute
  sa.close(); await until(() => back.got.room.players.length === 1, 8000, 'the seat to be given up');
  // the first seat is the free one now, and a new player starts a new game
  const c = await play('join', { code: a.code, name: 'Cat' });
  assert.equal(c.seat, 0);
  assert.equal((await fetch(`${BASE}/api/play/events?code=${a.code}&token=${a.token}`)).status, 404, 'the old seat is gone');
  await until(() => back.got.init.history.length === 0 && back.got.room.players.length === 2);
  assert.deepEqual(back.got.room.players.map(p => p.name), ['Cat', 'Ben']);
  back.close();
});

test('someone waiting alone keeps their room while they are away sending the code', async () => {
  const a = await play('create', { game: 'pong', name: 'Ann' }), s = events('play', a);
  await until(() => s.got.room); s.close(); await sleep(6500);
  assert.equal((await play('join', { code: a.code, name: 'Ben' })).status, 200);
});

test('a duel carries on after a refresh, and opening it twice closes the first one', async () => {
  const a = await call(null, '/api/duel/create', { game: 'flags', name: 'Ann' }), b = await call(null, '/api/duel/join', { code: a.code, name: 'Ben' });
  const sa = events('duel', a), sb = events('duel', b);
  await until(() => sa.got.state && sa.got.state.players[1].connected);
  const again = events('duel', b); await until(() => sb.got.out && again.got.state);
  assert.equal(again.got.state.players.find(p => p.seat === 1).name, 'Ben');
  again.close(); await until(() => !sa.got.state.players[1].connected);
  assert.notEqual(sa.got.state.state, 'left');
  await until(() => sa.got.state.state === 'left', 8000, 'the duel to end'); sa.close();
});

test('one on one in a party: code, watching, one result, calling it off', async () => {
  const [a, b, c] = await party(3);
  await a.act('versus', { game: 'four', a: a.id, b: b.id }); await until(() => c.party.versus);
  const n = c.party.versus.n, ra = await play('create', { game: 'four', name: 'Ann' });
  await b.act('vcode', { n, room: 'WRONG' }); await a.act('vcode', { n, room: ra.code });
  await until(() => c.party.versus.code); assert.equal(c.party.versus.code, ra.code);
  assert.equal((await call(null, `/api/play/watch?party=${a.code}&token=nope`)).status, 404);
  const sa = events('play', ra), w = stream(`/api/play/watch?party=${c.code}&token=${c.token}`); await until(() => w.got.init && sa.got.room);
  await play('send', { code: ra.code, token: ra.token, data: { t: 'move', c: 1 } }); await until(() => w.got.msg);
  assert.equal(sa.got.room.watching, 0, 'friends watching is not an admin watching');
  await c.act('vresult', { n, winner: c.id }); await b.act('vresult', { n, winner: a.id }); await a.act('vresult', { n, winner: b.id });
  await until(() => c.party.versus.winner); assert.equal(c.party.versus.winner, a.id);
  assert.deepEqual(c.party.members.map(m => m.points), [5, 0, 0]);
  await play('leave', { code: ra.code, token: ra.token }); await until(() => w.ended);
  // chess, called off by the second player
  await a.act('versus', { game: 'chess', a: a.id, b: b.id }); await until(() => c.party.versus.game === 'chess');
  const m = c.party.versus.n, room = await call(null, '/api/rooms/create', { name: 'Ann' });
  await a.act('vcode', { n: m, room: room.room }); await until(() => c.party.versus.code);
  const wc = stream(`/api/play/watch?party=${c.code}&token=${c.token}`); await until(() => wc.got.snapshot); assert.equal(wc.got.snapshot.watching, 0); wc.close();
  await c.act('vcancel', { n: m }); await b.act('vcancel', { n: m }); await until(() => !c.party.versus);
  for (const p of [a, b, c]) p.close();
});
