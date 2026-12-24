// Car physics, tyres, weather, damage and pit stops. No drawing here, so the tests run this same file.
// Wheels are always in the order front left, front right, rear left, rear right.
import { PIT, valueAt, clamp, lerp, smooth, wrap, rel, random, find, pointAt, angleAt, heightAt, surface, inPitZone } from './track.js';
const G = 9.81, hypot = Math.hypot;
export const DT = 1 / 240;

export const CARS = {
  formula: { name: 'Formula', m: 800, I: 1150, a: 1.85, b: 1.55, tf: 1.60, tr: 1.53, h: .30, R: .36, power: 745e3, drag: .92, down: 2.9, front: .425, back: 1.12, grip: 1.72, ap: .105, kp: .095, lock: .34, brakes: 46e3, bias: .63,
    tops: [30, 41, 51, 61, 71, 80, 89, 99], rpm: 12000, idle: 4000, nose: 2.98, tail: 2.5, half: .97, weak: 1.35, out: 19 },
  gt: { name: 'GT', m: 1300, I: 2150, a: 1.42, b: 1.28, tf: 1.69, tr: 1.67, h: .37, R: .35, power: 430e3, drag: .82, down: 1.25, front: .42, back: 1.18, grip: 1.52, ap: .125, kp: .11, lock: .46, brakes: 34e3, bias: .71,
    tops: [23, 34, 45, 57, 69, 83], rpm: 8200, idle: 1600, nose: 2.44, tail: 2.36, half: 1.0, weak: .85, out: 22 }
};

// dry, damp (half wet) and soaked grip; how many times the hard tyre's wear; the temperature it likes
export const TYRES = [
  { id: 'S', name: 'Soft', color: '#e8322b', grip: [1.03, .66, .43], life: .62, temp: 88, about: 'Fastest, wears out soonest' },
  { id: 'M', name: 'Medium', color: '#f4c414', grip: [1, .64, .42], life: 1.12, temp: 92, about: 'In between' },
  { id: 'H', name: 'Hard', color: '#f2f2ee', grip: [.97, .62, .41], life: 1.9, temp: 97, about: 'Slowest, lasts longest' },
  { id: 'I', name: 'Inter', color: '#33a852', grip: [.88, .85, .70], life: 1.3, temp: 72, about: 'For a damp track' },
  { id: 'W', name: 'Wet', color: '#2a72e5', grip: [.80, .80, .795], life: 1.7, temp: 62, about: 'For heavy rain' }
];
export function tyreGrip(k, wet) { const g = TYRES[k].grip; return wet < .45 ? lerp(g[0], g[1], wet / .45) : lerp(g[1], g[2], (wet - .45) / .55); }
export function bestTyre(wet, lapsLeft, laps) { let best = 0, top = -1; for (let k = 0; k < 5; k++) { const g = tyreGrip(k, wet) - (lapsLeft / laps > TYRES[k].life * .95 ? .045 * (lapsLeft / laps / TYRES[k].life) : 0); if (g > top) { top = g; best = k; } } return best; }

