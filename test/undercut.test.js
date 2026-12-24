'use strict';
// Undercut: the real physics and bots race here without a browser, and the friends' rooms run on the real server.
const test = require('node:test'), assert = require('node:assert'), H = require('./helper');
const { wifi } = require('../lib/net');
const load = f => import('../undercut/web/' + f + '.js');
const post = (p, b) => H.call(null, '/api/play/' + p, b);
const rules = async o => ({ ...(await load('race')).RULES, ...o });

for (const [track, kind, weather] of [[0, 0, 0], [1, 1, 2], [1, 0, 1], [2, 0, 1], [2, 1, 0]]) test(`bots finish a race: track ${track}, car ${kind}, weather ${weather}`, async () => {
  const { Race, makeGrid, results } = await load('race'), R = await rules({ track, kind, weather, size: 6, teams: 1 });
  const race = new Race(R, 11, makeGrid(R, [], 11), -1); race.own(null); while (!race.over && race.W.time < 900) race.advance(.5);
  const r = results(race); assert.ok(r.rows.filter(c => c.done).length >= 5, 'nearly all finish'); assert.equal(r.teams[0] + r.teams[1], r.rows.reduce((a, c) => a + c.points, 0)); assert.equal(race.W.cars.filter(c => c.team).length, 3);
});
test('crashing breaks the part that was hit, and a pit stop mends it', async () => {
  const S = await load('sim'), { track } = await load('track'), t = track(0), W = { t, time: 1, laps: 3, go: true, wear: 0, rain: 0, wet: 0, cars: [] };
  const a = S.onGrid(t, S.makeCar(0, 'gt', { mine: true }), 0), b = S.onGrid(t, S.makeCar(1, 'gt', { mine: true }), 0); W.cars = [a, b];
  a.vx = 14; b.x += Math.sin(a.a) * 4.75 - Math.cos(a.a) * 1.2; b.z += Math.cos(a.a) * 4.75 + Math.sin(a.a) * 1.2; S.tick(W); // a runs into the back of b with its front right corner
  assert.ok(a.hurt.w[1] > .05 && a.hurt.w[1] > a.hurt.w[0] * 5, 'front right is hurt most'); assert.ok(a.hurt.front > .2); assert.ok(b.hurt.rear > .1);
  a.hurt.w[1] = 1; a.next = 2; a.pit = 2; a.wait = .001; S.tick(W); S.tick(W); assert.equal(a.hurt.w[1], 0); assert.equal(a.tyre, 2);
  a.hurt.w[0] = a.hurt.w[1] = 1; a.pit = 0; S.tick(W); assert.ok(a.out > 0, 'two wheels gone is the end of the race');
});
test('the right tyre depends on the weather', async () => { const { bestTyre } = await load('sim'); assert.equal(bestTyre(0, 1, 5), 0); assert.equal(bestTyre(.45, 3, 5), 3); assert.equal(bestTyre(1, 3, 5), 4); });
test('teams are evened up and nobody is left off the grid', async () => {
  const { makeGrid, goodGrid } = await load('race'), R = await rules({ teams: 1, size: 4 });
  const g = makeGrid(R, Array.from({ length: 8 }, (_, seat) => ({ seat, name: 'P' + seat, team: 0, paint: seat, tyre: -1 })), 3);
  assert.equal(g.length, 12); assert.ok(goodGrid(g)); assert.equal(g.filter(e => e.team).length, 6); assert.equal(new Set(g.map(e => e.seat)).size, 9);
});
test('two browsers see the same race, and one takes over when the other leaves', async () => {
  const { Race, makeGrid } = await load('race'), R = await rules({ size: 4 }), grid = makeGrid(R, [0, 1].map(seat => ({ seat, name: 'P' + seat, team: 0, paint: seat, tyre: 1 })), 5), a = new Race(R, 5, grid, 0), b = new Race(R, 5, grid, 1);
  let here = [0, 1]; const run = secs => { for (let i = 0; i < secs * 30; i++) for (const [me, you, s] of [[a, b, 0], [b, a, 1]]) { if (!here.includes(s)) continue; me.own(here, here[0]); if (me.me) me.me.input = { steer: 0, gas: .3, brake: 0, angle: null }; me.advance(1 / 30); if (here.length > 1 && i % 3) you.hear(s, JSON.parse(JSON.stringify(me.pack())), here[0]); } };
  run(16); assert.ok(Math.abs(a.W.time - b.W.time) < .1); for (const c of a.W.cars) { const d = b.W.cars[c.id]; assert.ok(Math.hypot(c.x - d.x, c.z - d.z) < 1 + c.vx * .06, 'car ' + c.id); assert.notEqual(c.mine, d.mine); }
  assert.equal(a.W.cars.filter(c => c.mine).length, 3, 'the host runs the bots'); here = [0]; run(6); assert.ok(a.W.cars.every(c => c.mine && c.prog > 60), 'the host drives for a friend who drops out'); b.late = true; b.seen = 0; for (const c of b.W.cars) { c.mine = false; c.net = null; c.full = 0; c.x = c.z = 0; } here = [0, 1]; const was = a.W.cars[b.me.id].prog; run(2); assert.ok(b.me.prog > was, 'from where it was'); assert.ok(b.me.mine && !a.W.cars[b.me.id].mine, 'and gives the car back'); assert.ok(b.me.vx > 5, 'still moving');
  here = [1]; run(10); assert.ok(b.W.cars.every(c => c.mine)); assert.ok(b.W.cars.every(c => c.prog > 100));
  b.hear(0, { t: 's', q: NaN, c: [], f: [] }, 1); b.hear(0, { t: 's', q: 1, c: [[99], 'x', null], f: [[1]] }, 1); // rubbish is ignored
});
test('a time trial goes on for good, and the ghost drives your best lap', async () => {
  const { Race, makeGrid } = await load('race'), { Ghost, goodBest } = await load('ghost'), R = await rules({ trial: 1, size: 1, level: 2 }), race = new Race(R, 3, makeGrid(R, [{ seat: 0, name: 'Ann', team: 0, paint: 0, tyre: 0 }], 3), 0), W = race.W, c = race.me, seen = [], g = new Ghost({ t: 'rubbish' });
  assert.equal(W.cars.length, 1); assert.equal(g.best, null); race.own(null); race.self = () => true; const news = []; while (c.laps < 5 && W.time < 500) { race.advance(1 / 30); if (g.step(W, c)) news.push(c.lapTimes.length); if (c.laps) seen.push([c.laps, W.time - c.lapAt, c.x, c.z]); }
  assert.equal(c.lapTimes.length, 4); assert.ok(!race.over && !c.done); assert.equal(news[0], 1, 'the first lap is a best'); assert.equal(g.best.t, Math.min(...c.lapTimes)); const n = c.lapTimes.indexOf(g.best.t) + 1;
  for (const [lap, t, x, z] of seen) if (lap === n && t < g.best.t) { const p = g.at(t); assert.ok(Math.hypot(p.x - x, p.z - z) < .5, 'the ghost is where the car was at ' + t); }
  assert.equal(g.at(g.best.t + 1), null); const half = g.best.rows[g.best.rows.length >> 1]; assert.ok(Math.abs(g.gap(half[0] + 1, half[4]) - 1) < .02, 'a second slower is a second behind'); assert.ok(goodBest(JSON.parse(JSON.stringify(g.best)))); assert.ok(JSON.stringify(g.best).length < 60000, 'small enough to keep');
});
test('racing rooms: listed on the same Wi-Fi, up to 8, direct lines are private, and seats in a race are not reused', async () => {
  const a = await post('create', { game: 'undercut', name: 'Ann' }); const near = async () => (await H.call(null, '/api/play/near?game=undercut')).rooms; assert.equal((await near()).length, 0, 'not listed until the host is connected');
  const listen = async p => { const r = await fetch(`${H.BASE}/api/play/events?code=${a.code}&token=${p.token}`), rd = r.body.getReader(), o = { got: '', stop: () => rd.cancel() }; (async () => { try { for (;;) { const c = await rd.read(); if (c.done) break; o.got += new TextDecoder().decode(c.value); } } catch {} })(); await H.sleep(60); return o; };
  const la = await listen(a), join = name => post('join', { game: 'undercut', code: a.code, name }), b = await join('Ben'), c = await join('Cat'), lb = await listen(b), lc = await listen(c), say = (p, data) => post('send', { code: a.code, token: p.token, data });
  assert.deepEqual(await near(), [{ code: a.code, players: ['Ann', 'Ben', 'Cat'], racing: false }]);
  await say(a, { t: 'rtc', to: 1, sdp: 'secret' }); await say(a, { t: 'go', g: [{ seat: 0 }, { seat: 1 }, { seat: 2 }] }); await H.sleep(60); assert.match(lb.got, /secret/); assert.doesNotMatch(lc.got, /secret/); assert.equal((await near())[0].racing, true);
  await post('leave', { code: a.code, token: b.token }); assert.equal((await join('Dan')).seat, 3, 'seat 1 is in this race'); await say(a, { t: 'end' }); assert.equal((await join('Eve')).seat, 1); for (const l of [la, lb, lc]) await l.stop();
});
test('the same home is recognised, and different ones are kept apart', () => {
  assert.equal(wifi('192.168.1.5'), wifi('10.0.0.9')); assert.equal(wifi('2a00:23c6:12:4500::1'), wifi('2a00:23c6:0012:4500:aaaa:bbbb:cccc:dddd')); assert.notEqual(wifi('2a00:23c6:12:4500::1'), wifi('2a00:23c6:12:4501::1')); assert.notEqual(wifi('81.2.69.160'), wifi('81.2.69.161')); assert.equal(wifi('2a00::1'), wifi('2a00:0:0:0:5::9'));
});
test('a championship: qualify and race on every track, with points that add up, and a friend who joins half-way', async () => {
  const { Race, firstStage, nextStage, tally, rank, results, settle, goodGrid, goodRules } = await load('race'), R = await rules({ size: 4 }), ann = { seat: 0, name: 'Ann', team: 0, paint: 0, tyre: -1 }, ben = { seat: 3, name: 'Ben', team: 0, paint: 4, tyre: 2 };
  let st = firstStage(R, [ann], 7), n = 0, seen = [], people = [ann], sum = 0;
  while (st) {
    assert.ok(goodRules(st.R) && goodGrid(st.grid), 'fit to send'); assert.equal(st.grid.reduce((a, e) => a + e.pts, 0), sum); assert.equal(new Set(st.grid.map(e => e.num)).size, 4); seen.push([st.R.track, st.R.quali]);
    const race = new Race(st.R, 20 + n, st.grid, 0); race.self = () => true; race.own(null); while (!race.over && race.W.time < 900) race.advance(1);
    const r = results(race), o = JSON.parse(JSON.stringify(tally(race))); sum += r.rows.reduce((a, x) => a + x.points, 0); if (st.R.quali) { assert.equal(sum, st.grid.reduce((a, e) => a + e.pts, 0), 'no points for qualifying'); assert.ok(r.rows[0].best && r.rows.every((x, i) => !i || (x.best || 1e9) >= (r.rows[i - 1].best || 1e9))); }
    const far = new Race(st.R, 20 + n, st.grid, -1); settle(far, o); assert.deepEqual(rank(far).map(c => c.id), rank(race).map(c => c.id), 'friends see the same result'); assert.deepEqual(results(far).rows.map(x => x.total), r.rows.map(x => x.total));
    if (++n === 3) people = [ann, ben]; const next = nextStage(st.R, st.grid, o, people, 30 + n); if (next && !next.R.quali) assert.deepEqual(next.grid.map(e => e.num), r.rows.map(x => st.grid[x.id].num), 'the grid is the qualifying order'); if (n === 3) { assert.equal(next.grid.length, 4); assert.equal(next.grid.find(e => e.seat === 3).tyre, 2); } st = next;
  }
  assert.deepEqual(seen, [[0, 1], [0, 0], [1, 1], [1, 0], [2, 1], [2, 0]]);
});
test('in qualifying cars can’t touch, and stopping early keeps your lap', async () => {
  const { Race, firstStage, rank } = await load('race'), st = firstStage(await rules({ size: 4 }), [{ seat: 0, name: 'Ann', team: 0, paint: 0, tyre: -1 }], 2), race = new Race(st.R, 2, st.grid, 0), [a, b] = race.W.cars; race.self = () => true; race.own(null);
  assert.equal(race.me.id, 0, 'people go out first'); Object.assign(b, { x: a.x, z: a.z, s: a.s, i: a.i, last: a.s, prog: a.prog }); race.advance(1); assert.equal(a.hit, null);
  while (race.me.laps < 2) race.advance(.5); race.me.done = race.W.time; const best = race.me.best; race.advance(1.5); assert.ok(!race.over, 'the others carry on'); while (!race.over && race.W.time < 900) race.advance(1); assert.ok(race.me.best === best && best > 0); assert.ok(rank(race).every(c => c.best));
});
