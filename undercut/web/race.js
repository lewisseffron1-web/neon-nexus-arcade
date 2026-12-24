// One race: who is on the grid, running it, and sharing it with friends. No drawing here, so tests can run it.
import { track, find, clamp, random, surface, pointAt } from './track.js';
import { DT, CARS, TYRES, POINTS, makeCar, onGrid, tick, order, forecast, bestTyre, retire } from './sim.js';
import { drive, speeds } from './bots.js';

export const TEAMS = [{ name: 'Red team', paint: ['#d8261c', '#f4f1e8'] }, { name: 'Blue team', paint: ['#1556c8', '#f2c21a'] }];
export const LAPS = [3, 5, 10], MAX = 12, COUNTDOWN = -6.5;
export const RULES = { track: 0, kind: 0, laps: 0, weather: 0, level: 1, size: 8, teams: 0, night: 0, cup: 0, round: 0, quali: 0 }; // cup: a championship. round and quali: how far it has got
export const ROUNDS = 3, QUALI = 3; // a race on every track, each after three laps to qualify
const LIMIT = { track: [0, 2], kind: [0, 1], laps: [0, 2], weather: [0, 2], level: [0, 2], size: [2, MAX], teams: [0, 1], night: [0, 1], cup: [0, 1], round: [0, ROUNDS - 1], quali: [0, 1] };
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const goodRules = r => !!r && typeof r === 'object' && Object.keys(LIMIT).every(k => int(r[k], ...LIMIT[k])) && (!r.teams || r.size % 2 === 0);
export const goodGrid = g => Array.isArray(g) && g.length > 1 && g.length <= MAX && g.every(e => e && int(e.seat, -1, 7) && typeof e.name === 'string' && e.name.length <= 16 && int(e.team, 0, 1) && int(e.paint, 0, 11) && int(e.num, 1, 99) && int(e.tyre, 0, 4) && int(e.pts, 0, 999));
const NAMES = ['Rook', 'Pixel', 'Nova', 'Biscuit', 'Comet', 'Waffle', 'Sprocket', 'Ziggy', 'Maple', 'Bolt', 'Echo', 'Pogo', 'Juno', 'Rocket', 'Pickle', 'Sable'];
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const seconds = R => { const t = track(R.track); let s = 0; for (const v of speeds(t, kindOf(R), 1)) s += t.ds / v; return s * lapsOf(R); };
export const lapsOf = R => R.trial ? 999 : R.quali ? QUALI : LAPS[R.laps]; // a time trial goes on until you stop
const rubber = (R, wet, part = 1) => R.quali ? bestTyre(wet, 1, 9) : bestTyre(wet, LAPS[R.laps] * part, LAPS[R.laps]);
export const kindOf = R => R.kind ? 'gt' : 'formula';
export const weatherOf = (R, seed) => forecast(seed, R.weather, seconds(R));

// people: [{ seat, name, team, paint, tyre (-1: pick for me) }]. Bots fill the rest of the grid and even up the teams.
export function makeGrid(R, people, seed) {
  const r = random(seed ^ 0x5bd1), wet = weatherOf(R, seed).at(0).wet, names = shuffle([...NAMES], r), paints = shuffle([...Array(12).keys()], r), used = new Set(people.map(p => p.paint)); let size = Math.max(R.size, people.length);
  const team = people.map(p => p.team ? 1 : 0), count = k => team.filter(v => v === k).length;
  if (R.teams) { size = Math.min(MAX, Math.max(size + size % 2, 2 * Math.max(count(0), count(1)))); for (const k of [0, 1]) while (count(k) > size / 2) team[team.lastIndexOf(k)] = 1 - k; }
  const g = people.map((p, i) => ({ seat: p.seat, name: p.name, team: team[i], paint: p.paint, tyre: p.tyre >= 0 ? p.tyre : rubber(R, wet), pts: 0 }));
  while (g.length < size) { const i = g.length, k = R.teams ? (count(0) <= count(1) ? 0 : 1) : 0; team.push(k); g.push({ seat: -1, name: names[i], team: k, paint: paints.find(p => !used.has(p)) ?? i % 12, tyre: rubber(R, wet, .5 + .5 * (i % 2)), pts: 0 }); used.add(g[i].paint); }
  shuffle(g, r); if (people.length === 1) { const i = g.findIndex(e => e.seat >= 0), [me] = g.splice(i, 1); g.splice(Math.floor(size * .6), 0, me); } // alone: start a little behind the middle, so there is something to do
  const nums = shuffle([...Array(98).keys()], r); g.forEach((e, i) => e.num = nums[i] + 2); return g;
}

