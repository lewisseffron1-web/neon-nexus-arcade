// The racetracks: shape, hills, walls, pit lane, and the fastest line round them.
// Directions: a car at angle a faces (sin a, cos a) in (x, z). Sideways distance d is positive to the left.
export const PIT = { d: -18, box: -23.2, wall: -11, from: -165, to: 150, inn: -250, out: 235, speed: 22.2, garage: 27.5 };
const HALF = 7; // half the road's width
export const wrap = (v, n) => ((v % n) + n) % n;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Corners: x, z, height, radius. The start line is at (0, 0) and the road runs towards +z there. `up` is the height of the start line.
export const TRACKS = [
  { id: 'seaside', name: 'Seaside', about: 'Fast and flowing, right by the water', run: 20, trap: 'gravel', up: 0,
    pts: [[0, 385, 1, 24], [-150, 325, 2, 55], [-260, 430, 6, 60], [-470, 430, 10, 85], [-570, 290, 12, 24], [-380, 225, 13, 34], [-400, 55, 12, 80], [-620, -60, 9, 55], [-600, -290, 5, 40], [-190, -290, 2, 26], [-135, -350, 1, 26], [0, -360, 0, 34]] },
  { id: 'forest', name: 'Forest Mountain', about: 'Big climbs, hairpins, trees close by', run: 13, trap: 'grass', up: 5,
    pts: [[0, 345, 21, 85], [-110, 455, 32, 55], [-340, 445, 45, 17], [-170, 335, 52, 17], [-400, 265, 60, 45], [-560, 400, 66, 38], [-705, 330, 63, 60], [-725, 120, 51, 50], [-560, -20, 40, 40], [-600, -190, 33, 65], [-520, -335, 23, 30], [-300, -300, 13, 34], [-215, -405, 5, 36], [-65, -405, 1, 40], [0, -325, 1, 45]] },
  { id: 'city', name: 'Harbour City', about: 'Tight streets, close walls and a tunnel', run: 2.4, wide: 3.5, trap: 'road', up: 3, tunnel: [[-480, -175], [-330, -300]],
    pts: [[0, 368, 3, 20], [-105, 352, 5, 26], [-128, 470, 9, 20], [-330, 492, 14, 24], [-352, 350, 13, 18], [-470, 318, 10, 30], [-505, 120, 6, 22], [-330, 78, 6, 20], [-318, -40, 5, 24], [-480, -70, 3, 24], [-500, -290, 1, 45], [-255, -318, 1, 22], [-225, -268, 2, 18], [-120, -285, 2, 22], [-85, -372, 3, 24], [0, -362, 3, 22]] }
];

const cache = {};
export function track(k) { return cache[k] || (cache[k] = build(TRACKS[k])); }

