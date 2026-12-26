// The lobby. Peers, in /peer.js, connects the browsers; crew.js keeps everyone on the same train.
/* global Peers */
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export class Net extends Peers {
  // on: { draw(back to the lobby), go(seed, late), end(), state(from, data), say(text), out(why) }
  constructor(on) { super('nighttrain', on, 50); }
  reset() { this.set = { hard: 1, mates: 1 }; this.live = false; this.seed = 0; }
  async enter(path, name, code, set) { if (await super.enter(path, name, code) && path === 'create') this.choose(set); }
  heard(from, d) { this.on.state(from, d); }
  replay(history) { const was = this.live && this.seed; this.live = false; for (const m of history) this.take(m.from, m.data, true); if (this.live && was !== this.seed) this.on.go(this.seed, true); else if (was && !this.live) this.on.end(); this.on.draw(); }
  choose(set) { this.tell({ t: 'set', hard: set.hard, mates: set.mates }); }
  // a reset clears the room's memory, so what was chosen is said again
  async start(seed) { const s = this.set; if (await this.send({ t: 'reset' })) { this.send({ t: 'set', ...s }); await this.tell({ t: 'go', s: seed }); } }
  async lobby() { const s = this.set; await this.tell({ t: 'reset' }); this.choose(s); }
  // messages come from other people's browsers, so check every field
  take(from, d, old) {
    if (!d || typeof d !== 'object' || !old && from !== this.host()) return;
    if (d.t === 'reset') { this.live = false; if (!old) return this.on.draw(true); } else if (d.t === 'set' && whole(d.hard, 0, 2) && whole(d.mates, 0, 3)) this.set = { hard: d.hard, mates: d.mates };
    else if (d.t === 'go' && whole(d.s, 1, 1e9)) { this.live = true; this.seed = d.s; if (!old) this.on.go(d.s, false); } else if (d.t === 'end') { this.live = false; if (!old) this.on.end(); }
    if (!old) this.on.draw();
  }
}
