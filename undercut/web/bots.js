// Bot drivers. They press the same pedals as you, in the same car, on the same tyres.
import { CARS, TYRES, tyreGrip, bestTyre, lost, rescue } from './sim.js';
import { PIT, clamp, lerp, rel, wrap, valueAt, pointAt, smooth, random } from './track.js';
const G = 9.81;
export const LEVELS = [{ name: 'Easy', pace: .84 }, { name: 'Medium', pace: .92 }, { name: 'Hard', pace: .985 }];

// how fast a car can go at each step of the racing line, for a given grip
const saved = {};
export function speeds(t, kind, grip) {
  const g = clamp(Math.round(grip * 20) / 20, .3, 1.1), key = t.id + kind + g; if (saved[key]) return saved[key];
  const S = CARS[kind], mu = S.grip * g * .96, N = t.N, v = new Float32Array(N), press = u => mu * (1 - .045 * S.down * u * u / S.m / G) * (G + S.down * u * u / S.m), top = (S.power / S.drag) ** (1 / 3);
  for (let i = 0; i < N; i++) { const k = Math.abs(t.bend[i]), hill = clamp(t.crest[i], -.004, .004); let u = 12; while (u < top && u * u * k < press(u) + hill * u * u * mu) u += .25; v[i] = Math.min(u, top); }
  const left = i => { const lat = v[i] * v[i] * Math.abs(t.bend[i]) / press(v[i]); return Math.sqrt(Math.max(0, 1 - lat * lat)); };
  for (let r = 0; r < 2; r++) for (let j = N - 1; j >= 0; j--) { const i = j, n = (i + 1) % N, a = press(v[n]) * left(n) * .86 + S.drag * v[n] ** 2 / S.m + G * t.slope[i]; v[i] = Math.min(v[i], Math.sqrt(v[n] ** 2 + 2 * Math.max(1, a) * t.ds)); }
  for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, a = Math.min(press(v[i]) * .55 * left(i), S.power * .92 / S.m / Math.max(v[i], 10)) - S.drag * v[i] ** 2 / S.m - G * t.slope[i]; v[n] = Math.min(v[n], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * a * t.ds))); }
  return saved[key] = v;
}
export const gripNow = (c, wet) => { const w = Math.max(...c.wear), cold = Math.max(...c.temp.map(v => { const h = v - TYRES[c.tyre].temp; return h < 0 ? h * h * .6 : h * h * .3; })) / 3844; return (1 - Math.min(.12, cold)) * tyreGrip(c.tyre, wet) * (1 - .07 * w - (w > .75 ? (w - .75) * .5 : 0)) * (1 - .3 * Math.max(...c.hurt.w)) * (1 - .10 * c.hurt.front); };

export function needsStop(W, c) {
  const left = W.laps - c.prog / W.t.len, H = c.hurt, worn = Math.max(...c.wear), best = bestTyre(W.wet, left, W.laps);
  if (left < 1 && lost(c) === 0) return false;
  if (lost(c) || H.front > .55 || H.rear > .6 || Math.max(...H.w) > .45) return true;
  if (left < .98) return false;
  if (tyreGrip(best, W.wet) - tyreGrip(c.tyre, W.wet) > .09 + .05 * c.bot.nerve) return true;
  return worn + worn / Math.max(.2, c.sinceStop / W.t.len) * Math.min(left, 1) > .94 + .05 * c.bot.nerve;
}

