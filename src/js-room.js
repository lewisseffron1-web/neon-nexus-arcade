    /* =========================================================
       ONLINE ROOMS: staying in one while the connection drops or the site is updated.
       Part of every page of the site, and /room.js for Nimbus Nine and Undercut.
    ========================================================= */
    const waitFor = ms => new Promise(r => setTimeout(r, ms));
    // A message that has to arrive: sent again while the server is away, until there is a real answer. still(): is it still wanted?
    async function mustPost(path, body, still) {
      for (let wait = 500; still(); wait = Math.min(8000, wait * 1.6)) {
        try {
          const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(body) });
          if (r.status < 500 && r.status !== 429) return await r.json().catch(() => ({ ok: false }));
        } catch (e) {}
        await waitFor(wait);
      }
      return { ok: false };
    }
    // Does the server still have this seat? true, false, or null while it can't say.
    async function seatThere(url) {
      const c = new AbortController();
      try { const r = await fetch(url + '&check=1', { cache: 'no-store', signal: c.signal }); return r.ok ? true : [401, 403, 404].includes(r.status) ? false : null; }
      catch (e) { return null; } finally { c.abort(); }
    }
    // A stream of events. Short drops retry by themselves. When the browser gives up, the server is asked: only "no such seat" is
    // the end of it. again(es): connect once more. gone(es): the room or the seat is no more.
    // The first wait matters: leaving the page also closes the stream, and that must not throw the seat away.
    function roomStream(url, again, gone) {
      const es = new EventSource(url);
      es.addEventListener('error', async () => {
        if (es.readyState !== 2) return;
        for (let wait = 1000, there = null; there === null; wait = Math.min(10000, wait * 1.4)) {
          await waitFor(wait + Math.random() * 500); there = await seatThere(url);
          if (there !== null) (there ? again : gone)(es);
        }
      });
      return es;
    }
    // One seat in a room of lib/play.js. on: { room, init, msg, out, closed, gone(), lost() }
    class RoomLine {
      // steady: when the server comes back, people who were here count as connected for 8 seconds, so that nobody else becomes the host while they reconnect
      constructor(seat, on, steady) { this.seat = seat; this.on = on; this.steady = steady; this.unsent = []; this.last = Promise.resolve(); this.here = []; this.open(); }
      open() {
        const es = this.es = roomStream(`/api/play/events?code=${this.seat.code}&token=${this.seat.token}`, () => { if (this.es === es) this.open(); }, () => { if (this.es === es) this.on.gone(); });
        const on = (name, fn) => es.addEventListener(name, e => { if (this.es === es) fn(e.data ? JSON.parse(e.data) : null); });
        const show = d => {
          this.room = d; const r = this.settling ? { ...d, players: d.players.map(p => ({ ...p, connected: p.connected || this.here.includes(p.seat) })) } : d;
          this.here = r.players.filter(p => p.connected).map(p => p.seat); this.on.room(r);
        };
        on('error', () => { if (this.on.lost) this.on.lost(); });
        on('open', () => { this.settling = !!this.steady && this.here.length > 0; if (this.settling) setTimeout(() => { if (this.es === es) { this.settling = false; if (this.room) show(this.room); } }, 8000); });
        on('room', show);
        // what I said that the server hasn't got yet is part of the story too
        on('init', d => { const got = new Set(d.history.map(m => m.id)); for (const m of this.unsent) if (!got.has(m.id)) d.history.push({ from: this.seat.seat, data: m.data }); if (this.on.init) this.on.init(d); });
        for (const name of ['msg', 'out', 'closed']) on(name, d => { if (this.on[name]) this.on[name](d); });
      }
      close() { if (this.es) this.es.close(); this.es = null; }
      // true once the server has it. Where something is right now can get lost, the rest arrives, once and in order.
      async send(data) {
        const { code, token } = this.seat, path = '/api/play/send';
        if (['s', 'p', 'rtc'].includes(data.t)) { let tries = 1; return (await mustPost(path, { code, token, data }, () => tries-- > 0)).ok; }
        const m = { id: Math.random().toString(36).slice(2, 12), data }; this.unsent.push(m);
        const sent = this.last = this.last.then(() => mustPost(path, { code, token, data, id: m.id }, () => !!this.es));
        const r = await sent; this.unsent = this.unsent.filter(x => x !== m); return r.ok;
      }
    }
