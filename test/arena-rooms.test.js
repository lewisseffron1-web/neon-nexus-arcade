'use strict';
// Block Arena's rooms (lib/arena.js) with stand-in connections: who hears what, and who gets back in after the server restarted
const { test, beforeEach } = require('node:test'), assert = require('node:assert');
const keep = require('../lib/keep'), arena = require('../lib/arena'), play = require('../lib/play');

function enter(params) {
  const p = { got: [], open: true, all: t => p.got.filter(m => m.t === t), last: t => p.all(t).at(-1) };
  const c = arena.connect(new URLSearchParams(params), { send: d => { if (!p.open) throw new Error('closed'); p.got.push(JSON.parse(d)); }, close: () => { p.open = false; } });
  p.say = m => c.message(typeof m === 'string' ? m : JSON.stringify(m)); p.drop = () => { p.open = false; c.closed(); }; p.hello = p.last('hello'); return p;
}
const settle = () => new Promise(r => setImmediate(r));
// what the storage holds, and a server that starts again with it
const disk = new Map(), save = (k, v) => { if (v === null) disk.delete(k); else disk.set(k, v); };
const restart = () => { const had = new Map(disk); for (const c of [...arena.rooms.keys()]) arena.rooms.delete(c); had.forEach((v, k) => disk.set(k, v)); keep.attach([...disk], save); };
beforeEach(() => { for (const c of [...arena.rooms.keys()]) arena.rooms.delete(c); disk.clear(); keep.attach([], save); });

test('two fighters hear each other, watchers hear both, a third is turned away', () => {
  const a = enter({ name: 'Ann' }), code = a.hello.code, b = enter({ name: 'B<e>n', code: code.toLowerCase() });
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/); assert.deepEqual([a.hello.seat, b.hello.seat], [0, 1]); assert.deepEqual(b.hello.names, ['Ann', 'Ben']); assert.equal(a.last('join').name, 'Ben'); assert.ok(!JSON.stringify(b.got).includes(a.hello.token));
  a.say({ t: 'map', m: 2 }); assert.deepEqual(b.last('map'), { t: 'map', m: 2 });
  const w = enter({ code, watch: '1' }); assert.deepEqual(w.hello, { t: 'hello', code, watch: true, names: ['Ann', 'Ben'], map: 2 });
  b.say({ t: 's', s: [1] }); assert.deepEqual(a.last('s'), { t: 's', s: [1] }); assert.deepEqual(w.last('w'), { t: 'w', s: 1, m: { t: 's', s: [1] } });
  assert.match(enter({ code }).last('error').error, /full/); assert.match(enter({ code: 'ZZZZZ' }).last('error').error, /No room/);
  b.drop(); assert.ok(a.last('leave')); assert.ok(w.last('leave')); a.drop(); assert.equal(w.open, false); assert.equal(arena.rooms.size, 0);
});

test('floods and junk aren’t passed on', () => {
  const a = enter({ name: 'Ann' }), b = enter({ code: a.hello.code });
  a.say('x'.repeat(3000)); a.say('not json'); a.say('{"t":"s"},{"t":"leave"}'); assert.equal(b.got.length, 1);
  for (let i = 0; i < 200; i++) a.say({ t: 's', s: [i] }); assert.ok(b.all('s').length <= 80);
});

test('after a restart both take their own seats back and the match goes on', async () => {
  const a = enter({ name: 'Ann' }), code = a.hello.code, b = enter({ name: 'Ben', code }); a.say({ t: 'map', m: 1 }); await settle();
  restart();
  assert.match(enter({ code, name: 'Cat' }).last('error').error, /full/); assert.match(enter({ code, token: 'f'.repeat(48) }).last('error').error, /over/);
  const w = enter({ code, watch: '1' }); assert.deepEqual([w.hello.names, w.hello.map], [['Ann', 'Ben'], 1]);
  const b2 = enter({ code, token: b.hello.token }); assert.deepEqual([b2.hello.seat, b2.hello.back, b2.hello.names], [1, true, ['Ann', 'Ben']]); assert.ok(!b2.last('back'), 'not without the other one');
  const a2 = enter({ code, token: a.hello.token }); assert.equal(a2.hello.seat, 0); assert.ok(a2.last('back') && b2.last('back')); assert.ok(!a2.last('join'), 'the match has begun already');
  a2.say({ t: 's', s: [7] }); assert.deepEqual(b2.last('s').s, [7]); assert.equal(w.last('w').s, 0);
  a.drop(); assert.ok(!b2.last('leave'), 'the old connection doesn’t count any more');
});

test('a new connection takes over from one that is still hanging', () => {
  const a = enter({ name: 'Ann' }), b = enter({ code: a.hello.code }), a2 = enter({ code: a.hello.code, token: a.hello.token });
  assert.equal(a.open, false); a.drop(); assert.ok(!b.last('leave')); a2.say({ t: 's', s: [1] }); assert.ok(b.last('s'));
});

test('someone who is waiting alone is still found, and is told who came meanwhile', async () => {
  const a = enter({ name: 'Ann' }), code = a.hello.code; await settle(); restart();
  const b = enter({ name: 'Ben', code }); assert.equal(b.hello.seat, 1); const a2 = enter({ code, token: a.hello.token });
  assert.equal(a2.last('join').name, 'Ben'); a2.say({ t: 'map', m: 3 }); assert.equal(b.last('map').m, 3);
});

test('whoever isn’t back in 30 seconds has left', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const a = enter({ name: 'Ann' }), code = a.hello.code, b = enter({ name: 'Ben', code }); a.say({ t: 'map', m: 1 }); await settle(); restart();
  const b2 = enter({ code, token: b.hello.token }); t.mock.timers.tick(29000); assert.ok(!b2.last('leave')); t.mock.timers.tick(1500); assert.ok(b2.last('leave')); b2.drop(); assert.equal(arena.rooms.size, 0);
  enter({ name: 'Ann' }); await settle(); restart(); assert.equal(arena.rooms.size, 1); t.mock.timers.tick(31000); assert.equal(arena.rooms.size, 0, 'nobody came back'); assert.equal(disk.size, 0);
});

test('while online play is off nobody new gets in, but a match goes on', () => {
  const a = enter({ name: 'Ann' }); enter({ code: a.hello.code }); play.status.onlineOff = true;
  try { assert.equal(enter({ name: 'Cat' }).last('error').error, play.ONLINE_OFF); assert.ok(enter({ code: a.hello.code, token: a.hello.token }).hello); } finally { play.status.onlineOff = false; }
});