// ------------------------------------------------------------------ weather
// Everyone in a race has the same seed, so everyone gets the same rain at the same moment.
export const WEATHER = ['Dry', 'Rain', 'Changeable'];
export function forecast(seed, kind, seconds) {
  const r = random(seed), n = Math.ceil(seconds) + 1200, rain = new Float32Array(n), wet = new Float32Array(n); let marks = [[0, 0], [n, 0]];
  if (kind === 1) { const a = .55 + r() * .4; marks = [[0, a]]; for (let t = 60; t < n; t += 60 + r() * 60) marks.push([t, clamp(a + (r() - .5) * .5, .35, 1)]); marks.push([n, a]); }
  if (kind === 2) {
    const dry = r() < .65, hit = seconds * (.25 + r() * .25), top = .5 + r() * .5, stop = hit + seconds * (.35 + r() * .5);
    marks = dry ? [[0, 0], [hit, 0], [hit + 25, top], [stop, top * .8], [stop + 30, 0], [n, 0]] : [[0, top], [hit, top * .8], [hit + 30, 0], [n, 0]];
  }
  let k = 0, w = marks[0][1];
  for (let t = 0; t < n; t++) { while (k < marks.length - 2 && t >= marks[k + 1][0]) k++; const [a, x] = marks[k], [b, y] = marks[k + 1]; const v = rain[t] = lerp(x, y, clamp((t - a) / (b - a || 1), 0, 1)); w += v > w ? (v - w) * .035 : (v - w) * .013; wet[t] = w; }
  return { rain, wet, at(t) { t = clamp(t, 0, n - 1.01); const i = t | 0, f = t - i; return { rain: lerp(rain[i], rain[i + 1], f), wet: lerp(wet[i], wet[i + 1], f) }; },
    // the next big change: { in: seconds, rain: true or false }
    next(t) { const now = rain[clamp(t | 0, 0, n - 1)] > .12; for (let i = Math.max(0, t | 0); i < Math.min(n, t + 240); i++) if (rain[i] > .12 !== now) return { in: i - t, rain: !now }; return null; } };
}

// ------------------------------------------------------------------ a car
export function makeCar(id, kind, extra = {}) {
  return { id, kind, x: 0, z: 0, a: 0, vx: 0, vy: 0, r: 0, w: [0, 0, 0, 0], steer: 0, gear: 0, rpm: 0, cut: 0, thr: 0, brk: 0, ax: 0, ay: 0, i: -1, s: 0, d: 0, y: 0, prog: 0, last: null,
    tyre: 1, next: 1, wear: [0, 0, 0, 0], temp: [78, 78, 78, 78], slip: [0, 0, 0, 0], under: [0, 0, 0, 0], load: [1, 1, 1, 1],
    hurt: { w: [0, 0, 0, 0], front: 0, rear: 0, engine: 0 }, dents: [0, 0, 0, 0, 0, 0, 0, 0], out: 0, jolt: 0, hit: null,
    pit: 0, box: 0, wait: 0, stops: 0, laps: 0, lapAt: 0, lapTimes: [], best: 0, done: 0, tow: 0, help: 1, input: { steer: 0, gas: 0, brake: 0, angle: null }, stuck: 0, ...extra };
}
// line cars up two by two behind the start line
// apart: for qualifying, spread out along the end of the lap, each with a clear road
export function onGrid(t, car, slot, apart) {
  const s = apart ? -40 - slot * 60 : -11 - slot * 8, d = apart ? valueAt(t, t.line, s) : slot % 2 ? -3.3 : 3.3, p = pointAt(t, s, d);
  Object.assign(car, { x: p.x, z: p.z, a: p.a, y: p.y, vx: 0, vy: 0, r: 0, prog: s, box: slot, i: -1 }); find(t, car.x, car.z, Math.round(wrap(s, t.len) / t.ds) % t.N, car); car.last = car.s; return car;
}
export const lost = c => c.hurt.w.filter(v => v >= 1).length;

const kC = 1.42, kB = Math.tan(Math.PI / 2 / kC);
const bite = q => Math.sin(kC * Math.atan(kB * q)); // tyre force rises to a peak at 1, then the tyre slides
const o1 = {};

