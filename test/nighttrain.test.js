'use strict';
// Night Train: the real rules and bot mates play here without a browser, and the friends' rooms run on the real server.
const test = require('node:test'), assert = require('node:assert');
const load = f => import('../nighttrain/web/' + f + '.js');
const who = n => Array.from({ length: n }, (_, seat) => ({ seat, name: 'P' + seat }));
const still = { x: 0, y: 0, act: false, leave: false, aim: null };

// a world that has left the station, with nobody coming unless the test sends them
async function running(n = 1, more = {}) {
  const S = await load('sim'), W = S.newWorld({ hard: 1, crew: who(n), seed: 5, ...more });
  while (W.phase !== 'run') S.step(W, .1, true); W.calm = 1e9;
  const go = (secs, input = {}, seat = 0) => { for (let t = 0; t < secs; t += 1 / 30) { const c = W.crew.find(c => c.seat === seat); for (const e of S.control(W, c, { ...still, ...input }, 1 / 30)) S.doEvent(W, seat, e); S.step(W, 1 / 30, true); } };
  const at = (name, seat = 0) => { const c = W.crew.find(c => c.seat === seat), s = S.STATIONS[name]; c.x = s.x; c.y = s.l ? S.ROOF : 0; return c; };
  return { S, W, go, at };
}

