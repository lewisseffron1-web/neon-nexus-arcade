'use strict';
const test = require('node:test'), assert = require('node:assert');
const { call, member, party, user, until } = require('./helper');
const boxes = require('../lib/party/boxes');

function fake(n) {
  const t = { ended: null, timer: null, ms: 0 };
  const ctx = {
    players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, avatar: '🦊', color: i })),
    now: Date.now, after(ms, fn) { t.ms = ms; t.timer = fn; return fn; }, cancel(fn) { if (t.timer === fn) t.timer = null; },
    update() {}, rand: () => 0, shuffle: a => [...a], end(groups) { t.ended = groups; }
  };
  const g = boxes.start(ctx);
  return { ctx, g, t, draw: (i, line) => boxes.act(ctx, g, 'p' + i, { line }) };
}

test('board size follows the number of players', () => {
  for (const [n, w, h] of [[2, 5, 5], [3, 6, 5], [4, 6, 6]]) { const { g } = fake(n); assert.deepEqual([g.w, g.h], [w, h]); }
});

test('finishing a box claims it and you go again; one line can finish two', () => {
  const { g, draw } = fake(2), W = g.W; // boxes at W+1 and W+3
  let turn = 0; const go = i => { draw(turn, i); turn = g.turn; };
  [1, W, 2 * W + 1, 3, W + 4].forEach(go); assert.equal(g.turn, 1);
  go(2 * W + 3); assert.equal(g.turn, 0);
  go(W + 2); // the line between them
  assert.equal(g.at[W + 1], 0); assert.equal(g.at[W + 3], 0); assert.equal(g.turn, 0); assert.equal(g.run, 2);
  go(5); assert.equal(g.turn, 1); assert.equal(g.run, 0);
});

test('out of turn, taken, and nonsense lines are ignored', () => {
  const { ctx, g, draw } = fake(2);
  draw(1, 1); for (const l of [0, 12, -1, 1.5, '1', null, undefined, 9999, [1]]) draw(0, l);
  boxes.act(ctx, g, 'nobody', { line: 1 }); assert.equal(g.moves, 0);
  draw(0, 1); draw(1, 1); assert.equal(g.moves, 1); assert.equal(g.turn, 1);
});

test('when time runs out a safe line is drawn, and the next wait is shorter until they play', () => {
  const { g, t, draw } = fake(2), W = g.W;
  draw(0, W + 2); draw(1, 2 * W + 1); // line 1 would now make a third side
  assert.equal(t.ms, 20000); t.timer(); assert.equal(g.moves, 3); assert.equal(g.at[1], -1); assert.equal(g.at[W], -1); assert.ok(g.auto);
  draw(1, 7 * W); assert.equal(t.ms, 5000); draw(0, 9 * W); draw(1, 9 * W + 10); assert.equal(t.ms, 20000);
});

test('leaving passes the turn and keeps the boxes; the clock alone finishes a game', () => {
  const { ctx, g, t } = fake(3);
  ctx.players = ctx.players.filter(p => p.id !== 'p0'); boxes.leave(ctx, g, 'p0'); assert.equal(g.turn, 1);
  let n = 0; while (g.phase === 'play' && n++ < 200) { assert.notEqual(g.turn, 0); t.timer(); }
  assert.equal(g.phase, 'end'); t.timer();
  const v = boxes.view(ctx, g, null); assert.equal(v.score.reduce((a, b) => a + b), 30);
  const s = i => v.score[i]; assert.deepEqual(t.ended, s(1) === s(2) ? [['p1', 'p2']] : s(1) > s(2) ? [['p1'], ['p2']] : [['p2'], ['p1']]);
});

test('a real party: watching, a refresh, two people at once, and a full game', async () => {
  const ps = await party(2); await ps[0].act('start', { game: 'boxes' });
  await until(() => ps.every(p => p.view)); const w = await member(await user('Zed'), ps[0].code); await until(() => w.game); assert.equal(w.game.me, null);
  ps[1].close(); const b = await member(await user('Ben'), ps[0].code); await until(() => b.view); assert.equal(b.game.me, ps[1].id);
  await Promise.all([ps[0].play({ line: 1 }), b.play({ line: 3 }), w.play({ line: 5 })]);
  await until(() => ps[0].view.moves >= 1);
  assert.equal(ps[0].view.at[5], -1);
  const by = { [ps[0].id]: ps[0], [b.id]: b };
  while (!ps[0].party.result) {
    const v = ps[0].view; if (v.phase === 'end') { await until(() => ps[0].party.result); break; }
    const line = v.at.findIndex((o, i) => o < 0 && (i % 11 + Math.floor(i / 11)) % 2);
    await by[v.seats[v.turn].id].play({ line }); await until(() => ps[0].view.moves > v.moves);
  }
  assert.equal(ps[0].party.result.places.length, 2);
  await call(null, '/api/party/leave', { code: w.code, token: w.token });
});