// world: { t: track, cars, rain, wet, wear: wear per metre for a tyre with life 1, go: racing yet }
export function step(W, c, dt) {
  const t = W.t, S = CARS[c.kind], u = c.input;
  if (c.pit) return pitStep(W, c, dt);
  const dead = c.out > 0; if (dead) c.out += dt;
  let gas = dead || !W.go ? 0 : u.gas, brake = dead ? .35 : !W.go ? 1 : u.brake, v = hypot(c.vx, c.vy), back = false;
  if (!dead && W.go && u.brake > .1 && c.vx < 1.5 && c.vx > -7 && gas < .05) { back = true; gas = u.brake * .4; brake = 0; } // brake pedal at a standstill is reverse
  c.thr = back ? 0 : gas; c.brk = brake;
  // steering: help keeps the front tyres near their best angle. Damaged wheels point the wrong way.
  const front = v > 1 ? Math.atan2(c.vy + S.a * c.r, Math.max(Math.abs(c.vx), 1)) : 0, help = c.help;
  let want;
  if (u.angle != null) want = u.angle;
  else { const lim = S.ap * [1.9, 1.35, 1.12][help] * (1 + .25 * W.wet * (help < 2)), follow = smooth(3, 14, v); want = lerp(u.steer * S.lock, front * [.72, .92, 1][help] + u.steer * lim, follow); if (help === 2) want -= clamp(c.r - v * Math.tan(clamp(want, -.3, .3)) / (S.a + S.b), -1, 1) * .04; }
  const H = c.hurt, bent = (H.w[0] - H.w[1]) * .035; want = clamp(want, -S.lock, S.lock);
  c.steer += clamp(want - c.steer, -dt * 4.2, dt * 4.2);
  // engine and gearbox
  const wr = Math.max(H.w[2] < 1 ? c.w[2] : 0, H.w[3] < 1 ? c.w[3] : 0) * S.R, tops = S.tops; let q = Math.abs(wr) / tops[c.gear];
  if (c.cut > 0) c.cut -= dt;
  else if (q > .97 && c.gear < tops.length - 1 && !back) { c.gear++; c.cut = c.kind === 'gt' ? .09 : .04; }
  else if (c.gear > 0 && Math.abs(c.vx) < tops[c.gear - 1] * .80) { c.gear--; c.cut = .03; }
  q = Math.min(1.06, Math.abs(wr) / tops[c.gear]); c.rpm += (Math.max(S.idle + gas * 900, q * S.rpm) - c.rpm) * Math.min(1, dt * 22);
  const miss = H.engine > .3 ? (Math.sin(W.time * 37) > 1.25 - H.engine ? .3 : 1) : 1;
  let pull = back ? -S.m * 3 * gas / .4 : q > 1.03 || c.cut > 0 ? 0 : gas * S.power * (.40 + .85 * q - .25 * q * q) * (1 - .55 * H.engine) * miss / Math.max(Math.abs(wr), tops[0] * .36);
  if (H.engine > .6 && gas > .3) H.engine = Math.min(1, H.engine + dt * .002 * gas); // a hurt engine gets worse if you keep pushing it
  if (gas < .05 && c.gear >= 0 && !back) pull -= S.m * .55 * smooth(3, 20, Math.abs(c.vx));
  // weight on each wheel
  const v2 = v * v, L = S.a + S.b, air = W.tow === false ? 0 : c.tow, down = S.down * v2 * (1 - .10 * air), df = down * S.front * (1 - .75 * H.front), dr = down * (1 - S.front) * (1 - .8 * H.rear);
  const crest = clamp(1 + t.crest[c.i] * v2 / G, .55, 1.6), wt = S.m * G * crest, tx = S.m * c.ax * S.h / L, ty = S.m * c.ay * S.h;
  const fz = [(wt * S.b / L + df - tx) / 2 - ty * .53 / S.tf, (wt * S.b / L + df - tx) / 2 + ty * .53 / S.tf, (wt * S.a / L + dr + tx) / 2 - ty * .47 / S.tr, (wt * S.a / L + dr + tx) / 2 + ty * .47 / S.tr];
  // tyres
  let fx = 0, fy = 0, mz = 0; const T = TYRES[c.tyre], road = tyreGrip(c.tyre, W.wet), sn = Math.sin(c.a), cs = Math.cos(c.a), base = S.m * G / 4;
  const spin = (c.w[2] - c.w[3]) * S.R, locker = clamp(spin * 900, -.45 * Math.abs(pull) - 300, .45 * Math.abs(pull) + 300);
  for (let k = 0; k < 4; k++) {
    const px = k < 2 ? S.a : -S.b, py = (k % 2 ? -.5 : .5) * (k < 2 ? S.tf : S.tr), wx = c.vx - c.r * py, wy = c.vy + c.r * px, dl = k < 2 ? c.steer + bent : (H.w[2] - H.w[3]) * .02;
    const cd = Math.cos(dl), sd = Math.sin(dl), lx = wx * cd + wy * sd, ly = -wx * sd + wy * cd, F = clamp(fz[k], base * .06, base * 6); c.load[k] = F / base;
    const under = c.under[k] = surface(t, c.i, c.d + py + px * Math.sin(c.a - t.a[c.i]));
    if (H.w[k] >= 1) { // no wheel: that corner scrapes along the ground
      const s = Math.max(hypot(wx, wy), .8), f = F * .42; const ax = -f * wx / s, ay = -f * wy / s; fx += ax; fy += ay; mz += px * ay - py * ax; c.w[k] = 0; c.slip[k] = v > 3 ? 1 : 0; continue;
    }
    const heat = c.temp[k] - T.temp, worn = c.wear[k];
    let mu = S.grip * (k < 2 ? 1 : S.back) * road * (1 - Math.min(.16, (heat / 62) ** 2 * (heat < 0 ? .6 : 1))) * (1 - .07 * worn - (worn > .75 ? (worn - .75) * .55 : 0)) * (1 - .045 * (F / base - 1)) * (1 - .45 * H.w[k]);
    if (worn >= 1) mu *= .72;
    if (W.wet > .55 && c.tyre !== 4) mu *= 1 - .12 * (W.wet - .55) / .45 * smooth(45, 75, v); // floating on standing water
    if (under === 1) mu *= .96 - .16 * W.wet; else if (under === 2) mu *= .52 - .14 * W.wet; else if (under === 3) mu *= .60;
    const div = Math.max(Math.abs(lx), 3.2), al = ly / div; let om = c.w[k];
    // brakes and engine turn the wheel; the ground turns it back
    let tb = brake * S.brakes * (k < 2 ? S.bias : 1 - S.bias) / 2, te = k < 2 ? 0 : pull / 2 + (k === 2 ? -locker : locker) / 2;
    const now = (om * S.R - lx) / div / S.kp;
    if (help && u.angle == null || u.angle != null) { const lvl = u.angle != null ? 1.05 : help === 2 ? 1 : 1.5; const both = hypot(now, al / S.ap); if (now < 0 && (k < 2 ? -now : both) > lvl) tb *= Math.max(.04, 1 - ((k < 2 ? -now : both) - lvl) * 1.8); if (now > 0 && both > lvl && te > 0) te *= Math.max(.04, 1 - (both - lvl) * 2.2); }
    const J = k < 2 ? 1.1 : 1.6, sq = now, aq = al / S.ap, rho = Math.max(hypot(sq, aq), 1e-4), f = mu * F * bite(rho) / rho;
    const stiff = f * S.R * S.R / (div * S.kp * J), trq = (te - f * sq) * S.R / J; om += dt * trq / (1 + dt * stiff);
    const tbw = dt * tb * S.R / J / (1 + dt * stiff); om = Math.abs(om) <= tbw ? 0 : om - Math.sign(om) * tbw; c.w[k] = om;
    const s2 = (om * S.R - lx) / div / S.kp, r2 = Math.max(hypot(s2, aq), 1e-4), f2 = mu * F * bite(r2) / r2; let ux = f2 * s2, uy = -f2 * aq;
    const roll = F * (under === 2 ? .055 : under === 3 ? .30 : .012) + (worn >= 1 ? F * .05 : 0); ux -= roll * clamp(lx, -1, 1);
    const wxf = ux * cd - uy * sd, wyf = ux * sd + uy * cd; fx += wxf; fy += wyf; mz += px * wyf - py * wxf;
    // rubbing makes heat and wears the tyre away
    const rub = hypot(om * S.R - lx, ly), work = f2 * r2 * rub * .001, slick = c.tyre < 3; c.slip[k] = r2 > 1.15 && rub > 1.2 ? Math.min(1, (r2 - 1.15) * .7) : 0;
    c.temp[k] += dt * (work * (c.kind === 'gt' ? .30 : .20) + v * .05 - (c.temp[k] - lerp(30, 24, W.wet)) * (.024 + v * .0010 + W.wet * v * (slick ? .0006 : .0001)));
    const dryWets = !slick && W.wet < .3 ? 1 + (.3 - W.wet) * (c.tyre === 4 ? 9 : 5) : 1;
    c.wear[k] = Math.min(1, worn + dt * W.wear / T.life * dryWets * (v * .62 + Math.min(work, 60) * (c.kind === 'gt' ? 1.05 : 1.15)) * (under > 1 ? .5 : 1) * (heat > 18 ? 1.3 : 1));
  }
  // air, slopes, and the car itself
  fx -= S.drag * (1 - .32 * air) * (1 + .12 * H.rear) * c.vx * v; fy -= S.drag * 2 * c.vy * v * .5;
  const face = c.a - t.a[c.i], hill = -S.m * G * t.slope[c.i], bank = -S.m * G * (Math.abs(c.d) < t.half + 2 ? t.bank[c.i] : 0);
  fx += hill * Math.cos(face) + bank * Math.sin(face); fy += -hill * Math.sin(face) + bank * Math.cos(face);
  const ax = fx / S.m, ay = fy / S.m; c.ax += (ax - c.ax) * Math.min(1, dt * 14); c.ay += (ay - c.ay) * Math.min(1, dt * 14);
  c.vx += (ax + c.r * c.vy) * dt; c.vy += (ay - c.r * c.vx) * dt; c.r += mz / S.I * dt; c.r *= 1 - dt * .25;
  if (v < .6 && gas < .05) { c.vx *= .9; c.vy *= .9; c.r *= .9; }
  if (![c.vx, c.vy, c.r].every(Number.isFinite)) { c.vx = c.vy = c.r = 0; c.w = [0, 0, 0, 0]; }
  c.a += c.r * dt; c.x += (sn * c.vx + cs * c.vy) * dt; c.z += (cs * c.vx - sn * c.vy) * dt; c.jolt *= 1 - dt * 5;
  place(W, c); walls(W, c);
  if (!dead && (c.hurt.engine >= 1 || lost(c) > 1)) retire(c);
  if (!dead && c.d < PIT.wall - 1.5 && c.vx > 3 && c.vx < 70) { const s = rel(c.s, t.len); if (s > PIT.inn + 12 && s < PIT.from + 40) { c.pit = 1; c.wait = 0; c.pd = c.d; } }
}
export function retire(c) { if (!c.out) { c.out = .001; c.input.gas = 0; } }