function build(T) {
  // straights joined by arcs, then measured out again in even steps of about 2 m
  const raw = [[0, 0, T.up]], P = T.pts;
  P.forEach((c, i) => {
    const a = P[i - 1] || [0, 0, T.up], b = P[i + 1] || [0, 0, T.up], u = Math.atan2(c[0] - a[0], c[1] - a[1]), v = Math.atan2(b[0] - c[0], b[1] - c[1]), turn = Math.atan2(Math.sin(v - u), Math.cos(v - u));
    const cut = c[3] * Math.tan(Math.abs(turn) / 2), n = 40; let x = c[0] - Math.sin(u) * cut, z = c[1] - Math.cos(u) * cut;
    for (let k = 0; k <= n; k++) { raw.push([x, z, c[2]]); const h = u + turn * (k + .5) / n, step = 2 * c[3] * Math.sin(Math.abs(turn) / 2 / n); x += Math.sin(h) * step; z += Math.cos(h) * step; }
  });
  const at = [0]; for (let i = 0; i < raw.length; i++) { const p = raw[i], q = raw[(i + 1) % raw.length]; at.push(at[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const len = at[raw.length], N = Math.round(len / 2), ds = len / N, F = () => new Float32Array(N);
  const t = { ...T, N, ds, len, x: F(), y: F(), z: F(), a: F(), curve: F(), slope: F(), crest: F(), bank: F(), L: F(), R: F(), wallL: F(), wallR: F(), kerbL: F(), kerbR: F(), half: HALF };
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds; while (at[j + 1] < s) j++;
    const f = (s - at[j]) / (at[j + 1] - at[j]), p = raw[j], q = raw[(j + 1) % raw.length]; t.x[i] = lerp(p[0], q[0], f); t.z[i] = lerp(p[1], q[1], f); t.y[i] = lerp(p[2], q[2], f);
  }
  const blur = (v, r, times) => { for (; times--;) { const c = v.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += c[wrap(i + k, N)]; v[i] = s / (2 * r + 1); } } };
  blur(t.x, 3, 3); blur(t.z, 3, 3); blur(t.y, 14, 4);
  const g = (v, i, h = 1) => (v[(i + h) % N] - v[wrap(i - h, N)]) / (2 * h * ds);
  for (let i = 0; i < N; i++) { t.a[i] = Math.atan2(g(t.x, i), g(t.z, i)); t.slope[i] = g(t.y, i, 2); }
  for (let i = 0; i < N; i++) { let d = t.a[(i + 1) % N] - t.a[wrap(i - 1, N)]; d = Math.atan2(Math.sin(d), Math.cos(d)); t.curve[i] = d / (2 * ds); t.crest[i] = g(t.slope, i, 3); }
  blur(t.curve, 3, 2);
  for (let i = 0; i < N; i++) t.bank[i] = clamp(-t.curve[i] * 5, -.07, .07); // the outside edge is a little higher
  blur(t.bank, 8, 2);
  // walls: as far out as this track allows, less where the road bends round or passes itself
  for (let i = 0; i < N; i++) {
    const s = rel(i * ds, len), pit = smooth(PIT.inn - 30, PIT.inn + 50, s) * (1 - smooth(PIT.out - 50, PIT.out + 30, s)), c = t.curve[i];
    for (const side of [1, -1]) {
      let w = HALF + T.run + (c * side < 0 ? Math.min(T.wide || 14, Math.abs(c) * 700) : 0);
      if (Math.abs(s) < 330) w = Math.min(w, 13);
      if (c * side > 0) w = Math.min(w, .7 / Math.abs(c));
      const nx = Math.cos(t.a[i]) * side, nz = -Math.sin(t.a[i]) * side;
      for (let j = 0; j < N; j += 4) {
        const gap = Math.abs(rel((j - i) * ds, len)); if (gap < 90) continue;
        const dx = t.x[j] - t.x[i], dz = t.z[j] - t.z[i], out = dx * nx + dz * nz, d = Math.hypot(dx, dz); if (out > d * .5) w = Math.min(w, d / 2 - 2.5);
      }
      (side > 0 ? t.wallL : t.wallR)[i] = side < 0 ? lerp(w, PIT.garage, pit) : w;
    }
    t.L[i] = t.R[i] = HALF;
  }
  const pull = v => { for (let r = 0; r < 2; r++) { const c = v.slice(); for (let i = 0; i < N; i++) { let m = 1e9; for (let k = -6; k <= 6; k++) m = Math.min(m, c[wrap(i + k, N)]); v[i] = m; } } blur(v, 8, 2); };
  pull(t.wallL); pull(t.wallR);
  for (let i = 0; i < N; i++) { // kerbs: inside every real corner, and outside where cars run wide on the way out
    const c = t.curve[i], back = t.curve[wrap(i - Math.round(26 / ds), N)], ahead = t.curve[wrap(i + Math.round(22 / ds), N)];
    t.kerbL[i] = c > .006 || back < -.011 || ahead < -.013 ? 1 : 0; t.kerbR[i] = c < -.006 || back > .011 || ahead > .013 ? 1 : 0;
    if (inPitZone(t, i * ds)) t.kerbR[i] = 0;
  }
  if (T.tunnel) t.tunnel = T.tunnel.map(([x, z]) => find(t, x, z).i);
  line(t); return t;
}
// distance round the lap, from -half to +half with the start line at 0
export function rel(s, len) { s = wrap(s, len); return s > len / 2 ? s - len : s; }
export const inPitZone = (t, s) => { s = rel(s, t.len); return s > PIT.inn - 10 && s < PIT.out + 10; };

// where something is on the track, searching out from the step it was at last
export function find(t, x, z, near, o = {}) {
  const N = t.N; let best = 1e18, i = near | 0;
  if (near == null || near < 0) { for (let k = 0; k < N; k += 3) { const d = (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2; if (d < best) { best = d; i = k; } } }
  const dist = k => (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2; best = dist(i);
  for (;;) { const f = (i + 1) % N, b = wrap(i - 1, N), df = dist(f), db = dist(b); if (df < best && df <= db) { best = df; i = f; } else if (db < best) { best = db; i = b; } else break; }
  const dx = x - t.x[i], dz = z - t.z[i], s = Math.sin(t.a[i]), c = Math.cos(t.a[i]);
  o.i = i; o.s = i * t.ds + clamp(dx * s + dz * c, -t.ds, t.ds); o.d = dx * c - dz * s; return o;
}
const val = (t, v, s) => { const f = wrap(s / t.ds, t.N), i = f | 0; return lerp(v[i], v[(i + 1) % t.N], f - i); };
export function angleAt(t, s) { const f = wrap(s / t.ds, t.N), i = f | 0, a = t.a[i]; let d = t.a[(i + 1) % t.N] - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * (f - i); }
export function heightAt(t, s, d) { return val(t, t.y, s) + val(t, t.bank, s) * clamp(d, -HALF - 2, HALF + 2); }
export function pointAt(t, s, d) { const a = angleAt(t, s); return { x: val(t, t.x, s) + Math.cos(a) * d, y: heightAt(t, s, d), z: val(t, t.z, s) - Math.sin(a) * d, a }; }
export const valueAt = val;
// what is under a wheel: 0 road, 1 kerb, 2 grass, 3 gravel
export function surface(t, i, d) {
  const e = d > 0 ? d - t.L[i] : -d - t.R[i]; if (e < 0) return 0;
  if (d < 0 && inPitZone(t, i * t.ds)) return 0;
  if (e < 1.3 && (d > 0 ? t.kerbL[i] : t.kerbR[i])) return 1;
  if (t.trap === 'road') return 0;
  return t.trap === 'gravel' && e > 5 && Math.abs(t.curve[i]) > .004 && d * t.curve[i] < 0 ? 3 : 2;
}

// the racing line: slide points sideways until the path bends as gently as it can
function line(t) {
  const step = 3, M = Math.floor(t.N / step), px = new Float64Array(M), pz = new Float64Array(M), nx = [], nz = [], o = new Float64Array(M), lim = HALF - 1.25;
  for (let i = 0; i < M; i++) { const k = i * step; px[i] = t.x[k]; pz[i] = t.z[k]; nx.push(Math.cos(t.a[k])); nz.push(-Math.sin(t.a[k])); }
  const w = i => (i + 4 * M) % M;
  const W = new Float64Array(M).fill(1); // points bunch up on the inside of a corner, so weigh by spacing to measure the real bend
  for (let it = 0; it < 3000; it++) {
    for (let i = 0; i < M; i++) { const a = w(i - 1), c = w(i + 1), h = (Math.hypot(px[i] - px[a], pz[i] - pz[a]) + Math.hypot(px[c] - px[i], pz[c] - pz[i])) / (4 * step); W[i] = h ** -3; }
    for (let i = 0; i < M; i++) {
      const a = w(i - 2), b = w(i - 1), c = w(i + 1), d = w(i + 2), A = W[b], B = W[i], C = W[c];
      const g = p => A * (p[a] - 2 * p[b] + p[i]) - 2 * B * (p[b] - 2 * p[i] + p[c]) + C * (p[i] - 2 * p[c] + p[d]);
      const v = clamp(o[i] - 1.4 * (g(px) * nx[i] + g(pz) * nz[i]) / (A + 4 * B + C), -lim, lim), e = v - o[i]; o[i] = v; px[i] += nx[i] * e; pz[i] += nz[i] * e;
    }
  }
  t.line = new Float32Array(t.N); t.bend = new Float32Array(t.N);
  for (let i = 0; i < t.N; i++) { const f = i / step, k = Math.floor(f) % M; t.line[i] = lerp(o[k], o[(k + 1) % M], f - Math.floor(f)); }
  const X = i => t.x[i] + Math.cos(t.a[i]) * t.line[i], Z = i => t.z[i] - Math.sin(t.a[i]) * t.line[i], h = 5;
  for (let i = 0; i < t.N; i++) {
    const a = wrap(i - h, t.N), b = (i + h) % t.N, ax = X(i) - X(a), az = Z(i) - Z(a), bx = X(b) - X(i), bz = Z(b) - Z(i), la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    t.bend[i] = Math.asin(clamp((bx * az - bz * ax) / (la * lb), -1, 1)) * 2 / (la + lb);
  }
}
