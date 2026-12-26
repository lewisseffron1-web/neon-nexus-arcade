    /* =========================================================
       PLAYING WITH FRIENDS in Undercut and Night Train, served as /peer.js (it needs /room.js).
       The lobby goes through the website. Where everything is right now goes straight from browser to browser
       when they can reach each other, and through the site when they can't.
    ========================================================= */
    const seatNumber = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    class Peers {
      // A game adds: reset(), replay(history), take(from, data) for lobby messages, and heard(from, data) for where things are.
      // on: { draw(), say(text), out(why) }. every: ms between messages straight to a friend.
      constructor(game, on, every) { this.game = game; this.on = on; this.every = every; this.seat = null; this.players = []; this.links = {}; this.reset(); }
      async post(path, body) { try { const r = await fetch('/api/play/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false, error: 'Can’t reach the server. Check your connection and try again.' }; } }
      async near() { try { const r = await (await fetch('/api/play/near?game=' + this.game)).json(); return Array.isArray(r.rooms) ? r.rooms : []; } catch (e) { return []; } }
      async enter(path, name, code) {
        if (this.wait) return false; this.wait = true; this.on.say(''); const r = await this.post(path, { game: this.game, name, code }); this.wait = false; if (!r.ok) { this.on.say(r.error || 'That didn’t work. Try again.'); return false; }
        this.attach({ code: r.code, token: r.token, seat: r.seat }); return true;
      }
      attach(seat) {
        this.reset(); this.seat = seat; try { sessionStorage.setItem(this.game + '_seat', JSON.stringify(seat)); } catch (e) {} history.replaceState(null, '', '#' + seat.code);
        this.line = new RoomLine(seat, {
          room: r => { this.players = r.players; this.meet(); this.on.draw(); }, init: d => this.replay(d.history),
          msg: m => { if (!m.data || typeof m.data !== 'object') return; if (m.data.t === 'rtc') this.signal(m.from, m.data); else if (m.data.t === 's') this.heard(m.from, m.data); else this.take(m.from, m.data); },
          out: () => this.end('You opened this game somewhere else.'), closed: () => this.end('An admin closed this game.'), gone: () => this.end('That game has closed.')
        }, true);
        this.quick();
      }
      end(why = '') { if (this.line) this.line.close(); this.line = null; const w = this.ws; this.ws = null; if (w) w.close(); for (const s in this.links) this.drop(s); this.seat = null; this.players = []; this.reset(); try { sessionStorage.removeItem(this.game + '_seat'); } catch (e) {} history.replaceState(null, '', location.pathname); this.on.out(why); }
      leave() { const s = this.seat; if (s) this.post('leave', s); this.end(); }
      here() { return this.players.filter(p => p.connected).map(p => p.seat); }
      host() { return Math.min(...this.here(), 8); }
      isHost() { return !!this.seat && this.host() === this.seat.seat; }
      async send(data) { return !!this.line && this.line.send(data); }
      tell(data) { if (!this.seat) return; this.take(this.seat.seat, data); return this.send(data); }

      // ---- straight from browser to browser. No outside servers, so this works when both are on the same network.
      meet() {
        if (!this.seat || !window.RTCPeerConnection) return; const here = this.here(); for (const s in this.links) if (!here.includes(+s)) this.drop(s);
        for (const s of here) if (s > this.seat.seat && !this.links[s]) this.link(s, Math.random() * 1e9 | 0, true);
      }
      drop(s) { const l = this.links[s]; delete this.links[s]; if (l) { clearTimeout(l.timer); l.pc.close(); } }
      link(s, id, first) {
        this.drop(s); const pc = new RTCPeerConnection({ iceServers: [] }), l = this.links[s] = { pc, id, ice: [], ch: pc.createDataChannel('now', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }) }, say = d => this.links[s] === l && this.send({ t: 'rtc', to: +s, k: id, ...d });
        l.ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 9000) return; let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d && d.t === 's') this.heard(+s, d); };
        pc.onicecandidate = e => { if (e.candidate) say({ ice: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } }); };
        pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.links[s] === l && first) l.timer = setTimeout(() => { if (this.links[s] === l) { this.drop(s); this.meet(); } }, 15000); };
        if (first) pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => say({ sdp: pc.localDescription.sdp, k2: 'offer' })).catch(() => {}); return l;
      }
      async signal(from, d) {
        if (!seatNumber(d.k, 0, 1e9) || !window.RTCPeerConnection) return; let l = this.links[from];
        try {
          if (typeof d.sdp === 'string' && d.k2 === 'offer' && from < this.seat.seat) { l = this.link(from, d.k, false); await l.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await l.pc.setLocalDescription(await l.pc.createAnswer()); this.send({ t: 'rtc', to: from, k: d.k, sdp: l.pc.localDescription.sdp, k2: 'answer' }); }
          else if (l && l.id === d.k && typeof d.sdp === 'string' && d.k2 === 'answer') await l.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
          else if (l && l.id === d.k && d.ice) { if (l.pc.remoteDescription) await l.pc.addIceCandidate(d.ice); else l.ice.push(d.ice); return; } else if (!l && d.ice) return;
          if (l && l.pc.remoteDescription) for (const c of l.ice.splice(0)) await l.pc.addIceCandidate(c);
        } catch (e) { /* the way through the website still works */ }
      }
      direct() { return this.here().filter(s => s !== this.seat.seat).every(s => this.links[s] && this.links[s].ch.readyState === 'open'); }
      // The site's quick lane: one WebSocket. A server without one (plain node server.js) refuses it, and then it stays with posts.
      quick(wait = 1000) {
        if (!this.seat) return; const s = this.seat, w = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/play/ws?code=${s.code}&token=${s.token}`); let opened = false;
        w.onopen = () => { opened = true; }; w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (this.ws === w && m && m.data) this.heard(m.from, m.data); };
        w.onclose = () => { if (this.ws === w && opened) setTimeout(() => { if (this.ws === w) this.quick(Math.min(15000, wait * 1.6)); }, wait); };
      }
      // Where my things are, to everyone. Through the website only to people who can't be reached directly: 10 times a second on the quick lane, else 4.
      cast(make, now) {
        const others = this.here().filter(s => s !== this.seat.seat); if (!others.length || now - (this.sent || 0) < this.every) return; this.sent = now; const slow = []; let msg = null, text;
        for (const s of others) { const l = this.links[s]; if (l && l.ch.readyState === 'open') { if (l.ch.bufferedAmount < 60000) l.ch.send(text = text || JSON.stringify(msg = msg || make())); } else slow.push(s); }
        if (!slow.length) return; const ws = this.ws && this.ws.readyState === 1;
        if (ws && now - (this.sentSlow || 0) > 95 && this.ws.bufferedAmount < 30000) { this.sentSlow = now; this.ws.send(JSON.stringify({ to: slow, d: msg || make() })); }
        else if (!ws && !this.busy && now - (this.sentSlow || 0) > 250) { this.sentSlow = now; this.busy = true; this.send(msg || make()).finally(() => { this.busy = false; }); }
      }
    }
