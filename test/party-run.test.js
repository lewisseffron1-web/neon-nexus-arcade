'use strict';
// every party game is played by random players, stopped at random moments, and carried on from its record
const test = require('node:test'), assert = require('node:assert');
const run = require('../lib/party/run'), GAMES = Object.fromEntries(require('../lib/party/index').map(g => [g.id, g]));

const dice = seed => n => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; };
const WORDS = ['cat', 'house', 'blue', 'plant', 'stone', 'rather', 'singing', 'moon', 'train', 'otter', 'action', 'er', 'paint'];
// what a player might do next, given what they can see
const MOVES = {
  quickfire: (v, me, r) => ({ value: r(9000), fail: r(5) === 0 }),
  bluff: (v, me, r) => v.phase === 'write' ? { t: 'lie', text: WORDS[r(13)] + r(90) } : { t: v.phase === 'pick' ? 'pick' : 'like', i: r(6) },
  impostor: (v, me, r) => v.phase === 'clue' ? { t: 'clue', text: WORDS[r(13)] + r(90) } : v.phase === 'talk' ? { t: 'ready' } : v.phase === 'guess' ? { t: 'guess', word: v.choices && v.choices[r(v.choices.length)] } : { t: 'vote', id: 'abcdef'[r(6)] },
  draw: (v, me, r) => r(9) === 0 ? { t: 'sync' } : v.by !== me ? { chat: v.phase === 'draw' && r(3) === 0 ? (v.word || 'cat') : WORDS[r(13)] } : v.phase === 'pick' ? { t: 'pick', i: r(3) } : { t: 'draw', turn: v.turn, n: v.v + 1, ops: [[1, r(14), 14, r(1000), r(750)], [2, r(1000), r(750), r(1000), r(750)], [2, r(1000), r(750)]] },
  shed: (v, me, r) => { const c = v.can.length && (v.mine || []).find(c => c.id === v.can[r(v.can.length)]); return r(4) === 0 ? { t: 'say' } : r(4) === 0 ? { t: 'catch', who: 'abcdef'[r(6)] } : c ? { t: 'play', card: c.id, colour: r(4), who: v.seats[r(v.seats.length)].id } : { t: v.drew == null ? 'draw' : 'pass' }; },
  bomb: (v, me, r) => r(3) ? { t: 'type', w: WORDS[r(13)] } : { t: 'word', w: v.prompt + WORDS[r(13)] },
  boxes: (v, me, r) => { const free = v.at.map((x, i) => i).filter(i => v.at[i] < 0); return { line: free[r(free.length)] }; },
  trails: (v, me, r) => { const b = v.bikes.find(x => x.id === me); return r(9) === 0 ? { sync: 1 } : b ? { q: [[r(4), b.n + r(3)]], no: b.no + 1, round: v.round } : {}; }
};
const cast = n => 'abcdefgh'.slice(0, n).split('').map((id, i) => ({ id, name: 'P' + id, avatar: '🦊', color: i }));
const mute = { update() {}, event() {}, end() {}, changed() {}, clean: s => s };
const clock = t => { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2030, 0, 1) }); return ms => t.mock.timers.tick(ms); };

for (const mod of Object.values(GAMES)) test(`${mod.name}: stopped anywhere, it carries on exactly where it was`, t => {
  const pass = clock(t); let stops = 0, ends = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = dice(seed), n = Math.min(6, mod.min + r(3)); let ended = null;
    const on = { ...mute, end: (groups, summary) => { ended = { groups, summary }; } };
    let g = run(mod, { players: cast(n), seed: 'seed' + seed }, on); g.go();
    for (let i = 0; i < 6000 && !ended; i++) {
      pass(1 + r(mod.id === 'trails' ? 150 : 1500)); if (ended) break;
      const p = g.ctx.players[r(g.ctx.players.length)].id, d = MOVES[mod.id](g.view(p), p, r) || {};
      if (d.chat) { if (mod.chat) g.chat(r(8) ? p : null, d.chat); } else if (r(400) === 0 && g.ctx.players.length > mod.min) g.leave(p); else g.act(p, d);
      if (ended || r(40)) continue;
      const copy = run(mod, JSON.parse(JSON.stringify(g.save())), on);
      assert.deepEqual(copy.state, g.state); assert.deepEqual(copy.ctx.players, g.ctx.players);
      for (const id of [...'abcdef', null]) assert.deepEqual(copy.view(id), g.view(id));
      assert.deepEqual(copy.save(), g.save());
      g.stop(); pass(3 * 3600e3 * r(2)); // however long the site was away
      g = copy; g.go(); stops++;
    }
    if (ended) ends++; g.stop();
  }
  assert.ok(stops >= 10, 'stopped ' + stops + ' times'); assert.ok(ends >= 6, 'finished ' + ends + ' times');
});

