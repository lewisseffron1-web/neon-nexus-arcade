'use strict';
const test = require('node:test'), assert = require('node:assert');
const { call, member, party, user, until, sleep } = require('./helper');
const trails = require('../lib/party/trails');

// a pretend party whose clock only moves when we say so
function fake(n) {
  let players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, avatar: '🦊', color: i }));
  const t = { events: [], updates: 0, ended: null, tickFn: null, afters: [] };
  const ctx = {
    get players() { return players; }, set players(p) { players = p; },
    now: Date.now, after(ms, fn) { t.afters.push(fn); return fn; }, every(ms, fn) { t.tickFn = fn; return fn; }, cancel(fn) { if (t.tickFn === fn) t.tickFn = null; },
    update() { t.updates++; }, event(name, data, o = {}) { t.events.push({ name, data, only: o.only }); }, rand: () => 0, shuffle: a => [...a], end(groups) { t.ended = groups; }
  };
  const g = trails.start(ctx);
  t.go = () => { const f = t.afters.shift(); f(); };
  t.tick = (k = 1) => { while (k-- && t.tickFn) t.tickFn(); };
  t.turn = (i, q, no, round = g.round) => trails.act(ctx, g, 'p' + i, { q, no, round });
  // put a bike somewhere, facing a way, with an empty grid
  t.place = (...bikes) => { g.grid.fill(0); bikes.forEach(([x, y, d], i) => { const b = g.bikes[i]; Object.assign(b, { v: [[0, x, y, d]], n: 0, off: 3, q: [], no: 0, ack: 0, stall: 0, dead: 0 }); g.grid[y * g.w + x] = i + 1; }); };
  t.head = i => { const b = g.bikes[i], c = b.v[b.v.length - 1], s = b.n - c[0]; return [c[1] + [0, 1, 0, -1][c[3]] * s, c[2] + [-1, 0, 1, 0][c[3]] * s]; };
  return { ctx, g, t };
}

test('a late turn happens where the rider pressed, and the trail is tidied up', () => {
  const { g, t } = fake(2); t.go(); t.place([5, 20, 1], [40, 5, 2]);
  t.tick(6); assert.deepEqual(t.head(0), [11, 20]);
  t.turn(0, [[0, 4]], 1); t.tick(); // pressed at step 4, we are at 6
  assert.deepEqual(g.bikes[0].v[1], [4, 9, 20, 0]); assert.deepEqual(t.head(0), [9, 17]);
  assert.equal(g.grid[20 * g.w + 10], 0); assert.equal(g.grid[20 * g.w + 11], 0); assert.equal(g.grid[18 * g.w + 9], 1);
  t.tick(8); t.turn(0, [[1, 0]], 2); t.tick(); // far too old: only three steps back
  assert.equal(g.bikes[0].v[2][0], g.bikes[0].n - 1 - 3);
});

test('going back is skipped when somebody is in the way', () => {
  const { g, t } = fake(2); t.go(); t.place([5, 20, 1], [40, 5, 2]);
  t.tick(6); g.grid[19 * g.w + 9] = 2;
  t.turn(0, [[0, 4]], 1); t.tick();
  assert.deepEqual(g.bikes[0].v[1].slice(0, 3), [5, 10, 20]);
});

test('two quick turns make a U-turn, even if their messages swap places', () => {
  const { t } = fake(2); t.go(); t.place([5, 20, 1], [40, 5, 2]);
  t.tick(3); t.turn(0, [[0, 3], [3, 4]], 2); t.turn(0, [[0, 3]], 1);
  t.tick(3); assert.deepEqual(t.head(0), [6, 19]);
});

test('a bike hangs at the wall for a moment, a turn saves it, no turn ends it', () => {
  const { g, t } = fake(3); t.go(); t.place([40, 20, 1], [41, 30, 1], [5, 5, 1]);
  t.tick(3); assert.deepEqual(t.head(0), [43, 20]);
  t.tick(3); assert.equal(g.bikes[0].dead, 0);
  t.turn(0, [[0, 3]], 1); t.tick(); assert.equal(g.bikes[0].dead, 0); assert.deepEqual(t.head(0), [43, 19]);
  assert.ok(g.bikes[1].dead); assert.equal(g.phase, 'ride');
  assert.ok(t.events.at(-1).data.length <= 4);
});