test('coal makes pressure, and too much of it blows the valve', async () => {
  const { W, go, at } = await running(); W.press = 40; at('coal'); go(.1, { act: true }); assert.equal(W.crew[0].carry, 'coal');
  at('boiler'); go(.1); go(.1, { act: true }); assert.equal(W.crew[0].carry, null); assert.ok(W.press > 52 && W.press < 60, 'pressure ' + W.press);
  W.press = 95; at('coal'); go(.1); go(.1, { act: true }); at('boiler'); go(.1); go(.1, { act: true }); assert.ok(W.press < 80, 'the valve blew'); assert.equal(W.fires.length, 1, 'and something caught fire');
});
test('a cold boiler lets the Dark take the train from the back, and the tender is the end', async () => {
  const { S, W, go } = await running(); W.press = 0; let took = [];
  for (let i = 0; i < 400 && W.phase === 'run'; i++) { const n = W.cars.length; go(1); W.press = 0; if (W.cars.length < n) took.push(W.cars[0]); }
  assert.deepEqual(took, [1, 2, 3]); assert.equal(W.phase, 'lost'); assert.ok(W.crew[0].x > S.PITCH * 3, 'nobody is left behind in the Dark');
});
test('a plank mends one hole, and holes slow the train', async () => {
  const { S, W, go, at } = await running(); const fast = S.speed(W); S.hole(W, 400, 0); S.hole(W, 440, 0); assert.ok(S.speed(W) < fast); at('planks'); go(.1, { act: true }); assert.equal(W.crew[0].carry, 'plank');
  W.crew[0].x = 400; go(.1); go(.5, { act: true }); assert.equal(W.holes.length, 2, 'it takes a moment'); go(1.2, { act: true }); assert.equal(W.holes.length, 1); assert.equal(W.crew[0].carry, null);
});
test('fire grows, spreads and hurts, and water puts it out', async () => {
  const { S, W, go, at } = await running(); S.fire(W, 640, 0); W.crew[0].x = 640; go(3); assert.ok(W.crew[0].hp < 90); W.crew[0].x = 100; go(35); assert.ok(W.fires.length > 1, 'it spreads'); assert.ok(W.holes.length > 0, 'and burns through');
  W.fires.length = 1; at('water'); go(.1, { act: true }); W.crew[0].x = W.fires[0].x; go(.1); go(.1, { act: true }); assert.equal(W.fires.length, 0);
});
test('creatures shrug off shots in the dark, and the lamp shows them and slows them', async () => {
  const { S, W } = await running(); const m = S.foe(W, 'jelly', 700, 330), full = m.hp; assert.equal(S.lit(W, m), false); S.doEvent(W, 0, ['h', m.id, 10]); const dark = full - m.hp; assert.ok(dark < 5);
  const c = W.crew[0]; S.control(W, c, still, .03); c.man = 'lamp'; c.aim = Math.atan2(330 - S.STATIONS.lamp.gy, 700 - S.STATIONS.lamp.x); W.lamp = c.aim; assert.equal(S.lit(W, m), true); const hp = m.hp; S.doEvent(W, 0, ['h', m.id, 10]); assert.equal(hp - m.hp, 10);
});
test('taking a gun, aiming, firing until it is too hot, and letting go', async () => {
  const { S, W, go, at } = await running(); const c = at('mid'); go(.1, { act: true }); assert.equal(c.man, 'mid'); const m = S.foe(W, 'jelly', c.x, 200); m.hp = 500; const x = c.x;
  go(1, { act: true, aim: Math.PI / 2, x: 1 }); assert.equal(c.x, x, 'you stay at the gun'); assert.ok(m.hp < 500, 'hits: ' + m.hp); go(6, { act: true, aim: Math.PI / 2 }); assert.ok(W.guns.mid.hot > 0 || W.guns.mid.heat > .5); go(.1, { leave: true }); assert.equal(c.man, null);
});
test('two people reach for the same gun: one gets it', async () => {
  const { W, go, at } = await running(2); at('mid', 0); at('mid', 1); W.crew[0].man = W.crew[1].man = 'mid'; go(.1); go(.1, {}, 1); assert.equal(W.crew[0].man, 'mid'); assert.equal(W.crew[1].man, null);
});
test('a runner gets in at the back, walks through the train and can be hit with the shovel', async () => {
  const { S, W, go } = await running(); W.crew[0].x = 860; const r = S.foe(W, 'runner', -200, 0); go(6); assert.equal(r.aboard, true); assert.ok(r.x > 60, 'it walks on: ' + r.x);
  W.crew[0].x = r.x + 20; const hp = r.hp; go(.5, { act: true }); assert.ok(r.hp < hp); go(4, { act: true, x: Math.sign(r.x - W.crew[0].x) * .2 }); assert.ok(!W.foes.includes(r), 'three or four hits'); assert.equal(W.crew[0].n.foes, 1);
});
test('a knocked-out mate is helped up, or gets up in the end', async () => {
  const { S, W, go } = await running(2); const [a, b] = W.crew; b.x = 300; a.x = 305; S.hurt(W, b, 500); assert.ok(b.down > 0); go(.1); go(1.6, { act: true }); assert.equal(b.down, 0); assert.ok(b.hp >= 50);
  S.hurt(W, b, 500); a.x = 900; go(16); assert.equal(b.down, 0); assert.ok(b.hp > 0 && b.hp < 60);
});
test('climbing: the ladder is found from close by, and there is no walking in mid-air', async () => {
  const { S, W, go } = await running(); const c = W.crew[0]; c.x = S.ladder(2) + 30; go(1.2, { y: 1 }); assert.equal(c.y, S.ROOF); c.x = S.ladder(2); go(.15, { y: -1 }); assert.ok(c.y > 0 && c.y < S.ROOF); const x = c.x; go(.1, { x: 1 }); assert.ok(Math.abs(c.x - x) < 3); go(1, { y: -1 }); assert.equal(c.y, 0);
});
test('at a station everything is mended and most votes win', async () => {
  const { S, W, go } = await running(3); S.hole(W, 400, 0); S.fire(W, 500, 0); W.dist = S.LEGS[0].len; go(.2); assert.equal(W.phase, 'stop'); assert.equal(W.holes.length + W.fires.length, 0); assert.equal(W.cards.length, 3);
  S.doEvent(W, 0, ['v', 1]); S.doEvent(W, 1, ['v', 2]); S.doEvent(W, 2, ['v', 2]); const pick = W.cards[2]; go(5); assert.deepEqual(W.ups, [pick]); assert.equal(W.leg, 1); go(6); assert.equal(W.phase, 'run');
});
test('nobody votes: the train leaves all the same. And a lost carriage can be bought back', async () => {
  const { S, W, go } = await running(1); W.cars = [2, 3, 4]; W.dist = S.LEGS[0].len; go(.2); assert.ok(W.cards.includes('van')); S.doEvent(W, 0, ['v', W.cards.indexOf('van')]); go(5); assert.equal(W.cars.length, 5 - 1); W.dist = S.LEGS[1].len; go(40); assert.equal(W.leg, 2);
});
test('the Black Engine: cannons first, then the firebox, then Morning', async () => {
  const { S, W, go } = await running(1); W.leg = 5; W.dist = S.LEGS[5].len * .3; W.calm = 1e9; go(6); W.press = 80; assert.ok(W.boss); W.gap = 100;
  const [a, b, c, heart] = [-1, -2, -3, -4], full = W.boss.hp[3]; S.doEvent(W, 0, ['h', heart, 50]); assert.equal(W.boss.hp[3], full, 'shut');
  for (const p of [a, b, c]) for (let i = 0; i < 40; i++) S.doEvent(W, 0, ['h', p, 50]); assert.deepEqual(W.boss.hp.slice(0, 3), [0, 0, 0]); for (let i = 0; i < 40; i++) S.doEvent(W, 0, ['h', heart, 50]); assert.equal(W.boss.hp[3], 0);
  for (let i = 0; i < 300 && W.phase === 'run'; i++) { go(1); W.press = 80; W.fires = []; W.holes = []; } assert.equal(W.phase, 'won');
});
test('the train can’t outrun the Black Engine', async () => {
  const { S, W, go } = await running(1); W.leg = 5; W.dist = S.LEGS[5].len * .8; for (let i = 0; i < 60; i++) { go(1); W.press = 80; W.fires = []; W.holes = []; W.gap = 100; W.crew[0].hp = 100; } assert.equal(W.phase, 'run'); assert.ok(W.dist < S.LEGS[5].len);
});
test('a rock on the line does harm unless it is shot, and the Hand holds the train back', async () => {
  const { S, W, go } = await running(1); S.foe(W, 'rock'); const p = W.press; go(14); assert.equal(W.foes.length, 0); assert.ok(W.holes.length > 0 && W.press < p - 15);
  W.holes = []; const v = S.speed(W), h = S.foe(W, 'hand'); go(4); assert.ok(h.on); assert.ok(S.speed(W) < v * .75);
});
test('a snapshot carries the whole world, stays small, and joins up smoothly', async () => {
  const { S, W, go } = await running(4); for (let i = 0; i < 22; i++) S.foe(W, ['moth', 'runner', 'jelly'][i % 3], i * 40, 250); for (let i = 0; i < 12; i++) S.hole(W, 60 + i * 70, i % 2); for (let i = 0; i < 8; i++) S.fire(W, 90 + i * 100, i % 2); W.ups = ['shell', 'grease']; go(.5);
  const text = JSON.stringify(S.pack(W)); assert.ok(text.length < 3500, text.length + ' characters'); const V = S.newWorld({ hard: 1, crew: who(4), seed: 1 }); assert.ok(S.unpack(V, JSON.parse(text)));
  for (const k of ['phase', 'leg', 'ups', 'cars']) assert.deepEqual(V[k], W[k], k); assert.equal(V.foes.length, W.foes.length); assert.equal(V.holes.length, W.holes.length); assert.ok(Math.abs(V.press - W.press) < 1); assert.equal(JSON.stringify(S.pack(V)).length, text.length);
  const f = V.foes[0]; W.foes[0].x += 30; S.unpack(V, JSON.parse(JSON.stringify(S.pack(W)))); assert.equal(V.foes[0], f, 'the same creature'); assert.ok(Math.abs(f.x + f.ox - (W.foes[0].x - 30)) < 1, 'drawn where it was, then slides over');
});
test('rubbish from another browser changes nothing', async () => {
  const { S, W, go } = await running(2); S.hole(W, 400, 0); S.foe(W, 'moth', 100, 200); const before = JSON.stringify(S.pack(W));
  for (const e of [null, 5, [], ['h'], ['h', 1, NaN], ['h', 1, 1e9], ['h', 99, 5], ['p', 'x'], ['w', Infinity, 0], ['v', 0], ['v', 9], ['r', 7], ['s', null, 0, 1], ['c', 50], ['zz', 1]]) if (!(e && e[0] === 'c')) S.doEvent(W, 1, e);
  assert.equal(JSON.stringify(S.pack(W)), before); S.doEvent(W, 1, ['c', 50]); assert.ok(W.press <= 100 && W.press > 0); S.hear(W, 1, [NaN, 'x', {}, null]); S.hear(W, 1, [1e12, -5, 1, 0, 0, 0, 0]); assert.ok(W.crew[1].x < 1000 && W.crew[1].y >= 0); assert.equal(S.unpack(W, { nonsense: 1 }), false); assert.equal(S.unpack(W, null), false); go(1); for (const v of [W.press, W.gap, W.dist, ...W.crew.flatMap(c => [c.x, c.y, c.hp])]) assert.ok(Number.isFinite(v));
});
// a whole run played by bots, as fast as the computer can
async function run(bots, hard, seed, idle) {
  const S = await load('sim'), { think } = await load('bots'), W = S.newWorld({ hard, seed, crew: who(bots).map(c => ({ ...c, bot: true })) }), dt = 1 / 20;
  while (W.t < 1500 && W.phase !== 'won' && W.phase !== 'lost') { for (const c of W.crew) for (const e of S.control(W, c, idle ? still : think(W, c, dt), dt)) S.doEvent(W, c.seat, e); S.step(W, dt, true); }
  return W;
}
test('four bot mates reach Morning on Easy, in about a quarter of an hour', async () => {
  let won = 0; for (const seed of [1, 2, 3, 4]) { const W = await run(4, 0, seed); won += W.phase === 'won'; if (W.phase === 'won') assert.ok(W.t > 600 && W.t < 1100, 'seconds: ' + W.t); assert.ok(W.crew.every(c => c.n.coal + c.n.foes + c.n.holes + c.n.fires > 5), 'everyone does something'); } assert.ok(won >= 3, won + ' of 4');
});
test('one alone can do it on Easy', async () => { let won = 0; for (const seed of [1, 2, 3, 4, 5]) won += (await run(1, 0, seed)).phase === 'won'; assert.ok(won >= 3, won + ' of 5'); });
test('the levels are what they say, for one as for four', async () => {
  const won = async (n, hard, runs = n > 1 ? 16 : 30) => { let w = 0; for (let seed = 1; seed <= runs; seed++) w += (await run(n, hard, seed)).phase === 'won'; return w; }, one = [await won(1, 0), await won(1, 1), await won(1, 2)], four = [await won(4, 1), await won(4, 2)], got = JSON.stringify([one, four]);
  assert.ok(one[0] >= 26 && one[0] > one[1] && one[1] > one[2] && one[2] >= 5, 'alone: ' + got); assert.ok(four[0] >= 10 && four[0] > four[1] && four[1] >= 3, 'four: ' + got);
});
test('a crew that does nothing loses within four minutes', async () => { const W = await run(2, 1, 3, true); assert.equal(W.phase, 'lost'); assert.ok(W.t < 240, 'seconds: ' + W.t); });
test('whenever the button says “Hit it”, the hit counts', async () => {
  const { S, W, go } = await running(); const h = S.foe(W, 'hand'); go(5); let tried = 0;
  for (let x = 20; x < 60; x += .3) { W.crew[0].x = x; const o = S.offer(W, W.crew[0]); if (!o || o.text !== 'Hit it') continue; tried++; h.hp = 500; W.crew[0].swing = 0; for (const e of S.control(W, W.crew[0], { ...still, act: true }, .001)) S.doEvent(W, 0, e); assert.ok(h.hp < 500, 'at ' + x); } assert.ok(tried > 20);
});
// ------------------------------------------------------------------ friends
const H = require('./helper'), play = require('../lib/play'), post = (p, b) => H.call(null, '/api/play/' + p, b);
// a stand-in for one WebSocket of lib/play.js
function lane(p) { const o = { got: [], open: true }, l = play.fast(new URLSearchParams({ code: p.code, token: p.token }), { send: d => o.got.push(JSON.parse(d)), close: () => { o.open = false; } }); return Object.assign(o, { say: m => l.message(typeof m === 'string' ? m : JSON.stringify(m)), drop: () => l.closed() }); }
const listen = async p => { const r = await fetch(`${H.BASE}/api/play/events?code=${p.code}&token=${p.token}`), rd = r.body.getReader(), o = { got: '', stop: () => rd.cancel() }; (async () => { try { for (;;) { const c = await rd.read(); if (c.done) break; o.got += Buffer.from(c.value); } } catch {} })(); await H.sleep(60); return o; };

