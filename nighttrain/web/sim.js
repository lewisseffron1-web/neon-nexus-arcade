// The rules of Night Train. Nothing here draws or makes a sound, so the tests and the bots play the same game as people.
// x runs along the train from the tail to the nose, y goes up. The host's browser decides everything except people and
// their shots: each browser decides those for its own person, and tells the host what they did (doEvent).
export const PITCH = 190, CAR = 180, ROOF = 62, FRONT = 5 * PITCH - 10, REACH = 34;
export const CARS = ['Guard’s van', 'Stores', 'Saloon', 'Tender', 'Engine'];
const at = (car, x, l, more) => ({ car, x: car * PITCH + x, l, ...more }), gun = (car, x, lo, hi) => at(car, x, 1, { gun: true, gx: car * PITCH + x, gy: ROOF + 24, lo, hi });
const deg = Math.PI / 180;
export const STATIONS = {
  tail: gun(0, 60, 60 * deg, 200 * deg), mid: gun(2, 110, 4 * deg, 176 * deg), nose: gun(4, 120, -14 * deg, 120 * deg),
  lamp: at(1, 110, 1, { gx: PITCH + 110, gy: ROOF + 24, lo: -8 * deg, hi: 188 * deg }),
  planks: at(1, 120, 0), tea: at(2, 125, 0), water: at(3, 62, 0), coal: at(3, 135, 0), boiler: at(4, 115, 0)
};
export const ladder = car => car * PITCH + 24;
export const LEGS = [
  { to: 'Crowmere', land: 'pines', len: 3300, kinds: { moth: 3, runner: 2 }, calm: 14 },
  { to: 'Hollow Fen', land: 'fen', len: 3900, kinds: { moth: 3, runner: 2, jelly: 2 }, fog: 1 },
  { to: 'Tallow Bridge', land: 'bridge', len: 4000, kinds: { moth: 3, runner: 2, jelly: 2 }, rain: 1, hand: 55 },
  { to: 'Whitepass', land: 'snow', len: 4000, kinds: { moth: 2, runner: 3, jelly: 1 }, burn: 1.3, rock: 34 },
  { to: 'Cinder Hill', land: 'burnt', len: 4200, kinds: { moth: 2, runner: 2, jelly: 3 }, hand: 60, rock: 48 },
  { to: 'Morning', land: 'plain', len: 4600, kinds: { moth: 3, runner: 2 }, boss: 1 }
];
export const FROM = 'Lastlight', HARD = ['Easy', 'Normal', 'Hard'];
export const UPS = [
  { id: 'firebox', name: 'Better firebox', text: 'Coal lasts longer.' },
  { id: 'twin', name: 'Twin barrels', text: 'The guns fire faster and stay cooler.' },
  { id: 'wide', name: 'Bigger lamp', text: 'A wider beam that reaches further.' },
  { id: 'plates', name: 'Steel plates', text: 'Half of all bites and blows don’t make a hole.' },
  { id: 'sprinkler', name: 'Sprinklers', text: 'Small fires go out by themselves.' },
  { id: 'boots', name: 'Good boots', text: 'Everyone runs faster.' },
  { id: 'shovel', name: 'Heavy shovels', text: 'Shovels hit twice as hard.' },
  { id: 'pockets', name: 'Coal sacks', text: 'Carry twice as much coal.' },
  { id: 'aid', name: 'First aid kit', text: 'More strength, and back on your feet in half the time.' },
  { id: 'shell', name: 'Bursting shells', text: 'Shots also hurt whatever is close to what they hit.' },
  { id: 'grease', name: 'Axle grease', text: 'The whole train is faster.' },
  { id: 'burn', name: 'Burning glass', text: 'The lamp’s beam burns creatures.' },
  { id: 'van', name: 'Another carriage', text: 'Couple a new one on at the back.' }
];
const KINDS = ['moth', 'runner', 'jelly', 'hand', 'rock'], HP = { moth: 14, runner: 38, jelly: 44, hand: 120, rock: 110 }, COST = { moth: .55, runner: 1, jelly: 1.5 };
export const SIZE = { moth: 13, runner: 17, jelly: 20, hand: 24, rock: 24 };
const CARRY = [null, 'coal', 'plank', 'water'], MAN = [null, 'tail', 'mid', 'nose', 'lamp'], BULLET = 460, RANGE = 480;
export const BOSS_AT = [-255, -95, 65, 235], BOSS_Y = 150;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, has = (W, u) => W.ups.includes(u);
const rnd = W => { let t = W.seed = W.seed + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const between = (W, a, b) => a + rnd(W) * (b - a);

// ------------------------------------------------------------------ the world
export function newWorld({ hard = 1, crew = [], seed = 1 }) {
  const W = { hard, seed: seed | 0, t: 0, ids: 0, phase: 'ready', wait: 3, leg: 0, dist: 0, v: 0, gap: 100, press: 70, cars: [0, 1, 2, 3, 4], holes: [], fires: [], foes: [], shots: [], bullets: [], crew: [], ups: [], cards: [], votes: {}, picked: -1, lamp: 100 * deg, flash: 0, bolt: 9,
    calm: LEGS[0].calm, wave: 0, hand: 40, rock: 20, boss: null, beaten: false, guns: Object.fromEntries(['tail', 'mid', 'nose'].map(k => [k, { heat: 0, hot: 0, cd: 0, kick: 0 }])), took: 0 };
  for (const c of crew) join(W, c); return W;
}
export function join(W, { seat, name, bot = false }) {
  let c = W.crew.find(c => c.seat === seat); if (c) { c.name = name; c.bot = bot; return c; }
  c = { seat, name, bot, mine: true, x: PITCH * 2 + 40 + seat * 34, y: 0, vx: 0, ox: 0, oy: 0, dir: 1, carry: null, man: null, aim: Math.PI / 2, fire: false, hold: 0, swing: 0, hp: most(W), down: 0, ow: 0, was: false, out: [], heard: 0, n: { foes: 0, coal: 0, holes: 0, fires: 0, helped: 0, downs: 0 } };
  c.x = Math.max(c.x, W.cars[0] * PITCH + 20); W.crew.push(c); W.crew.sort((a, b) => a.seat - b.seat); return c;
}
export const leave = (W, seat) => { W.crew = W.crew.filter(c => c.seat !== seat); };
export const most = W => has(W, 'aid') ? 150 : 100;
export const rear = W => W.cars[0] * PITCH, leg = W => LEGS[W.leg];
// how much trouble comes: more for a bigger crew
const heads = W => W.crew.reduce((n, c) => n + (c.bot ? .95 : 1), 0), crowd = W => .15 + .15 * heads(W) ** 1.8, harm = W => [.62, 1.3, 1.7][W.hard],
  alone = (W, by) => W.crew.length < 2 ? by[W.hard] : null; // even the smallest wave is a lot for one, so alone it's the time between them that makes it easier
export function place(W, name) { // where a station is now, or null if its carriage is gone
  const s = STATIONS[name]; if (W.cars.includes(s.car)) return s.x; return name === 'planks' ? rear(W) + (W.cars[0] === 3 ? 98 : 60) : null;
}
export function speed(W) {
  const drag = .045 * W.holes.length + W.fires.reduce((a, f) => a + .05 * f.s, 0) + W.foes.reduce((a, f) => a + (f.on ? .27 : 0), 0);
  return 34 * (has(W, 'grease') ? 1.08 : 1) * (.3 + .7 * Math.min(1, W.press / 62)) * (1 + .05 * (5 - W.cars.length)) * Math.max(.3, 1 - drag);
}
export const darkSpeed = W => 34 * (.67 + .034 * W.leg) * [.86, 1, 1.07][W.hard] * (alone(W, [.8, .9, .9]) ?? 1);
export const beam = W => ({ half: (has(W, 'wide') ? 16 : 10) * deg, range: (leg(W).fog ? 340 : 500) * (has(W, 'wide') ? 1.2 : 1) });
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export function inBeam(W, f) { if (!W.cars.includes(1)) return false; const s = STATIONS.lamp, b = beam(W), dx = f.x - s.gx, dy = f.y - s.gy, d = Math.hypot(dx, dy); return d < b.range + 20 && turn(Math.atan2(dy, dx), W.lamp) < b.half + Math.atan2(SIZE[f.k] || 12, d); }
export const lit = (W, f) => W.flash > 0 || f.y < ROOF + 66 && f.x > rear(W) - 70 && f.x < FRONT + 420 || inBeam(W, f);

export function hole(W, x, l) { x = clamp(x, rear(W) + 8, FRONT - 8); if (W.holes.length >= 12 || W.holes.some(h => h.l === l && Math.abs(h.x - x) < 18)) return; const h = { id: ++W.ids, x, l }; W.holes.push(h); return h; }
const blow = (W, x, l) => has(W, 'plates') && rnd(W) < .5 ? undefined : hole(W, x, l);
export function fire(W, x, l, s = .35) { x = clamp(x, rear(W) + 10, FRONT - 10); if (W.fires.length >= 8 || W.fires.some(f => f.l === l && Math.abs(f.x - x) < 22)) return; const f = { id: ++W.ids, x, l, s, t: 6 }; W.fires.push(f); return f; }
export function hurt(W, c, d) { if (c.down || W.phase !== 'run') return; c.hp -= d; c.ow = .3; if (c.hp <= 0) { c.hp = 0; c.down = has(W, 'aid') ? 7 : 14; c.man = null; c.fire = false; c.hold = 0; c.n.downs++; } }
const up = (W, c, hp) => { c.down = 0; c.hp = Math.min(most(W), hp); };
export function foe(W, k, x, y) {
  const f = { id: ++W.ids, k, x: x ?? (k === 'hand' ? rear(W) - 420 : FRONT + 700), y: y ?? (k === 'hand' ? 14 : 8), hp: HP[k] * (.75 + .25 * crowd(W)), st: 0, t: 0, tx: 0, ty: 0, ox: 0, oy: 0, ow: 0 }; aimFoe(W, f); state(f); W.foes.push(f); return f;
}
const state = f => { f.aboard = f.k === 'runner' && f.st > 1; f.on = f.k === 'hand' && f.st === 1; };
function aimFoe(W, f) { const a = rear(W);
  if (f.k === 'moth') { f.tx = between(W, a + 14, FRONT - 14); f.ty = ROOF + 7; } else if (f.k === 'jelly') { f.tx = between(W, a - 40, FRONT + 60); f.ty = between(W, 170, 235); f.t = between(W, 3.4, 6); } else if (f.k === 'runner') f.tx = 2.6; else if (f.k === 'hand') f.t = 8; }

// ------------------------------------------------------------------ what someone can do where they stand
export function offer(W, c) {
  const l = c.y > ROOF / 2 ? 1 : 0, near = (o, r) => o && (o.l === undefined || o.l === l) && Math.abs(o.x - c.x) < r, spot = (n, r) => STATIONS[n].l === l && place(W, n) !== null && Math.abs(place(W, n) - c.x) < r, best = a => a.sort((p, q) => Math.abs(p.x - c.x) - Math.abs(q.x - c.x))[0];
  if (c.down || W.phase !== 'run' || c.y > 0 && c.y < ROOF) return null;
  if (c.carry === 'coal' && spot('boiler', 28)) return { k: 'stoke', text: 'Put the coal in' };
  const flame = best(W.fires.filter(f => near(f, 42))), gap = best(W.holes.filter(h => near(h, 24)));
  if (c.carry === 'water' && flame) return { k: 'pour', text: 'Throw the water', x: flame.x };
  if (best(W.foes.filter(f => hits(W, c, f)))) return { k: 'swing', text: 'Hit it' };
  const mate = best(W.crew.filter(o => o !== c && o.down && (o.y > ROOF / 2) === !!l && Math.abs(o.x - c.x) < 26)); if (mate) return { k: 'help', text: 'Help ' + mate.name + ' up', hold: has(W, 'aid') ? .7 : 1.4, seat: mate.seat };
  if (c.carry === 'plank' && gap) return { k: 'mend', text: 'Mend the hole', hold: 1.1, id: gap.id };
  for (const n of MAN) if (n && spot(n, 22) && !W.crew.some(o => o !== c && o.man === n)) return { k: 'man', text: n === 'lamp' ? 'Take the lamp' : 'Take the gun', n };
  if (spot('coal', 26) && c.carry !== 'coal') return { k: 'take', text: 'Take some coal', n: 'coal' };
  if (spot('water', 24) && c.carry !== 'water') return { k: 'take', text: 'Fill a bucket', n: 'water' };
  if (spot('planks', 24) && c.carry !== 'plank') return { k: 'take', text: 'Take a plank', n: 'plank' };
  if (flame) return { k: 'swing', text: 'Beat the fire out' };
  return null;
}
const hits = (W, c, f, more = 0) => { const l = c.y > ROOF / 2 ? 1 : 0; return Math.abs(f.x - c.x) < REACH + more + (f.k === 'hand' ? 24 : 0) && (f.k === 'runner' ? f.aboard && !l : f.k === 'moth' ? l && f.y < ROOF + 40 : f.k === 'hand' ? f.on : false); };

// One person for a moment. Returns what they did that the host has to know. input: { x, y: -1..1, act, leave, aim: angle or null }
export function control(W, c, input, dt) {
  const out = c.out.splice(0), press = input.act && !c.was; c.was = !!input.act; c.swing = Math.max(0, c.swing - dt); c.vx = 0; const l = c.y > ROOF / 2 ? 1 : 0;
  if (c.man && (place(W, c.man) === null || W.crew.some(o => o !== c && o.man === c.man && o.seat < c.seat))) c.man = null;
  if (c.down || W.phase === 'lost' || W.phase === 'won') { c.fire = false; c.hold = 0; if (c.y > 0 && c.y < ROOF) c.y = Math.max(0, c.y - 150 * dt); return out; }
  if (c.man) {
    const s = STATIONS[c.man]; c.x = place(W, c.man); c.y = ROOF; c.hold = 0; if (input.leave) { c.man = null; c.fire = false; return out; }
    if (input.aim !== null && Number.isFinite(input.aim)) { let a = input.aim; while (a < -Math.PI / 2) a += 2 * Math.PI; while (a > 1.5 * Math.PI) a -= 2 * Math.PI; const to = clamp(a, s.lo, s.hi), most = (c.man === 'lamp' ? 3.2 : 5) * dt; c.aim += clamp(to - c.aim, -most, most); }
    c.aim = clamp(c.aim, s.lo, s.hi); c.dir = Math.cos(c.aim) < 0 ? -1 : 1; c.fire = !!s.gun && !!input.act; if (c.man === 'lamp') W.lamp = c.aim; return out;
  }
  c.fire = false; const fast = 98 * (has(W, 'boots') ? 1.25 : 1), a = rear(W) + 6, on = W.cars.map(ladder).sort((p, q) => Math.abs(p - c.x) - Math.abs(q - c.x))[0];
  const mid = c.y > 0 && c.y < ROOF, climb = Math.abs(input.y) > .5 && (mid || (input.y > 0 ? c.y < ROOF : c.y > 0)) && Math.abs(on - c.x) < 46;
  if (climb) { const d = on - c.x; if (Math.abs(d) > 4 && !mid) { c.x += clamp(d, -fast * dt, fast * dt); c.vx = Math.sign(d) * fast; } else { c.x = on; c.y = clamp(c.y + Math.sign(input.y) * 135 * dt, 0, ROOF); } }
  else if (!mid) { c.vx = clamp(input.x, -1, 1) * fast * (c.hold ? 0 : 1); c.x = clamp(c.x + c.vx * dt, a, FRONT - 8); if (Math.abs(input.x) > .2) c.dir = Math.sign(input.x); }
  if (W.phase !== 'run') return out;
  const o = offer(W, c); if (!input.act || !o || !o.hold) c.hold = 0;
  if (input.act && o && o.hold) { c.hold += dt; if (c.hold >= o.hold) { c.hold = 0; if (o.k === 'mend') { c.carry = null; out.push(['p', o.id]); } else out.push(['r', o.seat]); } }
  else if (press && o && o.k !== 'swing') {
    if (o.k === 'stoke') { c.carry = null; out.push(['c', has(W, 'pockets') ? 2 : 1]); } else if (o.k === 'pour') { c.carry = null; out.push(['w', Math.round(o.x), l]); }
    else if (o.k === 'man') { c.man = o.n; c.aim = o.n === 'lamp' ? W.lamp : clamp(Math.PI / 2, STATIONS[o.n].lo, STATIONS[o.n].hi); } else c.carry = o.n;
  } else if (input.act && !c.swing && !mid) { c.swing = .38; out.push(['s', Math.round(c.x), l]); }
  return out;
}

// What someone did, wherever they are. It can come from another browser, so every part is checked.
export function doEvent(W, seat, e) {
  const c = W.crew.find(c => c.seat === seat); if (!c || !Array.isArray(e)) return; const [k, a, b] = e;
  if (k === 'v') { if (W.phase === 'stop' && W.picked < 0 && Number.isInteger(a) && a >= 0 && a < W.cards.length) W.votes[seat] = a; return; }
  if (W.phase !== 'run') return;
  if (k === 'c' && num(a, 1, 99)) { c.n.coal++; W.press += 15.5 * Math.min(2, a); if (W.press > 100) { W.press = 66; fire(W, STATIONS.boiler.x - 30, 0); } }
  else if (k === 'p') { const n = W.holes.length; W.holes = W.holes.filter(h => h.id !== a); if (W.holes.length < n) c.n.holes++; }
  else if (k === 'w' && num(a, 0, FRONT) && (b === 0 || b === 1)) { const n = W.fires.length; W.fires = W.fires.filter(f => f.l !== b || Math.abs(f.x - a) > 44); c.n.fires += n - W.fires.length; }
  else if (k === 's' && num(a, 0, FRONT) && (b === 0 || b === 1)) { const me = { x: a, y: b * ROOF }; const f = W.foes.filter(f => hits(W, me, f, 8)).sort((p, q) => Math.abs(p.x - a) - Math.abs(q.x - a))[0]; if (f) { harmFoe(W, c, f, has(W, 'shovel') ? 28 : 14); if (f.k === 'runner') f.x = Math.max(rear(W) + 6, f.x + Math.sign(f.x - a || 1) * 9); } else for (const q of W.fires) if (q.l === b && Math.abs(q.x - a) < REACH) { q.s -= .13; if (q.s <= 0) { W.fires = W.fires.filter(o => o !== q); c.n.fires++; } } }
  else if (k === 'r') { const o = W.crew.find(o => o.seat === a && o !== c); if (o && o.down) { up(W, o, most(W) * .6); c.n.helped++; } }
  else if (k === 'h' && num(b, 0, 60)) { if (a < 0) return hitBoss(W, c, a, b); const f = W.foes.find(f => f.id === a); if (f) harmFoe(W, c, f, b * (lit(W, f) ? 1 : .4)); }
}
function harmFoe(W, c, f, d) { f.hp -= d; f.ow = .12; if (f.hp <= 0) { W.foes = W.foes.filter(o => o !== f); if (c) c.n.foes++; } }

// ------------------------------------------------------------------ the Black Engine
const bossX = W => 500 + Math.sin(W.boss.t * .16) * 110 - (1 - Math.min(1, W.boss.t / 5)) ** 2 * 1300 - W.boss.dead ** 2 * 60;
export function bossParts(W) { const b = W.boss; if (!b || b.dead) return []; const x = bossX(W); return b.hp.map((hp, i) => ({ id: -1 - i, i, hp, x: x + BOSS_AT[i], y: BOSS_Y + (i === 3 ? 4 : 22), r: i === 3 ? 26 : 20, open: hp > 0 && (i < 3 || b.hp[0] + b.hp[1] + b.hp[2] <= 0) })); }
export const bossAt = W => W.boss ? bossX(W) : 0;
function hitBoss(W, c, id, d) { const p = bossParts(W).find(p => p.id === id); if (!p || !p.open || W.boss.t < 4) return; const b = W.boss; b.hp[p.i] = Math.max(0, b.hp[p.i] - d); b.ow = .1; if (!b.hp[p.i]) c.n.foes++; if (p.i === 3 && !b.hp[3]) { b.dead = .01; W.beaten = true; W.shots = []; } }
function stepBoss(W, dt, host) {
  const b = W.boss; if (b.ow) b.ow = Math.max(0, b.ow - dt); b.t += dt; if (b.dead) { b.dead += dt; if (b.dead > 6 && host) W.boss = null; return; } if (b.t < 5) return;
  for (const p of bossParts(W)) { if (p.i === 3 || p.hp <= 0) continue; b.cd[p.i] -= dt; if (b.cd[p.i] > 0 || !host) continue; b.cd[p.i] = between(W, 4.4, 7) / Math.sqrt(harm(W)); const x = clamp(p.x + between(W, -190, 190), rear(W) + 12, FRONT - 12), T = Math.hypot(x - p.x, p.y - ROOF) / 170 + .35; W.shots.push({ id: ++W.ids, k: 1, x: p.x, y: p.y, vx: (x - p.x) / T, vy: (ROOF - p.y) / T, g: 0 }); }
}

// ------------------------------------------------------------------ time passes
export function step(W, dt, host) {
  W.t += dt; for (const c of W.crew) { c.ow = Math.max(0, c.ow - dt); c.heard += dt; if (!c.mine) { if (c.heard < .5) c.x = clamp(c.x + c.vx * dt, rear(W), FRONT); c.swing = Math.max(0, c.swing - dt); if (c.man === 'lamp') W.lamp = c.aim; } const k = Math.exp(-dt * 9); c.ox *= k; c.oy *= k; }
  for (const f of W.foes) { const k = Math.exp(-dt * 7); f.ox *= k; f.oy *= k; f.ow = Math.max(0, f.ow - dt); }
  if (W.phase === 'ready' || W.phase === 'stop') {
    W.v = Math.max(0, W.v - 26 * dt); W.wait -= dt; W.bullets = []; if (!host) return;
    if (W.phase === 'stop' && W.picked < 0) { const people = W.crew.filter(c => !c.bot); if (people.length && people.every(c => W.votes[c.seat] !== undefined)) W.wait = Math.min(W.wait, 1); if (W.wait <= 0) choose(W); }
    else if (W.wait <= 0) depart(W); return;
  }
  if (W.phase !== 'run') { W.v += ((W.phase === 'won' ? 16 : 0) - W.v) * Math.min(1, dt * .8); return; }
  const L = leg(W), go = speed(W); W.v += (go - W.v) * Math.min(1, dt * .9); W.dist += W.v * dt; if (L.boss && !W.beaten) W.dist = Math.min(W.dist, L.len * .86);
  W.press = Math.max(0, W.press - 1.12 * (L.burn || 1) * (has(W, 'firebox') ? .72 : 1) * (W.crew.length < 2 ? .7 : 1) * dt);
  W.gap = Math.min(100, W.gap + (W.v - darkSpeed(W)) * .2 * dt);
  if (L.rain) { W.bolt -= dt; if (W.bolt <= 0 && host) { W.bolt = between(W, 7, 13); W.flash = 1.1; } } W.flash = Math.max(0, W.flash - dt);
  for (const g of Object.values(W.guns)) { g.cd = Math.max(0, g.cd - dt); g.kick = Math.max(0, g.kick - dt * 8); g.hot = Math.max(0, g.hot - dt); g.heat = Math.max(0, g.heat - dt * (g.hot ? .62 : .34)); }
  for (const c of W.crew) if (c.fire && c.man && !c.down) shoot(W, c);
  if (!W.crew.some(c => c.man === 'lamp')) W.lamp += clamp(Math.PI / 2 + Math.sin(W.t * .32) * 1.35 - W.lamp, -.5 * dt, .5 * dt); // left alone, it sweeps
  fly(W, dt); burn(W, dt, host); for (const f of [...W.foes]) move(W, f, dt, host); fall(W, dt, host); if (W.boss) stepBoss(W, dt, host);
  if (has(W, 'burn') && host) for (const f of [...W.foes]) if (f.k !== 'rock' && inBeam(W, f)) { f.hp -= 13 * dt; if (f.hp <= 0) harmFoe(W, W.crew.find(c => c.man === 'lamp'), f, 1); }
  if (!host) return;
  for (const c of W.crew) { if (c.down) { c.down = Math.max(0, c.down - dt); if (!c.down) up(W, c, most(W) * .4); } else if (c.y < 1 && place(W, 'tea') && Math.abs(c.x - STATIONS.tea.x) < 24) c.hp = Math.min(most(W), c.hp + 14 * dt); }
  if (W.gap <= 0) swallow(W); if (W.phase === 'run') direct(W, dt);
  if (W.dist >= L.len) { if (W.leg === LEGS.length - 1) { W.phase = 'won'; clear(W); } else arrive(W); }
}
function shoot(W, c) {
  const g = W.guns[c.man], s = STATIONS[c.man]; if (g.cd || g.hot) return; const twin = has(W, 'twin'); g.cd = twin ? .1 : .165; g.heat += twin ? .035 : .068; g.kick = 1; if (g.heat >= 1) { g.heat = 1; g.hot = 1.7; }
  const a = c.aim + (((W.t * 997) % 1) - .5) * .045; W.bullets.push({ x: s.gx + Math.cos(a) * 26, y: s.gy + Math.sin(a) * 26, vx: Math.cos(a) * BULLET, vy: Math.sin(a) * BULLET, t: RANGE / BULLET, c });
}
function fly(W, dt) {
  const aims = [...W.foes.map(f => ({ id: f.id, x: f.x + f.ox, y: f.y + f.oy, r: SIZE[f.k] })), ...bossParts(W).filter(p => p.open)];
  W.bullets = W.bullets.filter(b => { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.t <= 0 || b.y < -30) return false; const f = aims.find(f => Math.hypot(f.x - b.x, f.y - b.y) < f.r + 5); if (!f) return true;
    if (b.c.mine) { b.c.out.push(['h', f.id, 10]); if (has(W, 'shell')) for (const o of aims) if (o !== f && Math.hypot(o.x - b.x, o.y - b.y) < o.r + 42) b.c.out.push(['h', o.id, 6]); } return false; });
}
function burn(W, dt, host) {
  const wet = leg(W).rain ? .5 : 1, spray = has(W, 'sprinkler');
  for (const f of [...W.fires]) { f.s = Math.min(1, f.s + (spray && f.s < .7 ? -.055 : .042 * wet) * dt); if (!host) continue; if (f.s <= 0) { W.fires = W.fires.filter(o => o !== f); continue; }
    for (const c of W.crew) if (Math.abs(c.x - f.x) < 15 && Math.abs(c.y - f.l * ROOF) < 20) hurt(W, c, 9 * dt); if (f.s >= 1) { f.t -= dt; if (f.t <= 0) { f.t = 9; hole(W, f.x, f.l); fire(W, f.x + (rnd(W) < .5 ? -1 : 1) * between(W, 28, 60), f.l); } } }
}
function move(W, f, dt, host) {
  const slow = f.k !== 'rock' && !f.aboard && inBeam(W, f) ? .5 : 1, go = (x, y, v) => { const dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy), s = Math.min(d, v * slow * dt); if (d > .01) { f.x += dx / d * s; f.y += dy / d * s; } return d < 3; };
  if (f.k === 'moth') {
    if (f.st === 0) { f.x += Math.sin(W.t * 4 + f.id) * 34 * dt * slow; f.y += Math.cos(W.t * 5.3 + f.id * 2) * 30 * dt * slow; if (go(f.tx, f.ty, 84)) { f.st = 1; f.t = 2.8; } }
    else if (f.st === 1) { f.t -= dt; if (f.t <= 0) { f.st = 2; if (host) { blow(W, f.x, 1); f.tx = f.x + between(W, -120, 120); f.ty = between(W, 190, 260); } } } else if (go(f.tx, f.ty, 90) && host) { f.st = 0; aimFoe(W, f); }
  } else if (f.k === 'runner') {
    if (f.st === 0) { f.x += 78 * slow * dt; f.y = -16 + Math.abs(Math.sin(W.t * 9 + f.id)) * 7; if (f.x > rear(W) - 22) { f.st = 1; f.t = .5; } }
    else if (f.st === 1) { f.t -= dt; f.x += 80 * dt; f.y = Math.max(0, 34 * Math.sin(Math.max(0, f.t) / .5 * Math.PI)); if (f.t <= 0) { f.y = 0; f.st = 2; } }
    else { const prey = W.crew.filter(c => !c.down && c.y < ROOF / 2 && Math.abs(c.x - f.x) < 27).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0], end = STATIONS.boiler.x - 6;
      if (f.st === 2) { if (prey) { f.st = 3; f.t = .55; } else if (f.x < end) { f.x = Math.min(end, f.x + 40 * dt); f.tx -= dt; if (f.tx <= 0) { f.st = 5; f.t = 1.7; } } else W.press = Math.max(0, W.press - 4 * dt); }
      else { f.t -= dt; if (f.t <= 0) { if (f.st === 3) { f.st = 4; f.t = .7; if (host && prey) hurt(W, prey, 17 * [.8, 1, 1.2][W.hard]); } else { if (f.st === 5) { f.tx = 3.6; if (host) blow(W, f.x, 0); } f.st = 2; } } } }
  } else if (f.k === 'jelly') {
    f.t -= dt; f.y += Math.sin(W.t * 2 + f.id) * 9 * dt; if (f.st === 0) { go(f.tx, f.ty, 46); if (f.t <= 0 && f.y < 300) { f.st = 1; f.t = .95; } }
    else if (f.t <= 0) { f.st = 0; f.t = 5; if (host) { const x = clamp(f.x + between(W, -120, 120), rear(W) + 12, FRONT - 12), T = 1.5, g = 130; W.shots.push({ id: ++W.ids, k: 0, x: f.x, y: f.y - 12, vx: (x - f.x) / T, vy: (ROOF - f.y + 12) / T + g * T / 2, g }); aimFoe(W, f); } }
  } else if (f.k === 'hand') {
    if (!f.st) { if (go(rear(W) - 22, 16, 120)) { f.st = 1; f.t = 7; } } else { f.x = rear(W) - 22; f.t -= dt; if (f.t <= 0) { f.t = 9; if (host) blow(W, rear(W) + between(W, 10, 90), 0); } }
  } else { f.x -= 82 * Math.max(.4, W.v / 34) * dt; if (f.x < FRONT + 12 && host) { W.foes = W.foes.filter(o => o !== f); W.press = Math.max(0, W.press - 20); W.v *= .45; hole(W, FRONT - 16, 0); hole(W, FRONT - 60, 0); for (const c of W.crew) if (c.x > 4 * PITCH) hurt(W, c, 22); } }
  state(f);
}
function fall(W, dt, host) {
  for (const s of [...W.shots]) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= s.g * dt; if (s.y > ROOF + 4 || s.vy > 0) continue; W.shots = W.shots.filter(o => o !== s); if (!host || s.x < rear(W) || s.x > FRONT) continue;
    const l = rnd(W) < .5 ? 1 : 0; for (const c of W.crew) if (c.y > ROOF / 2 && Math.abs(c.x - s.x) < 24) hurt(W, c, s.k ? 20 : 12); if (s.k) { blow(W, s.x, 1); if (rnd(W) < .4) fire(W, s.x, l); } else fire(W, s.x, l); }
}
function swallow(W) {
  if (W.cars.length <= 2) { W.phase = 'lost'; W.gap = 0; for (const c of W.crew) c.man = null; return; } const a = W.cars.shift() * PITCH + PITCH; W.gap = 45; W.took++; const gone = o => o.x >= a;
  W.holes = W.holes.filter(gone); W.fires = W.fires.filter(gone); W.foes = W.foes.filter(f => f.k !== 'hand' && (!f.aboard || gone(f)));
  for (const c of W.crew) if (c.x < a + 6) { c.x = a + 18; c.man = null; hurt(W, c, 35); }
}
// Who comes next. Groups, with time to breathe between them.
function direct(W, dt) {
  const L = leg(W), part = W.dist / L.len; if (L.boss && !W.boss && !W.beaten && part > .16) { const s = [.7, 1, 1.25][W.hard] * (.35 + .65 * crowd(W)); W.boss = { t: 0, hp: [230 * s, 230 * s, 230 * s, 520 * s], cd: [1, 2.6, 4.2], dead: 0 }; }
  if ((W.calm -= dt) > 0) return; const power = harm(W) * crowd(W);
  if (L.hand && (W.hand -= dt) <= 0) { W.hand = L.hand * between(W, .8, 1.2) * (alone(W, [4, 2.5, 1.6]) ?? 1); foe(W, 'hand'); } if (L.rock && (W.rock -= dt) <= 0) { W.rock = L.rock * between(W, .8, 1.2) * (alone(W, [4, 2.5, 1.6]) ?? 1); foe(W, 'rock'); }
  if ((W.wave -= dt) > 0) return; W.wave = between(W, 13, 18) + (alone(W, [24, 14, 9]) ?? 0); if (part > .94) return;
  let budget = (1.9 + .42 * W.leg + 1.1 * part) * power * (W.boss ? .5 : 1), side = rnd(W) < .5 ? -1 : 1; const bag = Object.entries(L.kinds).flatMap(([k, n]) => Array(n).fill(k));
  do { const k = bag[Math.floor(rnd(W) * bag.length)]; budget -= COST[k]; if (W.foes.length >= 24) return; for (let i = k === 'moth' ? 2 : 1; i--;) if (k === 'runner') foe(W, k, rear(W) - between(W, 330, 480), -16); else foe(W, k, side < 0 ? rear(W) - between(W, 140, 300) : FRONT + between(W, 60, 260), between(W, 250, 350)); if (k === 'moth') budget -= COST[k]; } while (budget > .3);
}
function clear(W) { W.holes = []; W.fires = []; W.foes = []; W.shots = []; W.bullets = []; W.boss = null; W.flash = 0; for (const c of W.crew) { c.down = 0; c.hp = most(W); c.carry = null; c.fire = false; c.hold = 0; } }
function arrive(W) {
  clear(W); W.phase = 'stop'; W.wait = 25; W.picked = -1; W.votes = {}; for (const c of W.crew) c.man = null;
  const left = UPS.map(u => u.id).filter(u => u !== 'van' && !has(W, u)); W.cards = []; if (W.cars.length < 5) W.cards.push('van'); while (W.cards.length < 3 && left.length) W.cards.push(left.splice(Math.floor(rnd(W) * left.length), 1)[0]);
}
function choose(W) {
  const n = W.cards.map((_, i) => Object.values(W.votes).filter(v => v === i).length), top = Math.max(...n), tied = n.flatMap((v, i) => v === top ? [i] : []); W.picked = tied[Math.floor(rnd(W) * tied.length)]; W.wait = 3;
  const id = W.cards[W.picked]; if (id === 'van') W.cars.unshift(W.cars[0] - 1); else W.ups.push(id); for (const c of W.crew) c.hp = most(W);
}
function depart(W) { if (W.phase === 'stop') { W.leg++; W.calm = leg(W).calm || 7; } W.phase = 'run'; W.dist = 0; W.gap = 100; W.press = Math.max(W.press, 72); W.wave = 0; W.hand = 24; W.rock = 14; W.cards = []; W.picked = -1; }