// ---- a championship: qualify and race on every track. Points travel with the grid, so { rules, grid } is all there is to know about how it stands
const first = g => [...g].sort((a, b) => (b.seat >= 0) - (a.seat >= 0)); // people go out first in qualifying
export function firstStage(R, people, seed) { R = { ...R, cup: 1, round: 0, track: 0, quali: 1 }; return { R, grid: first(makeGrid(R, people, seed)) }; }
// what the host says at the end: every car in order, as [id, finish time, best lap, out]
export const tally = race => rank(race).map(c => [c.id, c.done, c.best, c.out && !c.done ? 1 : 0]);
// the stage after this one, or null when it's over. people: who is here now. Someone new takes over the bot with the fewest points
export function nextStage(R, grid, o, people, seed) {
  if (!R.quali && R.round === ROUNDS - 1) return null; const list = [...new Set([...o.map(v => v[0]).filter(i => grid[i]), ...grid.keys()])], out = new Set(o.filter(v => v[3]).map(v => v[0]));
  const N = R.quali ? { ...R, quali: 0 } : { ...R, round: R.round + 1, track: R.round + 1, quali: 1 }, wet = weatherOf(N, seed).at(0).wet;
  const g = list.map((id, i) => ({ ...grid[id], pts: grid[id].pts + (R.quali || out.has(id) ? 0 : POINTS[i]), tyre: rubber(N, wet, .5 + .5 * (i % 2)) }));
  for (const p of people) { let e = g.find(e => e.seat === p.seat) || g.filter(e => e.seat < 0).sort((a, b) => a.pts - b.pts)[0]; if (!e) { if (g.length >= MAX) continue; let num = 2; while (g.some(e => e.num === num)) num++; g.push(e = { num, team: g.filter(e => e.team).length * 2 < g.length ? 1 : 0, pts: 0 }); } Object.assign(e, { seat: p.seat, name: p.name, paint: p.paint, tyre: p.tyre >= 0 ? p.tyre : rubber(N, wet) }); }
  return { R: N, grid: N.quali ? first(g) : g };
}
// running order. In qualifying it's the fastest lap that counts
export const rank = race => race.final ? race.final.map(id => race.W.cars[id]) : race.R.quali ? [...race.W.cars].sort((a, b) => (a.best || 1e9) - (b.best || 1e9) || b.prog - a.prog) : order(race.W.cars);