test('four fit on a train, and a free place can be taken in the middle of a run', async () => {
  const a = await post('create', { game: 'nighttrain', name: 'Ann' }), join = name => post('join', { game: 'nighttrain', code: a.code, name }); assert.ok(a.ok);
  assert.deepEqual([(await join('Ben')).seat, (await join('Cat')).seat], [1, 2]); const d = await join('Dan'); assert.equal(d.seat, 3); assert.match((await join('Eve')).error, /full/);
  await post('send', { code: a.code, token: a.token, data: { t: 'go', s: 5 } }); await post('leave', { code: d.code, token: d.token }); assert.equal((await join('Fay')).seat, 3);
  const r = await post('create', { game: 'undercut', name: 'R' }); for (let i = 1; i < 8; i++) assert.ok((await post('join', { game: 'undercut', code: r.code, name: 'R' + i })).ok); assert.equal((await post('join', { game: 'undercut', code: r.code, name: 'X' })).ok, false);
});
test('the quick lane: straight to the people named, by event stream to those without one, and nothing for outsiders', async () => {
  const a = await post('create', { game: 'nighttrain', name: 'Ann' }), join = name => post('join', { game: 'nighttrain', code: a.code, name }), b = await join('Ben'), c = await join('Cat'), lc = await listen(c), A = lane(a), B = lane(b);
  A.say({ to: [1, 2], d: { t: 's', q: 1 } }); assert.deepEqual(B.got, [{ from: 0, data: { t: 's', q: 1 } }]); await H.sleep(40); assert.match(lc.got, /"q":1/); A.say({ to: [2], d: { t: 's', q: 2 } }); assert.equal(B.got.length, 1);
  const x = lane({ code: a.code, token: 'f'.repeat(48) }); assert.equal(x.open, false); x.say({ to: [0, 1], d: { t: 's' } }); assert.equal(B.got.length, 1); assert.equal(lane({ code: 'ZZZZZ', token: a.token }).open, false);
  for (const m of ['nope', '5', 'null', '{"to":1,"d":{"t":"s"}}', { to: [1], d: { t: 'go' } }, { to: [1], d: null }, { to: [1], d: { t: 's', x: 'y'.repeat(9000) } }]) A.say(m); assert.equal(B.got.length, 1, 'junk and lobby messages don’t go this way');
  for (let i = 0; i < 300; i++) A.say({ to: [1], d: { t: 's', i } }); assert.ok(B.got.length < 80, 'floods are cut'); const B2 = lane(b); assert.equal(B.open, false, 'a second one takes over'); B.drop(); await H.sleep(1100); A.say({ to: [1], d: { t: 's', q: 9 } }); assert.equal(B2.got.length, 1, 'closing the old one doesn’t matter');
  assert.ok(!JSON.stringify(play.pack(play.rooms.get(a.code))).includes('fast')); await post('leave', { code: b.code, token: b.token }); assert.equal(B2.open, false); lc.stop();
});

