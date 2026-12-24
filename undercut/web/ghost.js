// Time trial: remembers your best lap and plays it back as a ghost. No drawing here, so tests can run it.
const f = (v, k) => Math.round(v * k) / k, MOST = 6000; // rows are 0.1 s apart, so 10 minutes: anything slower isn't a lap worth keeping
export const goodBest = b => !!b && b.t > 0 && Number.isFinite(b.t) && Array.isArray(b.rows) && b.rows.length > 1 && b.rows.length <= MOST + 1 && b.rows.every(r => Array.isArray(r) && r.length === 5 && r.every(Number.isFinite));

export class Ghost {
  constructor(best) { this.best = goodBest(best) ? best : null; this.rows = []; this.lap = 0; this.gain = 0; }
  // call after every step of the race. True when the lap just finished is a new best
  step(W, c) {
    if (!c.laps || c.out) return false; const t = W.time - c.lapAt, len = W.t.len; let beaten = false;
    if (c.laps !== this.lap) { // crossed the line t seconds ago
      const x = f(c.x - Math.sin(c.a) * c.vx * t, 100), z = f(c.z - Math.cos(c.a) * c.vx * t, 100), a = f(c.a, 1e3);
      if (this.lap) { const lap = c.lapTimes.at(-1); this.gain = this.best ? lap - this.best.t : 0; if (this.rows.length < MOST && (!this.best || lap < this.best.t)) { this.best = { t: lap, rows: [...this.rows, [lap, x, z, a, f(len, 10)]] }; beaten = true; } }
      this.lap = c.laps; this.rows = [[0, x, z, a, 0]];
    }
    if (t - this.rows.at(-1)[0] >= .1 && this.rows.length < MOST) this.rows.push([f(t, 1e3), f(c.x, 100), f(c.z, 100), f(c.a, 1e3), f(c.prog - (c.laps - 1) * len, 10)]);
    return beaten;
  }
  // where the ghost is, t seconds into the lap
  at(t) {
    const r = this.best && this.best.rows, i = r ? r.findIndex(q => q[0] > t) : -1; if (i < 1 || t < 0) return null; const p = r[i - 1], q = r[i], d = q[0] - p[0], k = (t - p[0]) / d, da = Math.atan2(Math.sin(q[3] - p[3]), Math.cos(q[3] - p[3]));
    return { x: p[1] + (q[1] - p[1]) * k, z: p[2] + (q[2] - p[2]) * k, a: p[3] + da * k, v: Math.hypot(q[1] - p[1], q[2] - p[2]) / d };
  }
  // seconds behind the ghost (minus: ahead) at this point on the track
  gap(t, dist) { const r = this.best && this.best.rows, i = r ? r.findIndex(q => q[4] > dist) : -1; if (i < 1) return null; const p = r[i - 1], q = r[i]; return t - (p[0] + (q[0] - p[0]) * (dist - p[4]) / (q[4] - p[4])); }
}
