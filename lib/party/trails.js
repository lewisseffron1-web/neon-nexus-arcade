'use strict';
/**
 * Light Trails. The server moves every bike on a grid; browsers only send turns.
 * A bike is its corners `v` ([step, x, y, dir]) plus `n`, how many steps it has taken, so a tick only
 * has to say who did something other than carry straight on:
 *   event 't': [tick, msPerTick, ...changes], a change being ['t', bike, step, x, y, dir, n, turnNo], ['s', bike] (held up) or ['x', bike] (out)
 */
const ROUNDS = 7, WINS = 3, COUNT = 3400, SHOW = 3600;
const PERIOD = 26, GAP = 3;     // every 26 steps the trail skips 3
const BACK = 3;                 // a turn that arrives late still happens where the rider pressed, up to 3 steps ago
const GRACE = 3;                // ticks a bike hangs at a wall before it's out, so a last-moment turn counts
const SPEEDS = [78, 73, 68, 64, 60], FASTER = 110, MAX_TICKS = 1200;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left

const last = b => b.v[b.v.length - 1];
const at = (b, n) => { const [n0, x, y, d] = last(b); return [x + DX[d] * (n - n0), y + DY[d] * (n - n0)]; }; // only for steps since the last corner
const isGap = (b, n) => (n + b.off) % PERIOD < GAP;
const cell = (g, [x, y]) => y * g.w + x;
const free = (g, [x, y]) => x >= 0 && y >= 0 && x < g.w && y < g.h && !g.grid[y * g.w + x];

function step(g, b) {
  if (isGap(b, b.n)) g.grid[cell(g, at(b, b.n))] = 0;
  b.n++; g.grid[cell(g, at(b, b.n))] = b.i + 1;
}
// returns false if the turn has to wait for a later step
function turn(g, b, { d, at: want }) {
  const c = last(b);
  if ((c[3] - d) % 2 === 0) return true; // same way or straight back: nothing to do
  let n = Math.max(want, b.n - BACK, c[0] + (b.v.length > 1 ? 1 : 0));
  if (n > b.n) return false;
  for (; n < b.n; n++) { // go back only if the way is clear from there
    const from = at(b, n), mine = g.grid[cell(g, from)];
    let ok = !mine || mine === b.i + 1;
    for (let i = 1; ok && i <= b.n - n; i++) ok = free(g, [from[0] + DX[d] * i, from[1] + DY[d] * i]);
    if (ok) break;
  }
  const from = at(b, n), again = b.n - n;
  for (let i = n + 1; i <= b.n; i++) { const c = cell(g, at(b, i)); if (g.grid[c] === b.i + 1) g.grid[c] = 0; }
  g.grid[cell(g, from)] = b.i + 1;
  b.n = n; b.v.push([n, ...from, d]); b.stall = 0;
  for (let i = 0; i < again; i++) step(g, b);
  b.turned = true;
  return true;
}
function tick(ctx, g) {
  g.tick++;
  const alive = g.bikes.filter(b => !b.dead), out = [];
  for (const b of alive) {
    b.turned = false;
    while (b.q.length && turn(g, b, b.q[0])) b.ack = b.q.shift().no;
  }
  const next = alive.map(b => at(b, b.n + 1)), keys = next.map(p => p.join());
  const clear = next.map((p, i) => free(g, p) && keys.indexOf(keys[i]) === keys.lastIndexOf(keys[i]));
  alive.forEach((b, i) => {
    if (clear[i]) { b.stall = 0; step(g, b); } else if (++b.stall > GRACE) b.dead = g.tick;
    if (b.turned) out.push(['t', b.i, ...last(b), b.n, b.ack]); else if (!clear[i] && !b.dead) out.push(['s', b.i]);
    if (b.dead) out.push(['x', b.i]);
  });
  ctx.event('t', [g.tick, g.ms, ...out]);
  if (g.bikes.filter(b => !b.dead).length < 2 || g.tick >= MAX_TICKS) return endRound(ctx, g);
  if (g.tick % FASTER === 0 && SPEEDS[g.tick / FASTER]) run(ctx, g, SPEEDS[g.tick / FASTER]);
}
function run(ctx, g, ms) { if (g.timer) ctx.cancel(g.timer); g.ms = ms; g.timer = ctx.every(ms, () => tick(ctx, g)); }

