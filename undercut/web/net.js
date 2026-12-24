// Racing with friends. The lobby goes through the website; car positions go straight from browser to browser when they can.
import { RULES, goodRules, goodGrid } from './race.js';
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

export class Net {
  // on: { draw(back to the lobby), go(rules, seed, grid, late), state(from, data), end(order), say(text), out }
  constructor(on) { this.on = on; this.seat = null; this.players = []; this.links = {}; this.reset(); }
  reset() { this.rules = { ...RULES }; this.mine = {}; this.live = false; this.done = false; this.last = null; } // last: the latest race here, { r: rules, g: grid, o: result }, so a new host can carry on a championship
  async post(path, body) { try { const r = await fetch('/api/play/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false, error: 'Can’t reach the server. Check your connection and try again.' }; } }
  async near() { try { const r = await (await fetch('/api/play/near?game=undercut')).json(); return Array.isArray(r.rooms) ? r.rooms : []; } catch (e) { return []; } }
  async enter(path, name, code, rules, me) {
    if (this.wait) return; this.wait = true; this.on.say(''); const r = await this.post(path, { game: 'undercut', name, code }); this.wait = false; if (!r.ok) return this.on.say(r.error || 'That didn’t work. Try again.');
    this.attach({ code: r.code, token: r.token, seat: r.seat }, me); if (path === 'create') { this.rules = { ...rules }; this.send({ t: 'rules', r: rules }); }
  }
  attach(seat, me) {
    this.reset(); this.seat = seat; this.me = me; try { sessionStorage.setItem('undercut_seat', JSON.stringify(seat)); } catch (e) {} history.replaceState(null, '', '#' + seat.code);
    const es = this.es = new EventSource(`/api/play/events?code=${seat.code}&token=${seat.token}`), on = (n, f) => es.addEventListener(n, e => { if (this.es === es) f(JSON.parse(e.data)); });
    on('room', r => { this.players = r.players; this.meet(); this.on.draw(); });
    on('init', d => { const was = this.live && this.seed; this.live = this.done = false; let last = null; for (const m of d.history) if (this.take(m.from, m.data, true)) last = m.data; // the last start or finish
      if (last && last.t === 'go' && was !== last.s) this.on.go(last.r, last.s, last.g, true); else if (last && last.t === 'end' && was) this.on.end(last.o); this.tell(this.me); this.on.draw(); });
    on('msg', m => this.take(m.from, m.data)); on('out', () => this.end('You opened this race somewhere else.'));
    // a refresh also cuts the connection: wait, so leaving the page doesn't look like the race closing
    es.onerror = () => setTimeout(() => { if (this.es === es && es.readyState === 2) this.end('That race has closed.'); }, 500);
  }
  end(why = '') { if (this.es) this.es.close(); this.es = null; for (const s in this.links) this.drop(s); this.seat = null; this.players = []; this.reset(); try { sessionStorage.removeItem('undercut_seat'); } catch (e) {} history.replaceState(null, '', location.pathname); this.on.out(why); }
  leave() { const s = this.seat; if (s) this.post('leave', s); this.end(); }
  here() { return this.players.filter(p => p.connected).map(p => p.seat); }
  host() { return Math.min(...this.here(), 8); }
  isHost() { return !!this.seat && this.host() === this.seat.seat; }
  async send(data) { const s = this.seat; return !!s && (await this.post('send', { code: s.code, token: s.token, data })).ok; }
  tell(data) { if (!this.seat) return; this.take(this.seat.seat, data); return this.send(data); }
  choose(me) { this.me = { t: 'me', ...me }; if (!this.seat) return; this.take(this.seat.seat, this.me); clearTimeout(this.later); this.later = setTimeout(() => this.send(this.me), 300); }
  setRules(r) { if (this.isHost() && !this.live) this.tell({ t: 'rules', r }); }
  // a reset clears the room's memory, so everyone says their choices again
  async start(seed, grid, r = this.rules) { if (await this.send({ t: 'reset' })) { await this.send({ t: 'rules', r }); await this.tell({ t: 'go', r, s: seed, g: grid }); } }
  async lobby() { const r = { ...this.rules, round: 0, quali: 0 }; await this.tell({ t: 'reset' }); await this.send({ t: 'rules', r }); }
  // messages come from other people's browsers, so check every field
  take(from, d, old) {
    if (!d || typeof d !== 'object') return; const boss = old || from === this.host();
    if (d.t === 'rtc') return void this.signal(from, d); if (d.t === 's') return void (old || this.on.state(from, d));
    if (d.t === 'reset' && boss) { this.live = this.done = false; this.last = null; if (!old) { this.on.draw(true); this.send(this.me); } return; }
    else if (d.t === 'rules' && boss && goodRules(d.r)) this.rules = d.r;
    else if (d.t === 'me' && int(d.team, 0, 1) && int(d.paint, 0, 11) && int(d.tyre, -1, 4)) this.mine[from] = d;
    else if (d.t === 'go' && boss && goodRules(d.r) && goodGrid(d.g) && Number.isInteger(d.s)) { this.live = true; this.done = false; this.rules = d.r; this.seed = d.s; this.last = { r: d.r, g: d.g, o: null }; if (old) return true; this.on.go(d.r, d.s, d.g, false); }
    else if (d.t === 'end' && boss && Array.isArray(d.o) && d.o.length <= 12 && d.o.every(v => Array.isArray(v) && v.length === 4 && int(v[0], 0, 11) && v.every(n => Number.isFinite(n) && n >= 0))) { this.live = false; this.done = true; if (this.last) this.last.o = d.o; if (old) return true; this.on.end(d.o); }
    if (!old) this.on.draw();
  }

  // ---- straight from browser to browser. No outside servers, so this works when both are on the same network.
  meet() {
    if (!this.seat || !window.RTCPeerConnection) return; const here = this.here(); for (const s in this.links) if (!here.includes(+s)) this.drop(s);
    for (const s of here) if (s > this.seat.seat && !this.links[s]) this.link(s, Math.random() * 1e9 | 0, true);
  }
  drop(s) { const l = this.links[s]; delete this.links[s]; if (l) { clearTimeout(l.timer); l.pc.close(); } }
  link(s, id, first) {
    this.drop(s); const pc = new RTCPeerConnection({ iceServers: [] }), l = this.links[s] = { pc, id, ice: [], ch: pc.createDataChannel('cars', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }) }, say = d => this.links[s] === l && this.send({ t: 'rtc', to: +s, k: id, ...d });
    l.ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 9000) return; let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d && d.t === 's') this.on.state(+s, d); };
    pc.onicecandidate = e => { if (e.candidate) say({ ice: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.links[s] === l && first) l.timer = setTimeout(() => { if (this.links[s] === l) { this.drop(s); this.meet(); } }, 15000); };
    if (first) pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => say({ sdp: pc.localDescription.sdp, k2: 'offer' })).catch(() => {}); return l;
  }
  async signal(from, d) {
    if (!int(d.k, 0, 1e9) || !window.RTCPeerConnection) return; let l = this.links[from];
    try {
      if (typeof d.sdp === 'string' && d.k2 === 'offer' && from < this.seat.seat) { l = this.link(from, d.k, false); await l.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await l.pc.setLocalDescription(await l.pc.createAnswer()); this.send({ t: 'rtc', to: from, k: d.k, sdp: l.pc.localDescription.sdp, k2: 'answer' }); }
      else if (l && l.id === d.k && typeof d.sdp === 'string' && d.k2 === 'answer') await l.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
      else if (l && l.id === d.k && d.ice) { if (l.pc.remoteDescription) await l.pc.addIceCandidate(d.ice); else l.ice.push(d.ice); return; } else if (!l && d.ice) return;
      if (l && l.pc.remoteDescription) for (const c of l.ice.splice(0)) await l.pc.addIceCandidate(c);
    } catch (e) { /* the slower route through the website still works */ }
  }
  direct() { return this.here().filter(s => s !== this.seat.seat).every(s => this.links[s] && this.links[s].ch.readyState === 'open'); }
  // my cars, to everyone. Through the website only for people who can't be reached directly, and only 4 times a second.
  cast(make, now) {
    const others = this.here().filter(s => s !== this.seat.seat); if (!others.length || now - (this.sent || 0) < 32) return; this.sent = now; let slow = false, msg = null, text;
    for (const s of others) { const l = this.links[s]; if (l && l.ch.readyState === 'open') { if (l.ch.bufferedAmount < 60000) l.ch.send(text = text || JSON.stringify(msg = msg || make())); } else slow = true; }
    if (slow && !this.busy && now - (this.sentSlow || 0) > 250) { this.sentSlow = now; this.busy = true; this.send(msg || make()).finally(() => { this.busy = false; }); }
  }
}
