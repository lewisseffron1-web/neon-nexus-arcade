'use strict';
const test = require('node:test'), assert = require('node:assert');
const { call, member, user, party, until } = require('./helper');
const shed = require('../lib/party/shed');

// a hand-cranked clock, so the rules can be checked one step at a time
function table(n) {
  let now = 0, seq = 0; const timers = new Map();
  const ctx = {
    players: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).map(id => ({ id })), result: null,
    now: () => now, after(ms, fn) { timers.set(++seq, { at: now + ms, fn }); return seq; }, cancel(t) { timers.delete(t); }, update() {},
    rand: k => Math.floor(Math.random() * k), shuffle(l) { const b = [...l]; for (let i = b.length - 1; i > 0; i--) { const j = ctx.rand(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
    end(groups) { ctx.result = groups; timers.clear(); },
    pass(ms) { const end = now + ms; for (;;) { const t = [...timers].filter(([, x]) => x.at <= end).sort((x, y) => x[1].at - y[1].at)[0]; if (!t) break; now = t[1].at; timers.delete(t[0]); t[1].fn(); } now = end; }
  };
  const g = shed.start(ctx); ctx.pass(7000);
  return { ctx, g, act: (id, d) => shed.act(ctx, g, id, d), view: id => shed.view(ctx, g, id) };
}
let nid = 1000; const C = (c, v) => ({ id: nid++, c, v });
// put the table in a known state: it's a's turn, red 5 on top
function set(t, hands, topCard = C(0, 5)) {
  Object.assign(t.g, { turn: 'a', dir: 1, stack: 0, drew: null, colour: topCard.c, pile: [C(1, 1), topCard] });
  for (const id in hands) t.g.hands[id] = hands[id];
}
const filler = () => [C(1, 1), C(1, 2), C(1, 3)];
const total = g => g.draw.length + g.pile.length + Object.values(g.hands).reduce((s, h) => s + h.length, 0);

test('the deck and the deal', () => {
  const d = shed.deck();
  assert.equal(d.length, 106); assert.equal(new Set(d.map(c => c.id)).size, 106);
  assert.equal(d.filter(c => c.v === 0).length, 4); assert.equal(d.filter(c => c.v === 7).length, 8); assert.equal(d.filter(c => c.c === 4).length, 6);
  const t = table(6);
  assert.ok(t.g.order.every(id => t.g.hands[id].length === 7)); assert.equal(typeof t.g.pile[0].v, 'number'); assert.equal(total(t.g), 106);
});

test('match by colour or number, and nothing else', () => {
  const t = table(3), red = C(0, 2), five = C(2, 5), no = C(3, 8), any = C(4, 'pick');
  set(t, { a: [red, five, no, any], b: filler(), c: filler() });
  assert.deepEqual(t.view('a').can, [red.id, five.id, any.id]); assert.deepEqual(t.view('b').can, []);
  t.act('a', { t: 'play', card: no.id }); t.act('b', { t: 'play', card: red.id }); t.act('a', { t: 'play', card: any.id, colour: 9 }); t.act('a', { t: 'play', card: 'x' }); t.act('a', { t: 'play', card: any.id });
  t.act('a', { t: 'pass' }); t.act('b', { t: 'draw' }); t.act('zz', { t: 'draw' }); t.act('a', { t: 'catch', who: '__proto__' }); t.act('a', {});
  assert.equal(t.g.turn, 'a'); assert.equal(t.g.hands.a.length, 4);
  t.act('a', { t: 'play', card: any.id, colour: 3 });
  assert.equal(t.g.colour, 3); assert.equal(t.g.turn, 'b');
});

test('skip, turn back, and turn back with two players', () => {
  const t = table(3), s = C(0, 'skip'), b = C(0, 'back');
  set(t, { a: [s, C(0, 1), C(0, 1)], b: filler(), c: [b, C(0, 1), C(0, 1)] });
  t.act('a', { t: 'play', card: s.id }); assert.equal(t.g.turn, 'c');
  t.act('c', { t: 'play', card: b.id }); assert.equal(t.g.turn, 'b'); assert.equal(t.g.dir, -1);
  const two = table(2), b2 = C(0, 'back'); set(two, { a: [b2, C(0, 1), C(0, 1)], b: filler() });
  two.act('a', { t: 'play', card: b2.id }); assert.equal(two.g.turn, 'a');
});

test('plus two stacks until somebody takes the lot', () => {
  const t = table(3), x = C(0, 'two'), y = C(2, 'two');
  set(t, { a: [x, C(0, 1), C(0, 1)], b: [y, C(0, 3), C(4, 'pick')], c: filler() });
  t.act('a', { t: 'play', card: x.id }); assert.deepEqual(t.view('b').can, [y.id]);
  t.act('b', { t: 'play', card: y.id }); assert.equal(t.g.stack, 4);
  t.act('c', { t: 'draw' }); assert.equal(t.g.hands.c.length, 7); assert.equal(t.g.stack, 0); assert.equal(t.g.turn, 'a');
});

test('swap trades hands with a real player only', () => {
  const t = table(3), s = C(4, 'swap'), mine = [C(0, 1), C(0, 2)], theirs = filler();
  set(t, { a: [s, ...mine], b: filler(), c: theirs });
  for (const who of ['a', 'nobody', null, undefined]) t.act('a', { t: 'play', card: s.id, colour: 1, who });
  assert.equal(t.g.turn, 'a');
  t.act('a', { t: 'play', card: s.id, colour: 1, who: 'c' });
  assert.deepEqual(t.g.hands.a, theirs); assert.deepEqual(t.g.hands.c, mine);
});

test('a drawn card can be played at once or kept, but no other card can', () => {
  const t = table(3), good = C(0, 9), other = C(0, 1);
  set(t, { a: [other, C(3, 3)], b: filler(), c: filler() }); t.g.draw.push(good);
  t.act('a', { t: 'draw' }); assert.equal(t.view('a').drew, good.id); assert.equal(t.view('b').drew, null); assert.deepEqual(t.view('a').can, [good.id]);
  t.act('a', { t: 'play', card: other.id }); t.act('a', { t: 'draw' }); assert.equal(t.g.hands.a.length, 3);
  t.act('a', { t: 'pass' }); assert.equal(t.g.turn, 'b');
  set(t, { a: [C(3, 3), C(3, 4)] }); t.g.draw.push(C(2, 8));
  t.act('a', { t: 'draw' }); assert.equal(t.g.turn, 'b');
});

test('last card: say it, or be caught and draw two', () => {
  const t = table(3), go = () => { const x = C(0, 1); set(t, { a: [x, C(3, 3)], b: filler(), c: filler() }); t.act('a', { t: 'play', card: x.id }); };
  go(); t.act('b', { t: 'catch', who: 'a' }); assert.equal(t.g.hands.a.length, 1, 'nobody can catch in the first moment');
  t.ctx.pass(1300); t.act('b', { t: 'catch', who: 'a' }); t.act('c', { t: 'catch', who: 'a' }); assert.equal(t.g.hands.a.length, 3, 'caught once, not twice');
  go(); t.act('a', { t: 'say' }); t.ctx.pass(1300); t.act('b', { t: 'catch', who: 'a' }); assert.equal(t.g.hands.a.length, 1); assert.equal(t.view('b').seats[0].said, true);
  go(); t.ctx.pass(6100); t.act('b', { t: 'catch', who: 'a' }); assert.equal(t.g.hands.a.length, 1, 'too late');
});

test('discards are shuffled back in, and with no cards anywhere the hand still ends', () => {
  const t = table(3); set(t, { a: [C(3, 3), C(3, 4)], b: [C(3, 3)], c: [C(3, 3), C(3, 4), C(3, 6)] });
  t.g.draw = []; t.g.pile = [C(2, 1), C(2, 2), C(0, 5)];
  t.act('a', { t: 'draw' }); assert.equal(t.g.hands.a.length, 3); assert.equal(t.g.pile.length, 1); assert.equal(t.g.draw.length, 1);
  t.g.draw = [];
  for (const id of ['b', 'c', 'a']) t.act(id, { t: 'draw' });
  assert.equal(t.g.phase, 'won'); assert.deepEqual(t.g.table.map(r => [r.id, r.place, r.pts]), [['b', 1, 6], ['a', 2, 4], ['c', 2, 4]]);
});

test('missed turns: the server draws, then plays for you until you’re back', () => {
  const t = table(2); set(t, { a: [C(3, 3), C(3, 4)], b: filler() });
  t.g.hands.b = Array.from({ length: 30 }, () => C(3, 8));
  t.g.turn = 'a'; t.g.missed.a = 1; t.ctx.pass(20000);
  assert.equal(t.view('b').seats[0].auto, true); assert.equal(t.g.hands.a.length, 3);
  t.act('a', { t: 'back' }); assert.equal(t.view('b').seats[0].auto, false); assert.equal(t.g.missed.a, 0);
});

test('a hand stops after six minutes, and everyone idle still finishes the game', () => {
  const t = table(4); set(t, Object.fromEntries('abcd'.split('').map((id, i) => [id, Array.from({ length: 3 + i }, () => C(3, 3))])));
  t.act('a', { t: 'nothing' }); t.g.timer && t.ctx.cancel(t.g.timer); t.ctx.pass(360000);
  assert.equal(t.g.table[0].id, 'a'); assert.equal(t.g.why, 'time');
  t.ctx.pass(3600000); assert.ok(t.ctx.result); assert.equal(t.ctx.result.flat().length, 4); assert.equal(t.g.hand, 3);
});

test('leaving on your turn hands it on and puts the cards back', () => {
  for (const dir of [1, -1]) {
    const t = table(3), n = total(t.g); t.g.turn = 'a'; t.g.dir = dir;
    t.ctx.players = t.ctx.players.filter(p => p.id !== 'a'); shed.leave(t.ctx, t.g, 'a');
    assert.equal(t.g.turn, dir > 0 ? 'b' : 'c'); assert.equal(total(t.g), n);
    t.ctx.pass(3600000); assert.equal(t.ctx.result.flat().length, 2);
  }
});

test('over the wire: only your own cards, never the draw pile', async () => {
  const ps = await party(3); const [a, b] = ps;
  await a.act('start', { game: 'shed' }); await until(() => ps.every(p => p.view));
  const w = await member(await user('Watcher'), a.code); await until(() => w.view);
  await until(() => a.view.phase === 'play');
  for (const p of [...ps, w]) {
    assert.equal(p.view.mine && p.view.mine.length, p === w ? null : 7);
    const { mine, can, drew, ...rest } = p.view, text = JSON.stringify(rest);
    for (const o of ps) if (o !== p) for (const c of o.view.mine) assert.ok(!text.includes(`"id":${c.id},`), 'someone else’s card leaked');
    assert.equal(typeof p.view.deck, 'number'); assert.equal((text.match(/"v":/g) || []).length, p.view.pile.length + (p.view.last.card ? 1 : 0));
  }
  await w.play({ t: 'draw' });
  const now = ps.find(p => p.id === a.view.turn), n = now.view.mine.length;
  await now.play({ t: 'draw' }); await until(() => now.view.mine.length === n + 1);
  await call(null, '/api/party/leave', { code: b.code, token: b.token }); await until(() => a.view.seats.length === 2);
  await until(() => a.party.result, 50000, 'an idle game to end'); assert.equal(a.party.result.places.length, 2);
});
