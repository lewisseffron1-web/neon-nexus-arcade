// Racing with friends: the lobby. Peers, in /peer.js, connects the browsers.
/* global Peers */
import { RULES, goodRules, goodGrid } from './race.js';
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

export class Net extends Peers {
  // on: { draw(back to the lobby), go(rules, seed, grid, late), state(from, data), end(order), say(text), out }
  constructor(on) { super('undercut', on, 32); }
  reset() { this.rules = { ...RULES }; this.mine = {}; this.live = false; this.done = false; this.last = null; } // last: the latest race here, { r: rules, g: grid, o: result }, so a new host can carry on a championship
  async enter(path, name, code, rules, me) { this.me = me; if (await super.enter(path, name, code) && path === 'create') { this.rules = { ...rules }; this.send({ t: 'rules', r: rules }); } }
  heard(from, d) { this.on.state(from, d); }
  replay(history) {
    const was = this.live && this.seed; this.live = this.done = false; let last = null; for (const m of history) if (this.take(m.from, m.data, true)) last = m.data; // the last start or finish
    if (last && last.t === 'go' && was !== last.s) this.on.go(last.r, last.s, last.g, true); else if (last && last.t === 'end' && was) this.on.end(last.o); this.tell(this.me); this.on.draw();
  }
  choose(me) { this.me = { t: 'me', ...me }; if (!this.seat) return; this.take(this.seat.seat, this.me); clearTimeout(this.later); this.later = setTimeout(() => this.send(this.me), 300); }
  setRules(r) { if (this.isHost() && !this.live) this.tell({ t: 'rules', r }); }
  // a reset clears the room's memory, so everyone says their choices again
  async start(seed, grid, r = this.rules) { if (await this.send({ t: 'reset' })) { await this.send({ t: 'rules', r }); await this.tell({ t: 'go', r, s: seed, g: grid }); } }
  async lobby() { const r = { ...this.rules, round: 0, quali: 0 }; await this.tell({ t: 'reset' }); await this.send({ t: 'rules', r }); }
  // messages come from other people's browsers, so check every field
  take(from, d, old) {
    if (!d || typeof d !== 'object') return; const boss = old || from === this.host();
    if (d.t === 'reset' && boss) { this.live = this.done = false; this.last = null; if (!old) { this.on.draw(true); this.send(this.me); } return; }
    else if (d.t === 'rules' && boss && goodRules(d.r)) this.rules = d.r;
    else if (d.t === 'me' && int(d.team, 0, 1) && int(d.paint, 0, 11) && int(d.tyre, -1, 4)) this.mine[from] = d;
    else if (d.t === 'go' && boss && goodRules(d.r) && goodGrid(d.g) && Number.isInteger(d.s)) { this.live = true; this.done = false; this.rules = d.r; this.seed = d.s; this.last = { r: d.r, g: d.g, o: null }; if (old) return true; this.on.go(d.r, d.s, d.g, false); }
    else if (d.t === 'end' && boss && Array.isArray(d.o) && d.o.length <= 12 && d.o.every(v => Array.isArray(v) && v.length === 4 && int(v[0], 0, 11) && v.every(n => Number.isFinite(n) && n >= 0))) { this.live = false; this.done = true; if (this.last) this.last.o = d.o; if (old) return true; this.on.end(d.o); }
    if (!old) this.on.draw();
  }
}
