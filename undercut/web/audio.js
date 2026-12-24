// Every sound is made here, live: engines, tyres, rain, wind, crashes and the start beeps.
import { CARS } from './sim.js';
import { clamp, lerp } from './track.js';
let ctx, out, noiseBuf, mine, rain, wind, skid, squeal, rumble; const others = [];
const osc = (type, to) => { const o = ctx.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.connect(to); o.start(); return o; };
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
const noise = to => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.connect(to); n.start(0, Math.random()); return n; };
const set = (p, v, t = .04) => p.setTargetAtTime(v, ctx.currentTime, t);
// the harmonics of an engine note: a V6 screams, a V8 has a low uneven burble
const wave = kind => { const n = 24, r = new Float32Array(n), i = new Float32Array(n), v8 = [0, .5, .35, .8, 1, .5, .55, .35, .6, .3, .25, .2, .3, .15, .12, .1, .16], v6 = [0, .12, .3, 1, .2, .25, .75, .15, .2, .5, .1, .12, .32, .08, .1, .2]; for (let k = 1; k < n; k++) { const a = ((kind === 'gt' ? v8 : v6)[k] || .08) * (.8 + .2 * Math.sin(k * 7)); r[k] = a * Math.cos(k * k); i[k] = a * Math.sin(k * k); } return ctx.createPeriodicWave(r, i); };
function engine(full) {
  const g = gain(0, out), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1, g); if (ctx.createStereoPanner) pan.connect(g); const lp = filter('lowpass', 900, .7, pan), sh = ctx.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 2.4); sh.curve = c; sh.connect(lp); const pre = gain(.5, sh), a = osc('sawtooth', pre), b = full ? osc('sawtooth', gain(.35, sh)) : null, breath = full ? gain(0, lp) : null; if (breath) noise(filter('bandpass', 1400, .6, breath)); return { g, pan, lp, a, b, breath, kind: '' };
}
export function start() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ctx.destination); out = gain(vol, comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  mine = engine(true); for (let i = 0; i < 3; i++) others.push(engine(false)); rain = gain(0, out); noise(filter('highpass', 1800, .3, rain)); wind = gain(0, out); noise(filter('bandpass', 420, .4, wind)); skid = gain(0, out); noise(filter('bandpass', 1150, 3.5, skid)); squeal = gain(0, out); squeal.o = osc('triangle', filter('bandpass', 1000, 1.5, squeal)); rumble = gain(0, out); noise(filter('lowpass', 130, 1, rumble));
}
let vol = .6; export function volume(v) { vol = v; if (ctx) set(out.gain, v); }
export function quiet() { if (!ctx) return; for (const g of [mine, ...others].map(e => e.g).concat(rain, wind, skid, squeal, rumble)) set(g.gain, 0, .12); }
function run(e, c, loud, pitch, bright) { if (e.kind !== c.kind) { const w = wave(c.kind); e.a.setPeriodicWave(w); if (e.b) e.b.setPeriodicWave(w); e.kind = c.kind; } const S = CARS[c.kind], q = c.rpm / S.rpm, f = c.rpm / 120 * pitch, rough = c.hurt.engine > .3 ? 1 - .25 * c.hurt.engine * Math.random() : 1; set(e.a.frequency, f * rough, .02); if (e.b) set(e.b.frequency, f * 1.006 * rough, .02); set(e.lp.frequency, (500 + (c.kind === 'gt' ? 2600 : 5200) * q * (.35 + .65 * c.thr)) * bright, .05); set(e.g.gain, loud * (.35 + .65 * c.thr) * (.5 + .5 * q) * (c.cut > 0 ? .5 : 1) * rough, .03); if (e.breath) set(e.breath.gain, .10 * q * c.thr); }
// me: the car we're riding with. ear: { x, z, vx, vz, right: [x, z] }
export function update(me, cars, ear, wet, rainNow, inside) {
  if (!ctx) return; if (ctx.state === 'suspended') ctx.resume();
  const near = cars.filter(c => c !== me && c.out < 1).map(c => [Math.hypot(c.x - ear.x, c.z - ear.z), c]).sort((a, b) => a[0] - b[0]).slice(0, 3);
  if (me && !me.out) run(mine, me, inside ? .23 : .19, 1, inside ? .8 : 1); else set(mine.g.gain, 0, .2);
  others.forEach((e, i) => { const n = near[i]; if (!n || n[0] > 260) return set(e.g.gain, 0, .1); const [d, c] = n, dx = (c.x - ear.x) / (d || 1), dz = (c.z - ear.z) / (d || 1), vx = Math.sin(c.a) * c.vx - ear.vx, vz = Math.cos(c.a) * c.vx - ear.vz, away = vx * dx + vz * dz; run(e, c, .20 / (1 + d * d / 240), clamp(330 / (330 + away), .7, 1.4), clamp(40 / (d + 15), .25, 1.2)); if (e.pan.pan) set(e.pan.pan, clamp((dx * ear.right[0] + dz * ear.right[1]) * .8, -1, 1)); });
  const v = me ? Math.abs(me.vx) : 0, sl = me ? Math.max(...me.slip) * (me.under.some(u => u < 2) ? 1 : .2) : 0, off = me && me.under.some(u => u > 1) ? 1 : me && me.under.some(u => u === 1) ? .8 : 0;
  set(rain.gain, rainNow * .09); set(wind.gain, clamp(v / 90, 0, 1) ** 2 * .16 + wet * clamp(v / 60, 0, 1) * .10); set(skid.gain, sl * .10 * (1 - wet * .5)); set(squeal.gain, sl * .05 * (1 - wet)); set(squeal.o.frequency, 760 + 240 * sl + Math.random() * 60, .05); set(rumble.gain, off * clamp(v / 25, 0, 1) * .55);
}
const env = (g, a, t) => { const n = ctx.currentTime; g.gain.setValueAtTime(a, n); g.gain.exponentialRampToValueAtTime(.0008, n + t); };
export function crash(hard) { if (!ctx) return; const a = clamp(hard / 14, .08, 1), g = gain(0, out), n = noise(filter('lowpass', lerp(900, 3800, a), .5, g)); env(g, .55 * a, .18 + .5 * a); const h = gain(0, out), o = osc('sine', h); o.frequency.setValueAtTime(130, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + .22); env(h, .7 * a, .3); n.stop(ctx.currentTime + 1); o.stop(ctx.currentTime + .4); if (a > .35) for (let i = 0; i < 4; i++) { const m = gain(0, out), p = osc('square', filter('bandpass', 2100 + Math.random() * 2600, 14, m)); p.frequency.value = 300 + Math.random() * 900; env(m, .10 * a, .1 + Math.random() * .4); p.stop(ctx.currentTime + .6); } }
export function beep(f, t = .16, a = .18) { if (!ctx) return; const g = gain(0, out), o = osc('triangle', g); o.frequency.value = f; env(g, a, t); o.stop(ctx.currentTime + t + .05); }
export function gun() { if (!ctx) return; for (let i = 0; i < 4; i++) setTimeout(() => { const g = gain(0, out), o = osc('sawtooth', filter('bandpass', 1800, 2, g)); o.frequency.setValueAtTime(240, ctx.currentTime); o.frequency.linearRampToValueAtTime(420, ctx.currentTime + .3); env(g, .12, .35); o.stop(ctx.currentTime + .4); }, i * 130); } // wheel guns in the pits