// where the car is on the lap, and lap times
function place(W, c) {
  const t = W.t; find(t, c.x, c.z, c.i, c); c.prog += rel(c.s - c.last, t.len); c.last = c.s; c.y = heightAt(t, c.s, c.d);
  if (c.done || c.out) return;
  if (c.prog >= c.laps * t.len) { const now = W.time - (c.prog - c.laps * t.len) / Math.max(c.vx, 5); if (c.laps > 0) { const lap = now - c.lapAt; c.lapTimes.push(lap); if (!c.best || lap < c.best) c.best = lap; } c.lapAt = now; c.laps++; if (c.laps > W.laps) c.done = now; }
}

// ------------------------------------------------------------------ hitting things
// push: speed change in m/s along (nx, nz), at a point (px forward, py left) on the car
function damage(W, c, dv, px, py) {
  if (dv < 2.6 || c.pit) return; const S = CARS[c.kind], H = c.hurt, a = (dv - 2.6) / 11.5, L = S.nose;
  c.jolt = Math.min(1, c.jolt + dv / 14); c.hit = { dv, px, py, n: (c.hit ? c.hit.n : 0) + 1 };
  if (px > L * .45) H.front = Math.min(1, H.front + a * 1.5 * (c.kind === 'gt' ? .8 : 1.2));
  if (px < -S.tail * .5) { H.rear = Math.min(1, H.rear + a * 1.2); H.engine = Math.min(1, H.engine + a * .22); }
  if (c.kind === 'gt' && px > L * .5) H.engine = Math.min(1, H.engine + a * .25);
  if (dv > 9) H.engine = Math.min(1, H.engine + (dv - 9) * .03);
  for (let k = 0; k < 4; k++) { const wx = k < 2 ? S.a : -S.b, wy = (k % 2 ? -.5 : .5) * S.tf, near = 1 - hypot(px - wx, (py - wy) * 1.2) / 2; if (near > 0) H.w[k] = Math.min(1, H.w[k] + a * near * S.weak); if (H.w[k] > .93) H.w[k] = 1; }
  const z = Math.round(Math.atan2(py, px) / (Math.PI / 4)); for (let k = -1; k < 2; k++) { const j = wrap(z + k, 8); c.dents[j] = Math.min(1, c.dents[j] + a * (k ? .35 : 1)); }
  if (dv > S.out || H.engine >= 1 || lost(c) > 1) retire(c);
}
function shove(c, S, nx, nz, rx, rz, j) { // a push at a point (world offsets from the car)
  const sn = Math.sin(c.a), cs = Math.cos(c.a), jx = nx * j / S.m, jz = nz * j / S.m; c.vx += jx * sn + jz * cs; c.vy += jx * cs - jz * sn; c.r += (rz * nx - rx * nz) * j / S.I;
}
const speedAt = (c, rx, rz) => { const sn = Math.sin(c.a), cs = Math.cos(c.a); return [sn * c.vx + cs * c.vy + c.r * rz, cs * c.vx - sn * c.vy - c.r * rx]; };
const corners = c => { const S = CARS[c.kind], sn = Math.sin(c.a), cs = Math.cos(c.a); return [[S.nose, S.half], [S.nose, -S.half], [-S.tail, S.half], [-S.tail, -S.half]].map(([f, l]) => [f, l, f * sn + l * cs, f * cs - l * sn]); };