export class Race {
  // seat: who I am on this grid (-1 to watch). late: the race is already going, so wait to hear from the others first
  constructor(R, seed, grid, seat, late = false) {
    const t = track(R.track), laps = lapsOf(R); this.R = R; this.final = null; this.still = false;
    this.grid = grid; this.seat = seat; this.late = late; this.fc = weatherOf(R, seed); this.acc = 0; this.over = 0; this.seen = 0; this.n = 0;
    this.W = { t, time: COUNTDOWN, laps, go: false, wear: 1 / ((R.quali ? 9 : laps) * t.len), apart: !!R.quali, rain: 0, wet: 0, cars: grid.map((e, i) => { const c = onGrid(t, makeCar(i, kindOf(R), { seat: e.seat, num: e.num, name: e.name, team: e.team, tyre: e.tyre, next: e.tyre, level: R.level, mine: false, net: null, heard: -9 }), i, !!R.quali); return c; }) }; if (R.quali) this.W.tow = false;
    Object.assign(this.W, this.fc.at(0)); this.me = this.W.cars.find(c => c.seat === seat && seat >= 0) || null; this.owner = () => true;
  }
  // who runs each car. here: seats connected right now, or null when racing alone
  own(here, host) {
    this.owner = c => !here ? this.seat : c.seat >= 0 && here.includes(c.seat) ? c.seat : host; const alone = !here || here.every(s => s === this.seat);
    if (this.late && (alone || this.seen)) this.late = false;
    for (const c of this.W.cars) if (!c.mine && !this.late && this.owner(c) === this.seat && (c.net && c.full || alone || this.W.time < 0)) { this.follow(c, 0); c.mine = true; c.input = { steer: 0, gas: 0, brake: 0, angle: null }; }
  }
  self(c) { return c !== this.me || c.done > 0; } // driven by the computer
  advance(dt) {
    if (this.late || this.still) return; const W = this.W; this.acc = Math.min(this.acc + dt, 1.5);
    while (this.acc >= DT) { this.acc -= DT; if (this.n++ % 12 === 0) { Object.assign(W, this.fc.at(W.time)); W.go = W.time >= 0; } for (const c of W.cars) if (c.mine && this.self(c)) drive(W, c, DT); tick(W); }
    for (const c of W.cars) if (!c.mine) this.follow(c, dt);
    if (!this.over && this.ended()) this.over = W.time;
  }
  ended() {
    const c = this.W.cars, busy = c.filter(o => !o.done && !o.out); if (!busy.length) return true; const first = Math.min(...c.map(o => o.done && o.laps > this.W.laps ? o.done : 1e9)), /* ending your qualifying early doesn't hurry the others */ people = c.filter(o => o.seat >= 0), last = Math.max(0, ...people.map(o => o.done)); if (this.W.time > first + 90) return true;
    if (people.some(o => !o.done && !o.out)) return false; // when every person is finished or out, the bots get a little longer
    return this.W.time > Math.max(last, first < 1e9 ? first : 1e9) + 25;
  }
  give(id) { const c = this.W.cars[id]; if (c) retire(c); }
  // ---- sharing. quick: where a car is. full: its tyres, damage and laps, a few cars at a time
  pack() {
    const f = (v, k = 100) => Math.round(v * k) / k, mine = this.W.cars.filter(c => c.mine), full = []; for (let i = 0; i < Math.min(3, mine.length); i++) full.push(mine[(this.turn = (this.turn | 0) + 1) % mine.length]);
    return { t: 's', q: f(this.W.time, 1e3), c: mine.map(c => [c.id, f(c.x), f(c.z), f(c.a, 1e3), f(c.vx), f(c.vy), f(c.r), f(c.steer), f(c.thr, 10), f(c.brk, 10), c.gear, Math.round(c.rpm), f(c.ax, 1), f(c.ay, 1), c.slip.reduce((a, v) => a * 10 + Math.round(v * 9), 0), c.pit, f(c.prog, 10)]),
      f: full.map(c => { const H = c.hurt, h = c.hit || { n: 0, dv: 0, px: 0, py: 0 }; return [c.id, c.tyre, c.next, ...c.wear, ...H.w, H.front, H.rear, H.engine, ...c.dents, c.laps, c.lapAt, c.best, c.lapTimes.at(-1) || 0, c.stops, c.done, c.out ? 1 : 0, c.wait, c.wait0 || 0, h.n, h.dv, h.px, h.py].map(v => f(v, 1e3)); }) };
  }
  // from another player's browser, so check everything
  hear(from, m, host) {
    if (!m || !Number.isFinite(m.q) || !Array.isArray(m.c) || !Array.isArray(m.f) || m.c.length > MAX || m.f.length > MAX) return; const W = this.W, num = (r, n) => Array.isArray(r) && r.length === n && r.every(v => typeof v === 'number' && Number.isFinite(v)) && W.cars[r[0]];
    if (from === host && Math.abs(m.q) < 36e3) { const off = m.q + .015 - W.time; if (this.late || Math.abs(off) > .4) W.time = m.q + .015; else W.time += off * .06; this.seen = 1; } // everyone follows the host's clock
    const ok = c => { const o = this.owner(c); if (c.mine) { if (from !== o || o === this.seat) return false; c.mine = false; } return from === o || from === host; };
    for (const r of m.c) { if (!num(r, 17) || !ok(W.cars[r[0]])) continue; const c = W.cars[r[0]]; if (c.net && m.q <= c.net.t && m.q > c.net.t - 2) continue; c.net = { t: m.q, x: r[1], z: r[2], a: r[3], vx: clamp(r[4], -40, 130), vy: clamp(r[5], -60, 60), r: clamp(r[6], -9, 9), prog: r[16] };
      c.steer = clamp(r[7], -1, 1); c.thr = clamp(r[8], 0, 1); c.brk = clamp(r[9], 0, 1); c.gear = clamp(r[10] | 0, 0, 7); c.rpm = clamp(r[11], 0, 14000); c.ax = clamp(r[12], -60, 60); c.ay = clamp(r[13], -60, 60); for (let k = 3, v = Math.abs(r[14] | 0); k >= 0; k--, v = v / 10 | 0) c.slip[k] = v % 10 / 9; c.pit = clamp(r[15] | 0, 0, 3); }
    for (const r of m.f) { if (!num(r, 35) || W.cars[r[0]].mine || !ok(W.cars[r[0]])) continue; const c = W.cars[r[0]], u = (i, n) => r.slice(i, i + n).map(v => clamp(v, 0, 1)), H = c.hurt; c.full = 1; c.tyre = clamp(r[1] | 0, 0, 4); c.next = clamp(r[2] | 0, 0, 4); c.wear = u(3, 4); H.w = u(7, 4); [H.front, H.rear, H.engine] = u(11, 3); c.dents = u(14, 8);
      if (r[22] > c.laps && r[25] > 0) c.lapTimes.push(r[25]); c.laps = r[22] | 0; c.lapAt = r[23]; c.best = r[24]; c.stops = r[26] | 0; c.done = Math.max(0, r[27]); c.out = r[28] ? c.out || .001 : 0; c.wait = r[29]; c.wait0 = r[30]; if (r[31]) c.hit = { n: r[31], dv: clamp(r[32], 0, 60), px: clamp(r[33], -4, 4), py: clamp(r[34], -2, 2) }; }
  }
  // a car someone else is driving: carry on from the last thing heard, and ease out the error
  follow(c, dt) {
    if (c.out) c.out += dt || 0; c.jolt *= 1 - Math.min(1, dt * 5); const n = c.net; if (!n) return; const age = clamp(this.W.time - n.t, 0, .6), a = n.a + n.r * age, m = n.a + n.r * age / 2, sn = Math.sin(m), cs = Math.cos(m), x = n.x + (sn * n.vx + cs * n.vy) * age, z = n.z + (cs * n.vx - sn * n.vy) * age;
    c.vx = n.vx; c.vy = n.vy; c.r = n.r; c.x += (Math.sin(c.a) * c.vx + Math.cos(c.a) * c.vy) * dt; c.z += (Math.cos(c.a) * c.vx - Math.sin(c.a) * c.vy) * dt; c.a += c.r * dt;
    const far = Math.hypot(x - c.x, z - c.z) > 9, k = far ? 1 : 1 - Math.exp(-dt * 11), da = Math.atan2(Math.sin(a - c.a), Math.cos(a - c.a)); c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.a += da * k;
    const t = this.W.t; find(t, c.x, c.z, far ? -1 : c.i, c); c.y = pointAt(t, c.s, c.d).y; c.prog = n.prog + n.vx * age; c.last = c.s; c.w = Array(4).fill(c.vx / CARS[c.kind].R); const S = CARS[c.kind]; for (let i = 0; i < 4; i++) c.under[i] = c.pit ? 0 : surface(t, c.i, c.d + (i % 2 ? -.8 : .8));
  }
}

