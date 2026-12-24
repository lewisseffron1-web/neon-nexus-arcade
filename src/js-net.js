
    /* =========================================================
       8i. ONLINE PLAY: rooms for Pong and Four in a Row, and who's online
    ========================================================= */
    // your seat in an online game, kept in this tab so a refresh puts you back in it
    const RoomSeat = {
      get(kind) { try { return JSON.parse(sessionStorage.getItem('nx_seat_' + kind)); } catch (e) { return null; } },
      set(kind, s) { try { s ? sessionStorage.setItem('nx_seat_' + kind, JSON.stringify(s)) : sessionStorage.removeItem('nx_seat_' + kind); } catch (e) {} }
    };
    // Short drops retry by themselves. When the browser gives up, try once more; if the server then says no, the room or seat is gone.
    // The wait matters: leaving the page also closes the stream, and that must not throw the seat away.
    function roomStream(url, again, gone) {
      const es = new EventSource(url); let opened = false;
      es.onopen = () => { opened = true; };
      es.onerror = () => { if (es.readyState === 2) setTimeout(() => (opened ? again : gone)(es), 1000); };
      return es;
    }
    function restoreRooms() {
      for (const [kind, game] of [['four', () => Four], ['pong', () => Pong]]) { const s = RoomSeat.get(kind); if (s) need('arcade').then(() => { switchArcadeGame(kind); game().setMode('net'); game().ensureNet().attach(s); }, () => {}); }
      const d = RoomSeat.get('duel'); if (d) need(...Duel.needs).then(() => Duel.enter(d), () => {});
    }
    class NetRoom {
      constructor(game, handlers) { this.game = game; this.h = handlers; this.code = ''; this.token = ''; this.seat = -1; this.es = null; this.room = null; this.queue = null; this.sending = false; }
      name() { const a = Auth.get(); const lan = store.get('gm_lan_name', ''); return (a && a.name) || (lan && lan !== 'Player' ? lan : 'Guest ' + Auth.device().slice(0, 4).toUpperCase()); }
      async post(path, body) {
        const r = await fetch('/api/play/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'Connection problem');
        return j;
      }
      async create() { const j = await this.post('create', { game: this.game, name: this.name() }); this.attach(j); }
      async join(code) { const j = await this.post('join', { game: this.game, code, name: this.name() }); this.attach(j); }
      attach(j) {
        this.code = j.code; this.token = j.token; this.seat = j.seat; this.room = j.room || null; this.left = '';
        RoomSeat.set(this.game, { code: j.code, token: j.token, seat: j.seat });
        if (this.es) this.es.close();
        this.es = roomStream(`/api/play/events?code=${this.code}&token=${this.token}`,
          es => { if (this.es === es) this.attach(this); },
          es => { if (this.es === es) { this.forget(); showToast('That online room has ended.'); this.h.room(null); } });
        this.es.addEventListener('room', e => { const was = this.opponent(); this.room = JSON.parse(e.data); const op = this.opponent(); if (op) this.left = ''; else if (was) this.left = was.name; setWatched('play-' + this.game, this.room.watching > 0); this.h.room && this.h.room(this.room); });
        this.es.addEventListener('closed', () => { showToast('An admin closed this game.'); this.leave().then(() => this.h.room && this.h.room(null)); });
        this.es.addEventListener('init', e => { this.h.init && this.h.init(JSON.parse(e.data)); });
        this.es.addEventListener('out', () => { this.forget(); showToast('You opened this game in another tab.'); this.h.room(null); });
        this.es.addEventListener('msg', e => { const m = JSON.parse(e.data); this.h.msg && this.h.msg(m.data); });
        this.h.room && this.h.room(this.room);
      }
      // send, dropping stale updates if the last one hasn't gone yet (keeps fast games smooth)
      send(data, latestOnly) {
        if (!this.code) return;
        if (latestOnly && this.sending) { this.queue = data; return; }
        this.sending = true;
        fetch('/api/play/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: this.code, token: this.token, data }) })
          .catch(() => {}).finally(() => { this.sending = false; if (this.queue) { const q = this.queue; this.queue = null; this.send(q, true); } });
      }
      connected() { return !!(this.room && this.room.players.length === 2 && this.room.players.every(p => p.connected)); }
      opponent() { return this.room && this.room.players.find(p => p.seat !== this.seat); }
      forget() { setWatched('play-' + this.game, false); RoomSeat.set(this.game, null); if (this.es) this.es.close(); this.es = null; this.code = ''; this.token = ''; this.seat = -1; this.room = null; }
      async leave() { const { code, token } = this; this.forget(); if (code) try { await this.post('leave', { code, token }); } catch (e) {} }
    }
    function netPanelHtml(prefix) {
      return `<div class="net-panel" id="${prefix}-net">
        <div class="row wrap" id="${prefix}-net-lobby"><button class="btn primary" onclick="${prefix === 'four' ? 'Four' : 'Pong'}.netCreate()">${icon('plus')}Create room</button><span class="muted" style="font-size:12px">or</span><input id="${prefix}-net-code" class="field mono" maxlength="5" placeholder="CODE" style="width:110px;text-transform:uppercase;letter-spacing:.25em;text-align:center"><button class="btn" onclick="${prefix === 'four' ? 'Four' : 'Pong'}.netJoin()">Join</button></div>
        <div class="row wrap hidden" id="${prefix}-net-room"><span class="badge accent">Room <b class="mono" id="${prefix}-net-codeshow"></b></span><span id="${prefix}-net-status" class="muted" style="font-size:12.5px"></span><button class="btn ghost sm" onclick="${prefix === 'four' ? 'Four' : 'Pong'}.netLeave()">Leave</button></div>
        <div id="${prefix}-net-msg" style="font-size:12.5px;color:var(--bad)"></div></div>`;
    }
    function netShowRoom(prefix, net) {
      const inRoom = !!net.code;
      $(prefix + '-net-lobby').classList.toggle('hidden', inRoom);
      $(prefix + '-net-room').classList.toggle('hidden', !inRoom);
      if (!inRoom) return;
      $(prefix + '-net-codeshow').textContent = net.code;
      const op = net.opponent();
      $(prefix + '-net-status').innerHTML = !net.room ? 'Reconnecting…' : !op ? (net.left ? `${escapeHtml(net.left)} left. Anyone with the code can join.` : 'Waiting for your friend to join… send them the code') : op.connected ? `Playing <b>${escapeHtml(op.name)}</b>` : `${escapeHtml(op.name)} is reconnecting… their seat is kept for a minute`;
    }

    /* ---------- who's online ---------- */
    function onlineDoing() {
      if (Party.code) return Party.game ? 'Playing ' + Party.gameName(Party.game.id) + ' in a party' : 'In a party';
      if (currentTab === 'arcade') return 'Playing ' + (ARCADE_NAMES[currentArcadeGame] || 'the arcade');
      if (currentTab === 'world') return worldMode === 'flags' ? 'Playing the Flag game' : 'Playing the World quiz';
      if (currentTab === 'games' && Games.current) return 'Playing ' + Games.current.title.slice(0, 22);
      return ({ home: 'On the home page', chess: 'Playing chess', radar: 'Playing Off the Radar', music: 'Listening to music', video: 'Watching a video', tiktok: 'Scrolling TikToks', sounds: 'On the soundboard', profile: 'Checking their profile', games: 'Browsing games' })[currentTab] || 'Browsing';
    }
    async function pingOnline() {
      if (!serverAvailable || document.hidden) return;
      const a = Auth.get();
      const name = (a && a.name) || ('Guest ' + Auth.device().slice(0, 4).toUpperCase());
      try {
        const r = await fetch('/api/online', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(a ? { Authorization: 'Bearer ' + a.token } : {}) }, body: JSON.stringify({ device: Auth.device(), name, doing: onlineDoing(), account: !!a }) });
        const j = await r.json(); if (j && j.ok) { $('online-count').textContent = j.count; applySiteStatus(j.status, j.banned); if (j.cmds) handleAdminCmds(j.cmds); }
      } catch (e) {}
    }
    async function toggleOnline() {
      const pop = $('online-pop');
      if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
      pop.classList.remove('hidden');
      pop.innerHTML = '<div class="empty"><span class="spinner"></span></div>';
      try {
        const j = await fetchJson('/api/online', 6000);
        $('online-count').textContent = j.count;
        pop.innerHTML = `<div class="eyebrow" style="padding:4px 6px 8px">${j.count} online now</div>` + j.people.map(p => `<div class="online-row"><span class="dot"></span><b>${escapeHtml(p.name)}</b><span class="muted">${escapeHtml(p.doing || '')}</span></div>`).join('');
      } catch (e) { pop.innerHTML = '<div class="empty">Couldn’t load who’s online.</div>'; }
    }
    function initNet() {
      if (!serverAvailable) { $('online-btn').classList.add('hidden'); return; }
      pingOnline(); setInterval(pingOnline, 15000);
      setTimeout(restoreRooms, 0); // once the rest of the page is set up
      document.addEventListener('click', e => { if (!e.target.closest('#online-btn') && !e.target.closest('#online-pop')) $('online-pop').classList.add('hidden'); });
      $('four-net-slot').innerHTML = netPanelHtml('four');
      $('pong-net-slot').innerHTML = netPanelHtml('pong');
    }