test('head-on is a draw, and points go by who lasted longest', () => {
  const a = fake(2); a.t.go(); a.t.place([10, 20, 1], [15, 20, 3]); a.t.tick(20);
  assert.equal(a.g.phase, 'show'); assert.equal(a.g.result.winner, null); assert.deepEqual(a.g.score, { p0: 0, p1: 0 });
  const b = fake(3); b.t.go(); b.t.place([40, 20, 1], [35, 30, 1], [5, 5, 1]); b.t.tick(20);
  assert.equal(b.g.result.winner, 'p2'); assert.deepEqual(b.g.score, { p0: 0, p1: 1, p2: 3 });
});

test('trails leave gaps you can ride through', () => {
  const { g, t } = fake(2); t.go(); t.place([1, 20, 1], [40, 2, 3]);
  t.tick(30); const row = Array.from({ length: 30 }, (_, x) => g.grid[20 * g.w + 1 + x]);
  assert.deepEqual(row.map((v, i) => v ? '' : i).filter(String), [23, 24, 25]);
});

test('nonsense from a browser is ignored', () => {
  const { ctx, g, t } = fake(2); t.go();
  for (const d of [{}, { q: 'x', no: 1 }, { q: [[9, 0]], no: 1, round: 1 }, { q: [[1, 'a']], no: 1, round: 1 }, { q: [null], no: 1, round: 1 }, { q: [[1, 0], [1, 0], [1, 0]], no: 3, round: 1 }, { q: [[1, 0]], no: 1e9, round: 1 }, { q: [[0, 0]], no: 1, round: 2 }]) trails.act(ctx, g, 'p0', d);
  trails.act(ctx, g, 'nobody', { q: [[1, 0]], no: 1, round: 1 });
  assert.equal(g.bikes[0].q.length, 0);
  t.turn(0, [[0, 0]], 1); assert.ok(!JSON.stringify(trails.view(ctx, g, 'p1')).includes('"q"')); // nobody sees a turn before it happens
});

test('three round wins ends it early; the first to three comes first', () => {
  const { t, g } = fake(2);
  for (let r = 1; r <= 3; r++) { t.go(); t.place([40, 20, 1], [5, 5, 1]); t.tick(30); assert.equal(g.phase, 'show'); t.go(); }
  assert.deepEqual(t.ended, [['p1'], ['p0']]); assert.equal(g.round, 3);
});

test('a real party: small tick messages, watching, a refresh, leaving, and nobody playing', async () => {
  const ps = await party(3); await ps[0].act('start', { game: 'trails' });
  await until(() => ps[0].view); const w = await member(await user('Zed'), ps[0].code);
  await until(() => w.game); assert.equal(w.game.me, null); assert.equal(w.view.bikes.length, 3);
  await until(() => ps[1].fx.length > 5); const ticks = ps[1].fx.filter(f => f.name === 't').map(f => f.data);
  assert.ok(ticks.every(d => JSON.stringify(d).length < 120)); assert.deepEqual(ticks.map(d => d[0]), ticks.map((_, i) => i + 1));
  ps[1].close(); const again = await member(await user('Ben'), ps[0].code); await until(() => again.view); assert.equal(again.game.me, ps[1].id);
  await again.play({ sync: 1 }); await until(() => again.fx.some(f => f.name === 'v')); assert.ok(!ps[0].fx.some(f => f.name === 'v'));
  await call(null, '/api/party/leave', { code: ps[2].code, token: ps[2].token });
  await until(() => ps[0].party.result, 20000, 'the game to end by itself');
  assert.equal(ps[0].party.result.places.length, 2);
  await sleep(30);
});
