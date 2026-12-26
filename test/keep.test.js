'use strict';
// how rooms are copied to storage, with a pretend storage and a clock that only moves when we say so
const test = require('node:test'), assert = require('node:assert');
const keep = require('../lib/keep'), { Rooms, LIMITS } = keep;

let nth = 0;
function setup(t, saved = [], kind = 'test' + nth++) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2030, 0, 1 + nth) }); // a day of its own, so each test starts with the day's saves unused
  const rooms = new Rooms(kind, ({ live, ...r }) => r, d => ({ ...d, live: new Map() })), disk = new Map(), log = [];
  const text = (room, age = 0) => JSON.stringify({ at: Date.now() - age, room });
  keep.attach(saved.map(([code, room, age]) => [kind + ':' + code, typeof room === 'string' ? room : text(room, age)]), (k, v) => { log.push(k.split(':')[1]); if (v === null) disk.delete(k); else disk.set(k, v); });
  const read = code => { const v = disk.get(kind + ':' + code); return v && JSON.parse(v).room; };
  const add = room => { rooms.set(room.code, room); rooms.touch(room); return room; };
  return { rooms, log, read, add, pass: ms => t.mock.timers.tick(ms) };
}
const now = () => new Promise(r => setImmediate(r));

test('a change is saved at once, and the next ones together a second later', async t => {
  const s = setup(t), r = s.add({ code: 'AAAAA', n: 1, live: new Map([['x', 1]]) });
  r.n = 2; await now();
  assert.deepEqual(s.read('AAAAA'), { code: 'AAAAA', n: 2 }, 'what changed in the same go is in it, connections are not');
  r.n = 3; s.rooms.touch(r); r.n = 4; s.rooms.touch(r); await now();
  assert.equal(s.log.length, 1); s.pass(999); assert.equal(s.log.length, 1);
  s.pass(1); assert.equal(s.read('AAAAA').n, 4); assert.equal(s.log.length, 2);
  r.n = 5; s.rooms.touch(r, 3000); s.pass(1500); assert.equal(s.read('AAAAA').n, 4);
  s.rooms.touch(r); await now(); assert.equal(s.read('AAAAA').n, 5, 'something important doesn’t wait for the slow ones');
  s.pass(5000); assert.equal(s.log.length, 3);
});

test('a room that is gone is forgotten, even with a save on its way', async t => {
  const s = setup(t), r = s.add({ code: 'AAAAA' }); await now();
  s.rooms.touch(r); s.rooms.delete('AAAAA'); s.pass(5000); await now();
  assert.equal(s.read('AAAAA'), undefined); assert.deepEqual(s.log, ['AAAAA', 'AAAAA']);
  s.rooms.delete('BBBBB'); assert.equal(s.log.length, 2, 'nothing to forget');
});

test('rooms are rebuilt at the start; old, broken and unknown copies are thrown away', async t => {
  const s = setup(t, [['AAAAA', { code: 'AAAAA', n: 7 }], ['BBBBB', '{"at":'], ['CCCCC', { code: 'CCCCC' }, 2 * 3600e3 + 1], ['DDDDD', 'null']]);
  assert.deepEqual([...s.rooms.keys()], ['AAAAA']); assert.equal(s.rooms.get('AAAAA').n, 7); assert.ok(s.rooms.get('AAAAA').live instanceof Map);
  assert.deepEqual(s.log, ['BBBBB', 'CCCCC', 'DDDDD']);
  s.rooms.delete('AAAAA'); assert.deepEqual(s.log.slice(3), ['AAAAA'], 'a rebuilt room can be forgotten too');
  const gone = []; keep.attach([['nosuchkind:EEEEE', '{}']], k => gone.push(k)); assert.deepEqual(gone, ['nosuchkind:EEEEE']);
});

test('a room that is too big isn’t saved, and neither is one too many', async t => {
  const s = setup(t), r = s.add({ code: 'AAAAA', x: '' }); await now();
  r.x = 'x'.repeat(LIMITS.room); s.rooms.touch(r); s.pass(1000);
  assert.equal(s.read('AAAAA'), undefined, 'an old copy would be worse than none');
  r.x = 'small again'; s.rooms.touch(r); s.pass(1000); assert.equal(s.read('AAAAA').x, 'small again');
  const big = 'x'.repeat(LIMITS.room - 200), fit = Math.floor(LIMITS.all / LIMITS.room);
  for (let i = 0; i <= fit + 1; i++) s.add({ code: 'B' + i, x: big });
  await now();
  assert.ok(s.read('B' + (fit - 1))); assert.equal(s.read('B' + (fit + 1)), undefined);
  for (let i = 0; i <= fit + 1; i++) s.rooms.delete('B' + i);
  s.add({ code: 'CCCCC', x: big }); await now(); assert.ok(s.read('CCCCC'), 'room again once the others have gone');
  s.rooms.delete('CCCCC'); s.rooms.delete('AAAAA');
});

test('the day’s limit stops the saving but not the forgetting, until the next day', async t => {
  const s = setup(t), r = s.add({ code: 'AAAAA', n: 0 }), other = s.add({ code: 'BBBBB' }); await now();
  for (let i = 0; i < LIMITS.day; i++) { r.n++; s.rooms.touch(r); s.pass(1000); if (s.log.length >= LIMITS.day) break; }
  assert.equal(s.log.length, LIMITS.day);
  r.n = -1; s.rooms.touch(r); s.pass(1000); assert.notEqual(s.read('AAAAA').n, -1);
  s.rooms.delete('BBBBB'); assert.equal(s.read('BBBBB'), undefined);
  s.pass(24 * 3600e3); s.rooms.touch(r); await now(); assert.equal(s.read('AAAAA').n, -1); assert.ok(other);
  s.rooms.delete('AAAAA');
});

test('a room that can’t be turned into data doesn’t stop the others, or the server', async t => {
  const s = setup(t), loop = { code: 'AAAAA' }; loop.loop = loop;
  const err = t.mock.method(console, 'error', () => {}); s.add(loop); s.add({ code: 'BBBBB' }); await now();
  assert.ok(s.read('BBBBB')); assert.equal(s.read('AAAAA'), undefined); assert.equal(err.mock.callCount(), 1);
});