// the host's word is final: take the order, times and best laps from its tally
export function settle(race, o) { if (new Set(o.map(v => v[0])).size !== race.W.cars.length || o.some(v => !race.W.cars[v[0]])) return; for (const [id, done, best, out] of o) { const c = race.W.cars[id]; c.done = done; c.best = best; if (out) c.out ||= .001; } race.final = o.map(v => v[0]); }
// the result sheet
export function results(race) {
  const list = rank(race), lead = list[0], sums = [0, 0], rows = list.map((c, i) => { const had = race.grid[c.id].pts, pts = c.out && !c.done || race.R.quali ? 0 : POINTS[i]; sums[c.team] += had + pts; return { id: c.id, seat: c.seat, name: c.name, team: c.team, pos: i + 1, out: c.out > 0 && !c.done, done: c.done, gap: c.done && lead.done ? c.done - lead.done : 0, laps: Math.max(0, race.W.laps - Math.max(0, Math.floor(c.prog / race.W.t.len))), best: c.best, stops: c.stops, tyre: TYRES[c.tyre], points: pts, total: had + pts }; });
  return { rows, teams: race.R.teams ? sums : null, win: race.R.teams ? (sums[0] === sums[1] ? -1 : sums[0] > sums[1] ? 0 : 1) : null };
}