// a tiny game to look at the clock with
const tick = { id: 'tick', name: 'Tick', min: 1, max: 8, start(ctx) { const g = { log: [], n: 0 }; ctx.after(1000, () => { g.log.push(['after', ctx.now() - 1e6]); }); const t = ctx.every(400, () => { g.log.push(['every', ctx.now() - 1e6]); if (++g.n === 3) ctx.cancel(t); }); return g; }, view: (ctx, g) => ({ now: ctx.now() - 1e6, n: g.n }), act(ctx, g, id, d) { if (d.boom) throw new Error('boom'); if (d.end) return ctx.end([[id]], 'done'); g.log.push([id, ctx.now() - 1e6, ctx.rand(1000)]); d.seen = true; } };

test('timers and what players do happen in order of time, even when they are late', t => {
  const pass = clock(t), g = run(tick, { players: cast(1) }, mute); pass(5000); assert.deepEqual(g.state.log, [], 'nothing moves before it starts');
  g.go(); pass(500); g.act('a', {}); pass(700);
  assert.deepEqual(g.state.log.map(x => x.slice(0, 2)), [['every', 400], ['a', 500], ['every', 800], ['after', 1000], ['every', 1200]]);
  const v = g.view(null).now; pass(50); assert.equal(g.view(null).now, v + 50, 'time left counts down between events too'); g.stop();
});

test('a server that was busy for a while doesn’t rush through what it missed', t => {
  const pass = clock(t), g = run(tick, { players: cast(1) }, mute); g.go(); pass(400);
  const now = Date.now(); t.mock.timers.setTime(now + 5000); g.act('a', {}); // five seconds with no timer firing
  assert.deepEqual(g.state.log.slice(0, 3).map(x => x[1]), [400, 800, 800]); g.stop();
});

test('the record notices a changed game, and a copy that isn’t started stands still', t => {
  const pass = clock(t), g = run(tick, { players: cast(1) }, mute); g.go(); pass(500); g.act('a', { x: 1 });
  const saved = JSON.parse(JSON.stringify(g.save())); assert.deepEqual(saved.log, [[1e6 + 500, 'act', 'a', { x: 1 }]], 'what the game did to it isn’t in the record');
  assert.throws(() => run({ ...tick, act(ctx, g2) { g2.log.push('new rules'); } }, saved, mute)); assert.throws(() => run({ ...tick, act() { throw new Error('x'); } }, saved, mute));
  assert.throws(() => run({ ...tick, act(ctx) { ctx.end([]); } }, saved, mute));
  const c = run(tick, saved, mute); pass(60000); c.act('a', {}); assert.equal(c.state.log.length, 2); assert.equal(c.view(null).now, 500); c.leave('a'); assert.deepEqual(c.ctx.players, [], 'but people can leave'); c.go(); pass(300); assert.equal(c.state.log.length, 3); c.stop(); g.stop();
});

test('a crash ends the round, a long record is given up, and an ended game does nothing more', t => {
  const pass = clock(t), err = t.mock.method(console, 'error', () => {}), ends = [], on = { ...mute, end: (...a) => ends.push(a) };
  const a = run(tick, { players: cast(1) }, on); a.go(); a.act('a', { boom: 1 }); assert.deepEqual(ends.pop()[0], []); assert.equal(err.mock.callCount(), 1); a.act('a', { end: 1 }); assert.equal(ends.length, 0);
  const b = run(tick, { players: cast(1) }, on); b.go(); for (let i = 0; i < 100; i++) b.act('a', { x: 'x'.repeat(8000) }); assert.equal(b.save(), null); b.act('a', { end: 1 }); assert.deepEqual(ends.pop(), [[['a']], 'done']); pass(9000);
});
