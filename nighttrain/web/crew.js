// One browser's part in the shared train. One browser is the boss: it runs the world and tells the others.
// Everyone runs their own person. What they do is numbered and said again until the boss has counted it.
import { newWorld, join, step, control, doEvent, pack, unpack, say, hear } from './sim.js';
import { think } from './bots.js';
const NAMES = ['Bolt', 'Rivet', 'Copper', 'Piston'], whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export class Crew {
  constructor(seat) { this.seat = seat; this.W = null; this.boss = false; this.id = Math.random() * 1e9 | 0; this.n = 0; this.todo = []; this.got = {}; this.q = 0; this.last = { from: -1, at: -1e9, q: 0 }; }
  get me() { return this.W && this.W.crew.find(c => c.seat === this.seat); }
  // mates: how many bots come along, as far as there is room
  begin({ hard, seed, mates }, people) {
    const crew = people.map(p => ({ seat: p.seat, name: p.name })); for (let s = 3; s >= 0 && mates > 0; s--) if (!crew.some(c => c.seat === s)) { crew.push({ seat: s, name: NAMES[s], bot: true }); mates--; }
    this.W = newWorld({ hard, seed, crew }); this.boss = true; this.got = {}; this.todo = [];
  }
  // people: who is connected, as { seat, name }
  frame(dt, input, people, now) {
    const W = this.W; if (!W) return; const heard = people.some(p => p.seat === this.last.from) && now - this.last.at < 2500;
    if (!this.boss && !heard) { this.quiet = this.quiet || now; if (now - this.quiet > 300 + 500 * people.filter(p => p.seat < this.seat).length) this.boss = true; } else this.quiet = 0;
    if (this.boss) { for (const p of people) join(W, p); for (const c of W.crew) if (!c.bot && !people.some(p => p.seat === c.seat)) c.bot = true; }
    for (const c of W.crew) c.mine = c.seat === this.seat || this.boss && c.bot;
    for (let left = Math.min(dt, .5); left > 1e-6;) {
      const d = Math.min(left, 1 / 30), me = this.me; left -= d; if (me) for (const e of control(W, me, input, d)) this.does(e);
      if (this.boss) for (const c of W.crew) if (c.bot) for (const e of control(W, c, think(W, c, d), d)) doEvent(W, c.seat, e); step(W, d, this.boss);
    }
  }
  does(e) {
    if (this.boss) return doEvent(this.W, this.seat, e); const last = this.todo.at(-1);
    if (e[0] === 'h' && last && last[1] === 'h' && last[2] === e[1] && last[3] + e[2] <= 60 && last[0] > (this.told || 0)) last[3] += e[2]; else if (this.todo.length < 200) this.todo.push([++this.n, ...e]);
  }
  tell() { const me = this.me, ev = this.todo.slice(0, 30); if (ev.length) this.told = ev.at(-1)[0]; return { t: 's', i: this.id, me: me ? say(me) : null, ...(ev.length ? { ev } : {}), ...(this.boss ? { q: ++this.q, k: this.got, w: pack(this.W) } : {}) }; }
  // Two browsers can each think they run the world for a moment, say when a phone wakes up. The train that got further is the real one; level, the lower seat's.
  better(from, a, now) {
    if (!this.W || !this.boss && (from === this.last.from || now - this.last.at >= 2500)) return true; const W = this.W, d = Array.isArray(a) ? (a[3] - W.leg) * 1e6 + a[4] - W.dist : NaN;
    return d > 20 || d >= -20 && from < (this.boss ? this.seat : this.last.from);
  }
  hear(from, d, now) {
    if (!whole(from, 0, 3) || from === this.seat || !d || typeof d !== 'object') return;
    if (d.w && this.better(from, d.w.a, now) && !(from === this.last.from && now - this.last.at < 2500 && d.q <= this.last.q)) {
      const W = this.W || newWorld({ seed: Math.random() * 1e9 | 0 }); if (!unpack(W, d.w, this.seat)) return; this.W = W; if (this.boss) { this.boss = false; this.todo = []; } this.last = { from, at: now, q: +d.q || 0 };
      this.got = {}; for (const s in d.k || {}) if (Array.isArray(d.k[s]) && d.k[s].every(Number.isFinite)) this.got[s] = d.k[s]; const mine = this.got[this.seat]; if (mine && mine[0] === this.id) this.todo = this.todo.filter(e => e[0] > mine[1]);
    }
    if (!this.W) return; if (d.me) hear(this.W, from, d.me);
    if (this.boss && Array.isArray(d.ev) && Number.isFinite(d.i)) { const g = this.got[from], seen = g && g[0] === d.i ? g : this.got[from] = [d.i, 0]; for (const e of d.ev) if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] > seen[1]) { seen[1] = e[0]; doEvent(this.W, from, e.slice(1)); } }
  }
}