function walls(W, c) {
  const t = W.t, S = CARS[c.kind]; if (c.d < t.wallL[c.i] - 4 && c.d > -t.wallR[c.i] + 4 && !inPitZone(t, c.s)) return;
  for (const [f, l, rx, rz] of corners(c)) {
    find(t, c.x + rx, c.z + rz, c.i, o1); const i = o1.i, s = rel(o1.s, t.len); let hi = t.wallL[i], lo = -t.wallR[i];
    if (s > PIT.from && s < PIT.to) { if (c.d > PIT.wall) lo = PIT.wall + .3; else hi = PIT.wall - .3; }
    const over = o1.d > hi ? o1.d - hi : o1.d < lo ? o1.d - lo : 0; if (!over) continue;
    const sg = over > 0 ? -1 : 1, nx = Math.cos(t.a[i]) * sg, nz = -Math.sin(t.a[i]) * sg, deep = Math.min(Math.abs(over), 1.5); c.x += nx * deep; c.z += nz * deep;
    const [ux, uz] = speedAt(c, rx, rz), vn = ux * nx + uz * nz; if (vn >= 0) continue;
    const rn = rz * nx - rx * nz, j = -1.18 * vn / (1 / S.m + rn * rn / S.I); shove(c, S, nx, nz, rx, rz, j);
    const tx = nz, tz = -nx, vt = ux * tx + uz * tz, rt = rz * tx - rx * tz; shove(c, S, tx, tz, rx, rz, clamp(-vt / (1 / S.m + rt * rt / S.I), -.22 * j, .22 * j));
    damage(W, c, j / S.m * 1.15, f, l); c.scrape = Math.min(1, Math.abs(vt) / 20);
  }
}

