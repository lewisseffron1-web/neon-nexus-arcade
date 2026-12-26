// Bot mates. They see what anybody on the train could see and use the same controls as people.
import { STATIONS, ROOF, FRONT, PITCH, ladder, place, offer, rear, lit, beam, bossParts, most, SIZE } from './sim.js';
const GUNS = ['tail', 'mid', 'nose'], STILL = { x: 0, y: 0, act: false, leave: false, aim: null };
const level = c => c.y > ROOF / 2 ? 1 : 0, far = (c, x, l) => Math.abs(c.x - x) + (level(c) === l ? 0 : 110);

// everything worth doing now: { k, x, l, score, id }. Each job is for one person, so what others are at counts less.
function jobs(W, c) {
  const all = [], others = W.crew.filter(o => o !== c && !o.down), add = (k, x, l, score, id = 0, item) => {
    if (x === null) return; const taken = others.some(o => o.job ? o.job.k === k && o.job.id === id : item ? o.carry === item && !o.man : Math.abs(o.x - x) < 40 && level(o) === l);
    all.push({ k, x, l, id, item, score: score * (taken ? .25 : 1) - far(c, x, l) / 16 + (c.job && c.job.k === k && c.job.id === id ? 14 : 0) + (item && c.carry === item ? 12 : 0) });
  };
  const dark = 100 - W.gap; add('stoke', STATIONS.boiler.x, 0, W.press > 82 ? 0 : (82 - W.press) * 1.7 + dark * .3 + 10, 0, 'coal');
  for (const o of W.crew) if (o !== c && o.down) add('help', o.x, level(o), 52, o.seat);
  for (const f of W.fires) add('pour', f.x, f.l, 46 + f.s * 26, f.id, 'water'); for (const h of W.holes) add('mend', h.x, h.l, 32 + W.holes.length * 5 + dark * .3, h.id, 'plank');
  for (const f of W.foes) { if (f.aboard) add('hit', f.x, 0, 74, f.id); if (f.k === 'moth' && f.st === 1) add('hit', f.x, 1, 40, f.id); if (f.on) add('hit', rear(W) + 12, 0, 92, f.id); }
  if (c.hp < most(W) * .4 && place(W, 'tea') && !W.foes.some(f => f.aboard && Math.abs(f.x - STATIONS.tea.x) < 90)) add('tea', STATIONS.tea.x, 0, 66 - c.hp * .5);
  for (const n of GUNS) { const x = place(W, n); if (x === null) continue; const t = target(W, n); add('gun', x, 1, t ? 38 + Math.min(24, 7 * W.foes.filter(f => !f.aboard).length) + (t.k === 'rock' ? 45 : 0) + (t.k === 'hand' ? 20 : 0) + (W.boss ? 12 : 0) : 6, n); }
  if (place(W, 'lamp') !== null && W.crew.length > 2) add('lamp', place(W, 'lamp'), 1, W.foes.some(f => !lit(W, f) || f.k === 'jelly') && others.some(o => o.job && o.job.k === 'gun') ? 44 : 4, 'lamp');
  return all.sort((a, b) => b.score - a.score)[0];
}
const turnOk = (s, a) => a >= s.lo - .05 && a <= s.hi + .05, angle = (s, f) => { let a = Math.atan2(f.y - s.gy, f.x - s.gx); if (a < -Math.PI / 2) a += 2 * Math.PI; return a; };
function target(W, n) {
  const s = STATIONS[n]; let best = null, top = 1e9;
  for (const f of [...W.foes.filter(f => !f.aboard && f.st !== 9), ...bossParts(W).filter(p => p.open)]) { const d = Math.hypot(f.x - s.gx, f.y - s.gy); if (d > 470 || !turnOk(s, angle(s, f))) continue; const v = d * (f.k && !lit(W, f) ? 1.8 : 1) - (f.k === 'rock' || f.k === 'hand' ? 300 : 0) + (f.k ? 0 : 160); if (v < top) { top = v; best = f; } }
  return best;
}
export function think(W, c, dt) {
  if (c.down || W.phase !== 'run') { c.job = null; return STILL; }
  c.wait = (c.wait || 0) - dt; if (!c.job || c.wait <= 0 || c.job.k === 'pour' && !W.fires.some(f => f.id === c.job.id) || c.job.k === 'mend' && !W.holes.some(h => h.id === c.job.id)) { c.job = jobs(W, c); c.wait = .45 + c.seat * .07; }
  const j = c.job, out = { ...STILL }; if (!j) return out;
  if (c.man) {
    if (j.k !== (c.man === 'lamp' ? 'lamp' : 'gun') || j.id !== c.man) { out.leave = true; return out; } const s = STATIONS[c.man]; // aim a little ahead, and not too well: people should be the better shots
    if (c.man === 'lamp') { const f = W.foes.filter(f => !f.aboard && Math.hypot(f.x - s.gx, f.y - s.gy) < beam(W).range).sort((a, b) => (b.k === 'jelly') - (a.k === 'jelly') || Math.hypot(a.x - s.gx, a.y - s.gy) - Math.hypot(b.x - s.gx, b.y - s.gy))[0]; if (f) out.aim = angle(s, f); return out; }
    const f = target(W, c.man); if (!f) return out; const old = c.saw && c.saw.id === f.id ? c.saw : null, T = Math.hypot(f.x - s.gx, f.y - s.gy) / 460; c.saw = { id: f.id, x: f.x, y: f.y };
    const p = old && dt ? { x: f.x + (f.x - old.x) / dt * T * .8, y: f.y + (f.y - old.y) / dt * T * .8 } : f; out.aim = angle(s, p) + Math.sin(W.t * 2.3 + c.seat * 2) * .1; const off = Math.abs(out.aim - c.aim); out.act = off < .06 + (SIZE[f.k] || 18) / (T * 460) && W.guns[c.man].heat < .93; return out;
  }
  // something in the way? Hit it first.
  const o = offer(W, c); if (o && o.k === 'swing' && o.text === 'Hit it') { out.act = true; return out; }
  let x = j.x, l = j.l; if (j.item && c.carry !== j.item) { x = place(W, j.item === 'plank' ? 'planks' : j.item); l = 0; if (x === null) return out; }
  if (j.k === 'hit') { const f = W.foes.find(f => f.id === j.id); if (!f) { c.job = null; return out; } if (!f.on) x = f.x; }
  if (level(c) !== l || c.y > 0 && c.y < ROOF) { const cars = W.cars.map(ladder), to = c.y > 0 && c.y < ROOF ? c.x : cars.sort((a, b) => Math.abs(a - c.x) + Math.abs(a - x) - Math.abs(b - c.x) - Math.abs(b - x))[0]; if (Math.abs(to - c.x) < 14) out.y = l ? 1 : -1; else out.x = Math.sign(to - c.x); return out; }
  const d = x - c.x; if (Math.abs(d) > 9) out.x = Math.sign(d) * Math.min(1, Math.abs(d) / 12);
  if (o && (o.hold ? Math.abs(d) < 24 : Math.abs(d) < 16)) { const fits = { stoke: ['stoke'], pour: ['pour'], mend: ['mend'], help: ['help'], gun: ['man'], lamp: ['man'] }[j.k] || []; if (o.hold ? o.k === j.k : fits.includes(o.k) && (o.k !== 'man' || o.n === j.id) || o.k === 'take' && o.n === j.item) { if (o.hold) { out.x = 0; out.act = true; } else out.act = !c.was; } }
  if (j.k === 'pour' && c.carry !== 'water' && place(W, 'water') === null) out.act = true;
  return out;
}