function newRound(ctx, g) {
  const n = ctx.players.length;
  g.round++; g.phase = 'count'; g.until = Date.now() + COUNT; g.tick = 0; g.ms = SPEEDS[0]; g.timer = null; g.result = null;
  [g.w, g.h] = n < 4 ? [44, 40] : [56, 50];
  g.grid = new Uint8Array(g.w * g.h);
  // round a circle, each facing the middle but a little to one side, so nobody starts head-on
  const spots = ctx.shuffle(ctx.players.map((_, i) => i)), spin = ctx.rand(4) * Math.PI / 2 + (n === 2 ? 0 : Math.PI / 4);
  g.bikes = ctx.players.map((p, i) => {
    const a = spin + spots[i] / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const x = Math.round(g.w / 2 + c * g.w * 0.38 - s * 3), y = Math.round(g.h / 2 + s * g.h * 0.38 + c * 3);
    const d = Math.abs(c) > Math.abs(s) ? (c > 0 ? 3 : 1) : (s > 0 ? 0 : 2);
    const b = { i, id: p.id, v: [[0, x, y, d]], n: 0, off: GAP + ctx.rand(10), q: [], no: 0, ack: 0, stall: 0, dead: 0 };
    g.grid[cell(g, [x, y])] = i + 1;
    return b;
  });
  ctx.after(COUNT, () => { g.phase = 'ride'; run(ctx, g, SPEEDS[0]); });
  ctx.update();
}
function endRound(ctx, g) {
  if (g.phase === 'show') return;
  if (g.timer) ctx.cancel(g.timer);
  g.phase = 'show'; g.until = Date.now() + SHOW;
  const here = g.bikes.filter(b => ctx.players.some(p => p.id === b.id)), time = b => b.dead || Infinity;
  const left = here.filter(b => !b.dead), winner = left.length === 1 ? left[0].id : null;
  if (winner) g.wins[winner]++;
  const rows = here.map(b => ({ id: b.id, pts: here.filter(o => time(o) < time(b)).length + (b.id === winner ? 1 : 0) })).sort((a, b) => b.pts - a.pts);
  for (const r of rows) g.score[r.id] += r.pts;
  g.result = { winner, rows };
  ctx.after(SHOW, () => g.round >= ROUNDS || ctx.players.some(p => g.wins[p.id] >= WINS) ? finish(ctx, g) : newRound(ctx, g));
  ctx.update();
}
function finish(ctx, g) {
  const key = p => (g.wins[p.id] >= WINS ? 1e6 : 0) + g.score[p.id] * 100 + g.wins[p.id];
  const by = [...new Set(ctx.players.map(key))].sort((a, b) => b - a);
  ctx.end(by.map(k => ctx.players.filter(p => key(p) === k).map(p => p.id)), `${g.round} round${g.round === 1 ? '' : 's'} on the grid.`);
}
const view = (ctx, g) => ({
  round: g.round, rounds: ROUNDS, need: WINS, phase: g.phase, ms: g.phase === 'ride' ? 0 : Math.max(0, g.until - Date.now()),
  w: g.w, h: g.h, period: PERIOD, gap: GAP, tick: g.tick, speed: g.ms, result: g.result, score: g.score, wins: g.wins,
  bikes: g.bikes.map(b => ({ id: b.id, v: b.v, n: b.n, off: b.off, dead: !!b.dead, no: b.no }))
});

module.exports = {
  id: 'trails', name: 'Light Trails', min: 2, max: 6,
  start(ctx) {
    const zero = () => Object.fromEntries(ctx.players.map(p => [p.id, 0]));
    const g = { round: 0, score: zero(), wins: zero() };
    newRound(ctx, g);
    return g;
  },
  view,
  // d.q: the last one or two turns as [direction, step], d.no: the number of the newest.
  // Sending the one before as well means two quick turns still work if their messages swap places on the way.
  act(ctx, g, id, d) {
    const b = g.bikes.find(x => x.id === id);
    if (!b) return;
    if (d.sync) { if (Date.now() - (b.synced || 0) > 500) { b.synced = Date.now(); ctx.event('v', view(ctx, g), { only: id }); } return; }
    if (b.dead || g.phase === 'show' || !Array.isArray(d.q) || d.q.length > 2 || !Number.isInteger(d.no) || d.no > b.no + 50 || d.round !== g.round) return;
    d.q.forEach((t, i) => {
      const no = d.no - d.q.length + 1 + i;
      if (no <= b.no || b.q.length >= 2 || !Array.isArray(t) || ![0, 1, 2, 3].includes(t[0]) || !Number.isInteger(t[1])) return;
      b.no = no; b.q.push({ d: t[0], at: Math.min(t[1], b.n + 2), no });
    });
  },
  leave(ctx, g, id) {
    const b = g.bikes.find(x => x.id === id);
    if (!b || b.dead || g.phase === 'show') return;
    b.dead = Math.max(1, g.tick);
    if (g.phase === 'ride' && g.bikes.filter(x => !x.dead).length < 2) endRound(ctx, g);
  }
};