// two cars touching: rectangles, pushed apart along the shallowest side. Only cars marked `mine` are changed,
// because each player's own browser works out what happens to their car.
export function bump(W, a, b) {
  if (a.pit || b.pit || a.out > 4 || b.out > 4) return; const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 36 || Math.abs(rel(a.s - b.s, W.t.len)) > 12) return;
  const A = corners(a), B = corners(b); let best = 1e9, nx = 0, nz = 0;
  for (const c of [a, b]) for (const q of [0, Math.PI / 2]) {
    const ex = Math.sin(c.a + q), ez = Math.cos(c.a + q), pr = (o, K) => { let lo = 1e9, hi = -1e9; for (const k of K) { const p = (o.x + k[2]) * ex + (o.z + k[3]) * ez; lo = Math.min(lo, p); hi = Math.max(hi, p); } return [lo, hi]; };
    const [a0, a1] = pr(a, A), [b0, b1] = pr(b, B), g1 = a1 - b0, g2 = b1 - a0; if (g1 <= 0 || g2 <= 0) return;
    if (g1 < best && g1 <= g2) { best = g1; nx = -ex; nz = -ez; } if (g2 < best && g2 < g1) { best = g2; nx = ex; nz = ez; }
  } // (nx, nz) now points from b towards a
  let x = 0, z = 0, n = 0; const inside = (o, px, pz) => { const S = CARS[o.kind], rx = px - o.x, rz = pz - o.z, sn = Math.sin(o.a), cs = Math.cos(o.a), f = rx * sn + rz * cs, l = rx * cs - rz * sn; return f < S.nose + .05 && f > -S.tail - .05 && Math.abs(l) < S.half + .05; };
  for (const k of A) if (inside(b, a.x + k[2], a.z + k[3])) { x += a.x + k[2]; z += a.z + k[3]; n++; } for (const k of B) if (inside(a, b.x + k[2], b.z + k[3])) { x += b.x + k[2]; z += b.z + k[3]; n++; }
  if (!n) { x = (a.x + b.x) / 2; z = (a.z + b.z) / 2; n = 1; } x /= n; z /= n;
  const Sa = CARS[a.kind], Sb = CARS[b.kind], ra = [x - a.x, z - a.z], rb = [x - b.x, z - b.z], share = a.mine && b.mine ? .5 : 1;
  if (a.mine) { a.x += nx * best * share; a.z += nz * best * share; } if (b.mine) { b.x -= nx * best * share; b.z -= nz * best * share; }
  const va = speedAt(a, ...ra), vb = speedAt(b, ...rb), ux = va[0] - vb[0], uz = va[1] - vb[1], vn = ux * nx + uz * nz; if (vn >= 0) return;
  const wa = ra[1] * nx - ra[0] * nz, wb = rb[1] * nx - rb[0] * nz, j = -1.15 * vn / (1 / Sa.m + 1 / Sb.m + wa * wa / Sa.I + wb * wb / Sb.I), tx = nz, tz = -nx, jt = clamp(-(ux * tx + uz * tz) * 200, -.2 * j, .2 * j);
  for (const [c, S, r, g] of [[a, Sa, ra, 1], [b, Sb, rb, -1]]) if (c.mine) { shove(c, S, nx * g, nz * g, ...r, j); shove(c, S, tx * g, tz * g, ...r, jt); const sn = Math.sin(c.a), cs = Math.cos(c.a); damage(W, c, j / S.m * .8, r[0] * sn + r[1] * cs, r[0] * cs - r[1] * sn); }
}