// three browsers' worth of the game, joined by messages that get lost, doubled and delayed
async function friends(n, slow = 1) {
  const S = await load('sim'), { Crew } = await load('crew'), all = Array.from({ length: n }, (_, seat) => ({ seat, crew: new Crew(seat), on: true, in: { ...still } })), here = () => all.filter(p => p.on).map(p => ({ seat: p.seat, name: 'P' + p.seat })), post = []; let tick = 0;
  all[0].crew.begin({ hard: 1, seed: 4, mates: 0 }, here());
  const go = secs => { for (let i = 0; i < secs * 30; i++) { tick++; for (const p of all) if (p.on) { p.crew.frame(1 / 30, p.in, here(), tick * 33); if (tick % (2 * slow) === p.seat % 2 && p.crew.W) { const m = JSON.stringify(p.crew.tell()); for (const o of all) if (o !== p && o.on && (tick * 7 + p.seat * 3) % 10 > 2) { post.push([tick + 2 * slow, o, p.seat, m]); if (tick % 5 === 0) post.push([tick + 3 * slow, o, p.seat, m]); } } } for (const m of post.splice(0)) if (m[0] > tick) post.push(m); else if (m[1].on) m[1].crew.hear(m[2], JSON.parse(m[3]), tick * 33); } };
  return { S, all, go, W: i => all[i].crew.W, me: i => all[i].crew.W.crew.find(c => c.seat === i) };
}
for (const slow of [1, 4]) test(`friends see the same train, and what each does counts once (${slow === 1 ? 'fast' : 'slow'} line)`, async () => {
  const { S, all, go, W, me } = await friends(3, slow); go(5); assert.equal(W(2).phase, 'run'); for (const p of all) p.crew.W.calm = 1e9; go(1); assert.equal(W(0).crew.length, 3);
  W(0).press = 30; const b = me(1); b.x = S.STATIONS.boiler.x; b.y = 0; b.carry = 'coal'; all[1].in.act = true; go(.1); assert.equal(b.carry, null, 'your own hands don’t wait'); all[1].in.act = false; go(2); const p = W(0).press; assert.ok(p > 40 && p < 47, 'once: ' + p); assert.ok(Math.abs(W(1).press - p) < 2); assert.equal(W(2).crew[1].n.coal, 1);
  me(2).x = 300; all[2].in.x = 1; go(1); assert.ok(me(2).x > 385); all[2].in.x = 0; go(1); for (const i of [0, 1]) assert.ok(Math.abs(W(i).crew[2].x - me(2).x) < 4, 'where ' + i + ' sees them');
  const f = S.foe(W(0), 'jelly', 500, 200); f.hp = 100; go(.6); me(1).x = S.STATIONS.mid.x; me(1).y = S.ROOF; me(1).man = 'mid'; all[1].in = { ...still, act: true, aim: Math.PI / 2 }; f.tx = 490; f.ty = 180; go(3); assert.ok(W(0).foes.length === 0 || W(0).foes[0].hp < 80, 'a friend’s shots do harm');
});
test('the host leaves in the middle: the next one carries on, and a bot plays for whoever is gone', async () => {
  const { all, go, W } = await friends(3); go(12); const d = W(0).dist; all[0].on = false; go(6); assert.equal(all[1].crew.boss, true); assert.equal(all[2].crew.boss, false); assert.ok(W(1).dist > d + 60 && W(2).dist > d + 60); assert.equal(W(1).crew[0].bot, true); assert.equal(W(1).phase, 'run');
  const { Crew } = await load('crew'); all[0].crew = new Crew(0); all[0].on = true; const e = W(1).dist; go(4); assert.equal(all[0].crew.boss, false, 'back, but the one who has the world keeps it'); assert.equal(all[1].crew.boss, true); assert.ok(W(0).dist > e); assert.equal(W(1).crew[0].bot, false); const own = W(0).crew[0]; if (own.down) W(1).crew[0].down = .01; go(.5); all[0].in = { ...still, x: -1, y: -1, leave: true }; const x = own.x; go(1.5); assert.ok(own.x < x || x < 20, 'and in charge of themselves');
});
test('a friend’s hit shows on every screen', async () => { const { S, go, W } = await friends(2); go(5); for (const i of [0, 1]) W(i).calm = 1e9; const f = S.foe(W(0), 'jelly', 500, 200); f.t = 1e9; go(1); assert.equal(W(1).foes[0].ow, 0); f.hp -= 10; let seen = 0; for (let i = 0; i < 10; i++) { go(.034); seen = Math.max(seen, W(1).foes[0].ow); } assert.ok(seen > 0); });
test('a host whose phone was asleep doesn’t pull everyone back to the old train', async () => {
  const { all, go, W } = await friends(3); go(8); all[0].on = false; go(20); const d = W(1).dist; assert.equal(all[1].crew.boss, true); all[0].on = true; for (let i = 0; i < 60; i++) { go(.05); assert.ok(W(1).dist >= d && W(2).dist >= d - 5, 'back to ' + W(2).dist + ' from ' + d); }
  assert.deepEqual(all.map(p => p.crew.boss), [false, true, false]); assert.ok(Math.abs(W(0).dist - W(1).dist) < 8);
});