// ------------------------------------------------------------------ telling the others
const r0 = Math.round, r2 = v => Math.round(v * 100) / 100, PHASES = ['ready', 'run', 'stop', 'lost', 'won'];
export const say = c => [r0(c.x), r0(c.y), c.dir, CARRY.indexOf(c.carry), MAN.indexOf(c.man), r2(c.aim), (c.fire ? 1 : 0) + (c.swing ? 2 : 0) + (c.hold ? 4 : 0), r0(c.vx)];
// what a person's own browser says about them
export function hear(W, seat, a) {
  const c = W.crew.find(c => c.seat === seat); if (!c || !Array.isArray(a) || !num(a[0], 0, FRONT) || !num(a[1], 0, ROOF) || !CARRY[a[3]] && a[3] !== 0 || !MAN[a[4]] && a[4] !== 0 || !num(a[5], -4, 5) || !num(a[6], 0, 7) || !num(a[7], -200, 200)) return false;
  c.ox += c.x - a[0]; c.oy += c.y - a[1]; if (Math.abs(c.ox) > 120) c.ox = 0; [c.x, c.y] = a; c.dir = a[2] < 0 ? -1 : 1; c.carry = CARRY[a[3]]; c.man = c.down ? null : MAN[a[4]]; c.aim = a[5]; c.fire = !!(a[6] & 1); if (a[6] & 2 && !c.swing) c.swing = .38; c.hold = a[6] & 4 ? .5 : 0; c.vx = a[7]; c.heard = 0; return true;
}
export const pack = W => ({
  a: [W.hard, PHASES.indexOf(W.phase), r2(W.wait), W.leg, r0(W.dist), r2(W.v), r2(W.gap), r2(W.press), r2(W.lamp), r2(W.flash), r2(W.bolt), r2(Math.min(99, W.calm)), r2(W.wave), r2(W.hand), r2(W.rock), W.picked, W.ids, W.beaten ? 1 : 0, W.took], n: W.cars.length, u: W.ups.map(id => UPS.findIndex(u => u.id === id)), k: W.cards.map(id => UPS.findIndex(u => u.id === id)), v: Object.entries(W.votes).map(([s, v]) => [+s, v]),
  h: W.holes.map(h => [h.id, r0(h.x), h.l]), f: W.fires.map(f => [f.id, r0(f.x), f.l, r2(f.s), r0(f.t)]), e: W.foes.map(f => [f.id, KINDS.indexOf(f.k), r0(f.x), r0(f.y), r0(f.hp), f.st, r2(f.t), f.k === 'runner' ? r2(f.tx) : r0(f.tx), r0(f.ty)]), s: W.shots.map(s => [s.id, s.k, r0(s.x), r0(s.y), r0(s.vx), r0(s.vy), s.g]),
  b: W.boss && [r2(W.boss.t), W.boss.hp.map(r0), W.boss.cd.map(r2), r2(W.boss.dead)], c: W.crew.map(c => [c.seat, c.name, c.bot ? 1 : 0, r0(c.hp), r2(c.down), Object.values(c.n), say(c)])
});
// Take over the host's world. me: my own seat, which stays where it is. False if it isn't a world.
export function unpack(W, d, me = -1) {
  const all = (a, n, max) => Array.isArray(a) && a.length <= max && a.every(r => Array.isArray(r) && r.length === n && r.every(v => Number.isFinite(v))), ups = (a, n) => Array.isArray(a) && a.length <= n && a.every(i => UPS[i]);
  if (!d || typeof d !== 'object' || !all([d.a], 19, 1) || !PHASES[d.a[1]] || !LEGS[d.a[3]] || !HARD[d.a[0]] || !Number.isInteger(d.n) || d.n < 2 || d.n > 5 || !ups(d.u, 13) || !ups(d.k, 3) || !all(d.v, 2, 4) || !all(d.h, 3, 12) || !all(d.f, 5, 8) || !all(d.e, 9, 40) || !d.e.every(r => KINDS[r[1]]) || !all(d.s, 7, 60) || !Array.isArray(d.c) || d.c.length > 4) return false;
  if (d.b && !(Array.isArray(d.b) && all([d.b[1]], 4, 1) && all([d.b[2]], 3, 1) && Number.isFinite(d.b[0]) && Number.isFinite(d.b[3]))) return false;
  if (!d.c.every(r => Array.isArray(r) && num(r[0], 0, 3) && typeof r[1] === 'string' && r[1].length <= 16 && num(r[3], 0, 150) && num(r[4], 0, 14) && all([r[5]], 6, 1) && all([r[6]], 8, 1))) return false;
  let ph, pick, beaten, gap = W.gap, lamp = W.lamp; [W.hard, ph, W.wait, W.leg, W.dist, W.v, W.gap, W.press, W.lamp, W.flash, W.bolt, W.calm, W.wave, W.hand, W.rock, pick, W.ids, beaten, W.took] = d.a; W.phase = PHASES[ph]; W.picked = pick; W.beaten = !!beaten;
  const mine = W.crew.find(c => c.seat === me); if (mine && mine.man === 'lamp') W.lamp = lamp; W.cars = [0, 1, 2, 3, 4].slice(5 - d.n); W.ups = d.u.map(i => UPS[i].id); W.cards = d.k.map(i => UPS[i].id); W.votes = Object.fromEntries(d.v);
  const same = (list, rows, make) => { const old = new Map(list.map(o => [o.id, o])); return rows.map(r => { const o = old.get(r[0]), n = make(r); if (!o) return { ox: 0, oy: 0, ow: 0, ...n }; const ox = o.ox + o.x - n.x, oy = o.oy + (o.y || 0) - (n.y || 0); return Object.assign(o, n, Math.hypot(ox, oy) < 160 ? { ox, oy } : { ox: 0, oy: 0 }); }); };
  const hp = new Map(W.foes.map(f => [f.id, f.hp])), was = W.boss ? W.boss.hp : [];
  W.holes = same(W.holes, d.h, ([id, x, l]) => ({ id, x, l })); W.fires = same(W.fires, d.f, ([id, x, l, s, t]) => ({ id, x, l, s, t }));
  W.foes = same(W.foes, d.e, ([id, k, x, y, hp, st, t, tx, ty]) => ({ id, k: KINDS[k], x, y, hp, st, t, tx, ty })); for (const f of W.foes) { state(f); if (f.hp < hp.get(f.id) - 1) f.ow = .12; } W.shots = same(W.shots, d.s, ([id, k, x, y, vx, vy, g]) => ({ id, k, x, y, vx, vy, g }));
  W.boss = d.b ? { ow: 0, ...W.boss, t: d.b[0], hp: d.b[1], cd: d.b[2], dead: d.b[3] } : null; if (W.boss && W.boss.hp.some((v, i) => v < was[i] - 1)) W.boss.ow = .1;
  W.crew = W.crew.filter(c => d.c.some(r => r[0] === c.seat));
  for (const [seat, name, bot, hp, down, n, own] of d.c) { const c = join(W, { seat, name, bot: !!bot }), first = !c.seen; c.seen = true; if (hp < c.hp - 3) c.ow = .3; c.hp = hp; c.down = down; Object.keys(c.n).forEach((k, i) => { c.n[k] = n[i]; }); if (seat !== me) { c.mine = false; if (first || bot || c.heard > 1) hear(W, seat, own); } else { c.mine = true; if (first) hear(W, seat, own); } if (c.down) { c.man = null; c.fire = false; } c.x = Math.max(c.x, rear(W) + 6); }
  return true;
}