// ------------------------------------------------------------------ pit stops: the car drives itself through the pit lane
export const boxAt = c => -112 + c.box * 20.5;
export function repairs(c) { const H = c.hurt, list = [['Tyres', 2.4]]; if (H.front > .1) list.push(['Front wing', 3.5]); if (H.rear > .1) list.push(['Rear wing', 4]); H.w.forEach((v, k) => { if (v > .08) list.push([['Front left', 'Front right', 'Rear left', 'Rear right'][k] + ' wheel', v >= 1 ? 6 : 3.5]); }); if (H.engine > .2) list.push(['Engine', 6]); return list; }
function pitStep(W, c, dt) {
  const t = W.t; let s = rel(c.s, t.len); const box = boxAt(c), left = box - s, S = CARS[c.kind];
  if (c.pit === 2) {
    c.vx = 0; c.wait -= dt;
    if (c.wait <= 0) { const H = c.hurt; c.tyre = c.next; c.wear = [0, 0, 0, 0]; c.temp = Array(4).fill(TYRES[c.tyre].temp - 12); H.w = [0, 0, 0, 0]; H.front = H.rear = 0; H.engine = Math.min(H.engine, .15); c.dents = c.dents.map(v => v * .4); c.pit = 3; c.stops++; }
    c.w = [0, 0, 0, 0]; c.rpm += (S.idle - c.rpm) * dt * 4; c.thr = 0; c.brk = 1; return;
  }
  const top = s > PIT.out - 45 ? 40 : PIT.speed, want = c.pit === 1 ? Math.min(top, Math.sqrt(Math.max(0, 2 * 11 * (left - .1)))) : top;
  c.vx += clamp(want - c.vx, -28 * dt, 9 * dt); c.vx = Math.max(c.vx, c.pit === 1 && left > .3 ? 1.2 : 0); const ds = c.vx * dt, was = c.d; s += ds; c.thr = want > c.vx + .2 ? .6 : .1; c.brk = want < c.vx - .5 ? .6 : 0;
  // sideways: ease from wherever the car came in, into the lane, into the box, and back out
  const lane = lerp(c.pd ?? PIT.d, PIT.d, smooth(PIT.inn + 10, PIT.from + 30, s)), park = smooth(box - 17, box - 3, s) * (1 - smooth(box + 3, box + 17, s)), d = lerp(lerp(lane, PIT.box, park), -4.6, smooth(PIT.to + 8, PIT.out - 5, s));
  c.vy = 0; c.r = 0; c.d = d; const p = pointAt(t, s, d); c.x = p.x; c.z = p.z; c.y = p.y; c.a = angleAt(t, s) + Math.atan2(d - was, Math.max(ds, .02)) * Math.min(1, c.vx / 3); c.steer = 0; c.w = Array(4).fill(c.vx / S.R); c.slip = [0, 0, 0, 0]; c.under = [0, 0, 0, 0];
  c.gear = 1; c.rpm += (S.rpm * .55 - c.rpm) * dt * 4; c.s = wrap(s, t.len); c.i = Math.round(c.s / t.ds) % t.N; place(W, c); c.d = d;
  if (c.pit === 1 && box - s < .35) { c.pit = 2; c.wait = c.wait0 = repairs(c).reduce((a, r) => a + r[1], 0); c.vx = 0; }
  if (c.pit === 3 && s > PIT.out - 6) { c.pit = 0; c.pd = null; }
}

