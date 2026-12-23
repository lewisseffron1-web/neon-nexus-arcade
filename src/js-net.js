
    /* =========================================================
       8i. ONLINE PLAY: rooms for Pong and Four in a Row, and who's online
    ========================================================= */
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
        this.code = j.code; this.token = j.token; this.seat = j.seat; this.room = j.room;
        if (this.es) this.es.close();
        this.es = new EventSource(`/api/play/events?code=${this.code}&token=${this.token}`);
        this.es.addEventListener('room', e => { this.room = JSON.parse(e.data); setWatched('play-' + this.game, this.room.watching > 0); this.h.room && this.h.room(this.room); });
        this.es.addEventListener('closed', () => { showToast('An admin closed this game.'); this.leave().then(() => this.h.room && this.h.room(null)); });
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
      async leave() { setWatched('play-' + this.game, false); if (this.code) { try { await this.post('leave', { code: this.code, token: this.token }); } catch (e) {} } if (this.es) this.es.close(); this.es = null; this.code = ''; this.token = ''; this.seat = -1; this.room = null; }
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
      $(prefix + '-net-status').innerHTML = !op ? 'Waiting for your friend to join… send them the code' : op.connected ? `Playing <b>${escapeHtml(op.name)}</b>` : `${escapeHtml(op.name)} lost connection…`;
    }

    /* ---------- who's online ---------- */
    function onlineDoing() {
      if (Party.code) return Party.game ? 'Playing ' + Party.gameName(Party.game.id) + ' in a party' : 'In a party';
      if (currentTab === 'arcade') return 'Playing ' + (ARCADE_NAMES[currentArcadeGame] || 'the arcade');
      if (currentTab === 'world') return worldMode === 'flags' ? 'Playing the Flag game' : 'Playing the World quiz';
      if (currentTab === 'games' && Games.current) return 'Playing ' + Games.current.title.slice(0, 22);
      return ({ home: 'On the home page', chess: 'Playing chess', radar: 'Playing Off the Radar', music: 'Listening to music', video: 'Watching a video', sounds: 'On the soundboard', profile: 'Checking their profile', games: 'Browsing games' })[currentTab] || 'Browsing';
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
      document.addEventListener('click', e => { if (!e.target.closest('#online-btn') && !e.target.closest('#online-pop')) $('online-pop').classList.add('hidden'); });
      $('four-net-slot').innerHTML = netPanelHtml('four');
      $('pong-net-slot').innerHTML = netPanelHtml('pong');
    }