export function drive(W, c, dt) {
  const t = W.t, B = c.bot || (c.bot = brain(c)), S = CARS[c.kind], u = c.input; if (c.pit || c.out) { B.side = 0; if (c.pit === 1) { c.next = bestTyre(W.wet, W.laps - c.prog / t.len, W.laps); c.sinceStop = 0; } return; }
  c.sinceStop = (c.sinceStop || 0) + Math.max(0, c.vx) * dt; const s = rel(c.s, t.len);
  if (!W.go) { u.gas = .6; u.brake = 0; u.angle = 0; B.start = W.time; return; }
  if (c.done && !B.cool) B.cool = 1;
  const grip = gripNow(c, W.wet);
  // choose where on the road to be: the racing line, moved over for other cars
  B.think -= dt; if (B.think <= 0) {
    B.think = .1; let want = 0, cap = 1e9; const base = t.line[c.i];
    for (const o of W.cars) {
      if (o === c || o.pit || o.out > 4) continue; const gap = rel(o.s - c.s, t.len), ov = o.vx * Math.cos(o.a - c.a), side = o.d - c.d;
      if (gap < -7 || gap > 110) continue;
      if (Math.abs(side) < 2.5 && gap > 0) cap = Math.min(cap, Math.max(4, ov) + Math.sqrt(14 * grip * Math.max(0, gap - 6.6 - c.vx * .05)) - (gap < 6.6 ? 2 : 0)); // always able to stop behind it
      if (gap < 6.4) { if (Math.abs(side) < 3.2) want = o.d - Math.sign(side || 1) * 3 - base; } // alongside: leave room
      else if (gap < 9 + Math.max(0, c.vx - ov) * 2.2 + c.vx * .12 && Math.abs(o.d - (base + B.side)) < 2.6) { const go = Math.abs(side) > 1.1 ? -Math.sign(side) : o.d > 0 ? -1 : 1; want = o.d + (Math.abs(o.d + go * 3) > t.half - 1.2 ? -go : go) * 3 - base; }
    }
    const lim = t.half - 1.25; B.want = clamp(base + want, -lim, lim) - base; B.cap = cap; B.stop = needsStop(W, c);
    B.wob = lerp(B.wob, (B.rnd() - .5) * 2 * (1 - B.pace), .1);
  }
  B.side += clamp(B.want - B.side, -dt * 3.2, dt * 3.2);
  const V = speeds(t, c.kind, grip); let pitting = B.stop && s > PIT.inn - 90 && s < PIT.from + 40;
  const ahead = c.vx * .07 + 1, f = clamp(6 + c.vx * .27, 8, 26); let d = valueAt(t, t.line, c.s + f) + B.side, goal = valueAt(t, V, c.s + ahead) * B.pace * (1 - .05 * W.wet) * (1 + B.wob * .1);
  const early = smooth(0, 9, Math.abs(c.d - t.line[c.i])); goal *= 1 - .16 * early; // off the line there is less room for the corner
  if (c.prog < 700) goal *= .88 + .12 * smooth(150, 700, c.prog); // everyone is careful at the first corners
  if (B.cool) goal = Math.min(goal * .7, 45);
  if (pitting) { d = lerp(-4.8, PIT.d, smooth(PIT.inn - 20, PIT.from, s + f)); goal = Math.min(goal, lerp(48, 24, smooth(PIT.inn - 60, PIT.from - 20, s))); }
  goal = Math.min(goal, B.cap); if (lost(c)) goal = Math.min(goal, 24);
  const p = pointAt(t, c.s + f, d), dx = p.x - c.x, dz = p.z - c.z, sn = Math.sin(c.a), cs = Math.cos(c.a), fw = dx * sn + dz * cs, lf = dx * cs - dz * sn, D2 = fw * fw + lf * lf, bend = 2 * lf / D2, L = S.a + S.b;
  const v = Math.max(c.vx, 1), turn = clamp(bend * v, -3, 3), slide = Math.atan2(c.vy + S.a * c.r, v);
  let ang = Math.atan(L * bend) + (turn - c.r) * (v > 8 ? .09 : 0); if (v > 6) ang = clamp(ang, slide - S.ap * 1.15, slide + S.ap * 1.15); u.angle = clamp(ang, -S.lock, S.lock);
  const e = goal - c.vx, used = Math.min(1, Math.abs(c.ay) / (S.grip * grip * (G + S.down * v * v / S.m)));
  const loose = Math.abs(Math.atan2(c.vy - S.b * c.r, v)) / S.ap; // how much the back is sliding
  u.gas = clamp(e * .45 + .25, 0, 1) * (1 - .5 * used * used) * clamp(2.1 - loose * 1.3, 0, 1) * (W.time - B.start < B.slow ? 0 : 1); u.brake = clamp(-(e + .4) * .16, 0, 1) * (1 - .45 * used) * clamp(2.3 - loose * 1.3, .1, 1); if (u.brake > .02) u.gas = 0;
  // spun round or against a wall: back up, and if that fails get put back on the road
  const face = Math.cos(c.a - t.a[c.i]);
  if (c.vx < 2.5 && !B.back) { c.stuck += dt; if (c.stuck > 1.6) { B.back = 1.5; B.tries++; } } else if (c.vx > 8) { c.stuck = 0; B.tries = 0; }
  if (face < -.2 && Math.abs(c.vx) < 6 || B.tries > 2) { B.lost += dt; if (B.lost > 2.5) { rescue(W, c); B.lost = B.tries = B.back = 0; } } else B.lost = 0;
  if (B.back) { B.back = Math.max(0, B.back - dt); u.gas = 0; u.brake = 1; u.angle = -Math.sign(lf) * S.lock * .8; if (!B.back) c.stuck = 0; }
}
export function brain(c) { const r = random(c.id * 977 + 13), lv = LEVELS[c.level ?? 1]; return { rnd: r, pace: lv.pace * (.985 + r() * .03), nerve: r(), slow: .08 + r() * .25, side: 0, want: 0, cap: 1e9, wob: 0, think: r() * .1, start: 0, tries: 0, lost: 0, back: 0 }; }