// ------------------------------------------------------------------ everything, one tick
export function tick(W, dt = DT) {
  W.time += dt; const cars = W.cars;
  if ((W.n = (W.n | 0) + 1) % 12 === 0) for (const c of cars) { // slipstream
    c.tow = 0; if (!c.mine || c.vx < 25) continue;
    for (const o of cars) if (o !== c && !o.pit && o.out < 1) { const gap = rel(o.s - c.s, W.t.len); if (gap > 3 && gap < 45 && Math.abs(o.d - c.d) < 2.4) c.tow = Math.max(c.tow, (1 - gap / 48) * (1 - Math.abs(o.d - c.d) / 3)); }
  }
  for (const c of cars) if (c.mine && c.out < 6) step(W, c, dt);
  if (W.apart) return; // in qualifying nobody can touch anyone
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) if (cars[i].mine || cars[j].mine) bump(W, cars[i], cars[j]);
}
// put a stuck car back on the road, pointing the right way
export function rescue(W, c) { const p = pointAt(W.t, c.s, W.t.line[c.i]); Object.assign(c, { x: p.x, z: p.z, a: p.a, vx: 0, vy: 0, r: 0, w: [0, 0, 0, 0], stuck: 0 }); place(W, c); }
// running order: finished cars by time, then by distance, then cars that are out
export function order(cars) { return [...cars].sort((a, b) => (b.done > 0) - (a.done > 0) || (a.done && b.done ? a.done - b.done : (a.out > 0) - (b.out > 0) || b.prog - a.prog)); }
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0];
