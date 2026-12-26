
    /* =========================================================
       8g. DUELS: live 1v1 for the Flag game and Off the Radar
    ========================================================= */
    const Duel = {
      needs: ['world', 'radar'], // the flags and the questions are in those tabs' code
      code: '', token: '', you: 0, game: 'flags', es: null, view: null, round: 0, items: [], i: 0, score: 0, done: false,
      timer: null, cdTimer: null, revealed: 1, order: [], guesses: [],
      open(game) {
        if (!serverAvailable) { showToast('Duels need the online version of the site.'); return; }
        if (game) this.game = game;
        $('duel-modal').classList.remove('hidden');
        if (!this.code) this.renderLobby();
      },
      close() { $('duel-modal').classList.add('hidden'); },
      async post(path, body) {
        const r = await fetch('/api/duel/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: this.code, token: this.token, ...body }) });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'Connection problem');
        return j;
      },
      myName() { const a = Auth.get(); return (a && a.name) || store.get('gm_lan_name', 'Player'); },
      renderLobby(msg) {
        $('duel-body').innerHTML = `<div class="duel-lobby">
          <div class="seg" id="duel-game-seg"><button data-g="flags" class="${this.game === 'flags' ? 'active' : ''}" onclick="Duel.game='flags';Duel.renderLobby()">🏳️ Flag duel</button><button data-g="radar" class="${this.game === 'radar' ? 'active' : ''}" onclick="Duel.game='radar';Duel.renderLobby()">📡 Radar duel</button></div>
          <p class="muted" style="text-align:center;max-width:420px">${this.game === 'flags' ? '10 flags, the same for both of you. Fewer squares used means more points. Highest score wins.' : '7 Off the Radar questions, the same for both of you, 30 seconds each. Rarer answers score more.'}</p>
          <input id="duel-name" class="field" maxlength="16" placeholder="Your name" value="${escapeHtml(this.myName())}">
          <button class="btn primary lg" onclick="Duel.create()">${icon('plus')}Create a duel</button>
          <div class="duel-or">or join a friend</div>
          <div class="row"><input id="duel-code" class="field mono" maxlength="5" placeholder="CODE" style="text-transform:uppercase;letter-spacing:.3em;text-align:center"><button class="btn" onclick="Duel.join()">Join</button></div>
          <div class="duel-msg">${msg ? escapeHtml(msg) : ''}</div></div>`;
      },
      async create() {
        try {
          await need(...this.needs);
          const r = await fetch('/api/duel/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: this.game, name: $('duel-name').value }) });
          const j = await r.json(); if (!j.ok) throw new Error(j.error);
          this.enter({ code: j.code, token: j.token, seat: j.you, view: j.view }); this.render();
        } catch (e) { this.renderLobby(e.message); }
      },
      async join() {
        const code = $('duel-code').value.trim().toUpperCase();
        if (!/^[A-Z2-9]{5}$/.test(code)) { this.renderLobby('Enter the 5-character code your friend sees.'); return; }
        try {
          await need(...this.needs);
          const r = await fetch('/api/duel/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: $('duel-name').value }) });
          const j = await r.json(); if (!j.ok) throw new Error(j.error);
          this.game = j.view.game; this.enter({ code: j.code, token: j.token, seat: j.you, view: j.view }); this.render();
        } catch (e) { this.renderLobby(e.message); }
      },
      // take a seat: a new one, or your old one after a refresh (then there's no view until the server sends it)
      enter(s) {
        this.code = s.code; this.token = s.token; this.you = s.seat; this.view = s.view || null; this.round = 0; this.final = null;
        RoomSeat.set('duel', { code: s.code, token: s.token, seat: s.seat });
        this.connect();
      },
      forget() {
        setWatched('duel', false); RoomSeat.set('duel', null);
        if (this.es) this.es.close(); this.es = null;
        clearInterval(this.timer); clearInterval(this.cdTimer);
        this.code = ''; this.token = ''; this.view = null; this.round = 0;
      },
      connect() {
        if (this.es) this.es.close();
        const es = this.es = roomStream(`/api/duel/events?code=${this.code}&token=${this.token}`,
          s => { if (this.es === s) this.connect(); },
          s => { if (this.es === s) { this.forget(); this.renderLobby(); showToast('That duel has ended.'); } });
        es.addEventListener('closed', () => { showToast('An admin closed this duel.'); this.forget(); this.renderLobby(); });
        es.addEventListener('out', () => { this.forget(); this.renderLobby(); showToast('You opened this duel in another tab.'); });
        es.addEventListener('state', e => { const v = JSON.parse(e.data); setWatched('duel', v.watching > 0); if (!this.view) { this.game = v.game; this.open(); } this.view = v; if (v.round !== this.round) this.prepare(); else if (v.state === 'playing' && this.i > this.me().index) this.report(); this.render(); });
      },
      async leave() {
        const { code, token } = this;
        if (this.view) Versus.left(this.view.game, code, this.view.players.length > 1);
        this.forget(); this.renderLobby();
        try { await this.post('leave', { code, token }); } catch (e) {}
      },
      // both players build the same list from the shared seed
      prepare() {
        const v = this.view; this.round = v.round;
        const r = radarSeeded(v.seed);
        if (v.game === 'flags') {
          const pool = COUNTRY_DB.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          this.items = pool.slice(0, v.rounds);
        } else {
          const pool = [...RADAR_ALL.keys()]; for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          const fams = new Set(); this.items = [];
          for (const q of pool) { if (this.items.length >= v.rounds) break; if (fams.has(RADAR_ALL[q].fam)) continue; fams.add(RADAR_ALL[q].fam); this.items.push(q); }
        }
        const me = this.me(); // carries on where you were after a refresh
        this.i = me.index; this.score = me.score; this.done = me.done; this.started = false;
      },
      opp() { return this.view && this.view.players.find(p => p.seat !== this.you); },
      me() { return this.view && this.view.players.find(p => p.seat === this.you); },
      header() {
        const v = this.view, me = this.me(), op = this.opp(), max = v.rounds;
        const bar = (p, cls) => p ? `<div class="duel-player ${cls}"><div class="row between"><b>${escapeHtml(p.name)}${p === me ? ' (you)' : ''}${p.connected === false && p !== me ? ' <span class="muted">· reconnecting…</span>' : ''}</b><span class="mono">${p.score} pts</span></div><div class="duel-bar"><div style="width:${p.index / max * 100}%"></div></div><small class="muted">${p.done ? 'Finished' : (v.game === 'flags' ? 'Flag ' : 'Question ') + Math.min(max, p.index + 1) + '/' + max}</small></div>` : `<div class="duel-player waiting"><b>Waiting for a friend…</b><small class="muted">Send them the code</small></div>`;
        return `<div class="duel-head"><div class="duel-code">Code <b class="mono">${v.code}</b><button class="btn ghost sm" onclick="copyText('${v.code}','Code copied')">${icon('copy', 'sm')}</button></div><button class="btn ghost sm" onclick="Duel.leave()">Leave</button></div><div class="duel-players">${bar(me, 'me')}${bar(op, 'op')}</div>`;
      },
      render() {
        const v = this.view; if (!v) return this.renderLobby();
        const body = $('duel-body');
        if (v.state === 'waiting') { body.innerHTML = this.header() + `<div class="duel-center"><div class="duel-bigcode mono">${v.code}</div><p class="muted">Your friend opens LS Arcade, taps <b>Duel</b> and enters this code.</p><span class="spinner"></span></div>`; return; }
        if (v.state === 'left') { clearInterval(this.timer); body.innerHTML = this.header() + `<div class="duel-center"><div class="h2">Your opponent left</div><button class="btn primary" onclick="Duel.leave()">Back</button></div>`; return; }
        if (v.state === 'countdown' && Date.now() < v.startAt) {
          body.innerHTML = this.header() + `<div class="duel-center"><div class="duel-count mono" id="duel-count">3</div><p class="muted">${v.game === 'flags' ? 'Flag duel' : 'Radar duel'} starting…</p></div>`;
          clearInterval(this.cdTimer);
          this.cdTimer = setInterval(() => { const s = Math.ceil((v.startAt - Date.now()) / 1000); const el = $('duel-count'); if (el) el.textContent = Math.max(1, s); if (s <= 0) { clearInterval(this.cdTimer); this.started = true; this.renderPlay(); } }, 100);
          return;
        }
        if (v.state === 'over') { clearInterval(this.timer); this.renderOver(); return; }
        if (!this.started) { this.started = true; }
        if (!$('duel-play')) this.renderPlay(); else this.updateHeader();
      },
      updateHeader() { const h = $('duel-hdr'); if (h) h.innerHTML = this.header(); },
      renderPlay() {
        const body = $('duel-body');
        if (this.done) { body.innerHTML = `<div id="duel-hdr">${this.header()}</div><div class="duel-center" id="duel-play"><div class="h2">You scored ${this.score}</div><p class="muted">Waiting for your opponent to finish…</p><span class="spinner"></span></div>`; return; }
        body.innerHTML = `<div id="duel-hdr">${this.header()}</div><div id="duel-play" class="duel-play"></div>`;
        this.view.game === 'flags' ? this.flagItem() : this.radarItem();
      },
      // what I've got so far. If the server is away it's sent again, unless there's something newer to say.
      async report() {
        const k = this.round + ':' + this.i + this.code; if (this.saying === k) return; this.saying = k;
        await mustPost('/api/duel/progress', { code: this.code, token: this.token, index: this.i, score: this.score, done: this.done }, () => this.saying === k && this.round + ':' + this.i + this.code === k);
        if (this.saying === k) this.saying = '';
      },
      next() { this.i++; if (this.i >= this.items.length) { this.done = true; this.report(); this.renderPlay(); } else { this.report(); this.view.game === 'flags' ? this.flagItem() : this.radarItem(); } },
      /* flags */
      flagItem() {
        const c = this.items[this.i];
        this.revealed = 1; this.guesses = [];
        this.order = [0, 1, 2, 3, 4, 5]; const r = radarSeeded(this.view.seed + this.i * 101); for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
        $('duel-play').innerHTML = `<div class="muted" style="text-align:center">Flag ${this.i + 1} of ${this.items.length}</div>
          <div class="flag-wrap duel-flag"><img id="duel-flag-img" alt="Mystery flag" draggable="false" src="${flagUrl(FLAG_CODES[c.id])}"><div class="flag-tiles" id="duel-tiles"></div></div>
          <form class="flag-form" onsubmit="event.preventDefault(); Duel.flagGuess()"><input id="duel-input" class="field lg" list="flag-names" placeholder="Which country?" autocomplete="off"><button class="btn primary lg">Guess</button></form>
          <div class="flag-feedback" id="duel-fb"></div><div class="row" style="justify-content:center"><button class="btn sm" onclick="Duel.flagEnd(false)">Skip</button></div>`;
        this.flagTiles(); setTimeout(() => $('duel-input')?.focus(), 30);
      },
      flagTiles(all) { const open = new Set(all ? [0, 1, 2, 3, 4, 5] : this.order.slice(0, this.revealed)); $('duel-tiles').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<div class="ft ${open.has(i) ? 'open' : ''}"><span>${i + 1}</span></div>`).join(''); },
      flagGuess() {
        const m = Flags.match($('duel-input').value); const fb = $('duel-fb');
        if (m.kind === 'empty') return;
        if (m.kind !== 'ok') { fb.textContent = m.kind === 'ambiguous' ? 'Did you mean ' + m.names.join(' or ') + '?' : "That isn't a country I know."; return; }
        if (m.country.id === this.items[this.i].id) return this.flagEnd(true);
        $('duel-input').value = ''; playTone(200, 'square', 0.08, 0.05);
        if (this.revealed >= 6) return this.flagEnd(false);
        this.revealed++; fb.textContent = 'Not ' + m.country.name + '.'; this.flagTiles();
      },
      flagEnd(won) {
        const pts = won ? 7 - this.revealed : 0; this.score += pts;
        this.flagTiles(true);
        $('duel-fb').innerHTML = won ? `<span class="flag-answer ok">✓ ${escapeHtml(this.items[this.i].name)} +${pts}</span>` : `<span class="flag-answer">It was ${escapeHtml(this.items[this.i].name)}</span>`;
        if (won) playTone(880, 'sine', 0.12);
        $('duel-input').disabled = true;
        setTimeout(() => this.next(), 1300);
      },
      /* radar */
      radarItem() {
        const p = RADAR_ALL[this.items[this.i]];
        clearInterval(this.timer);
        $('duel-play').innerHTML = `<div class="muted" style="text-align:center">Question ${this.i + 1} of ${this.items.length}</div><div class="radar-timer"><div id="duel-timer"></div></div>
          <div class="radar-prompt" style="font-size:28px">${escapeHtml(p.q)}</div>
          <form class="radar-form" onsubmit="event.preventDefault(); Duel.radarGuess()"><input id="duel-input" class="field lg" placeholder="The rarer the better…" autocomplete="off"><button class="btn primary lg">Lock in</button></form><div class="radar-feedback" id="duel-fb"></div>`;
        setTimeout(() => $('duel-input')?.focus(), 30);
        const start = performance.now();
        this.timer = setInterval(() => { const left = Math.max(0, 30 - (performance.now() - start) / 1000); const b = $('duel-timer'); if (b) b.style.width = left / 30 * 100 + '%'; if (left <= 0) { clearInterval(this.timer); this.radarEnd(null); } }, 100);
      },
      radarGuess() {
        const m = radarMatch(RADAR_ALL[this.items[this.i]], $('duel-input').value);
        if (m.kind === 'empty') return;
        if (m.kind !== 'ok') { $('duel-fb').textContent = m.kind === 'ambiguous' ? 'Did you mean ' + m.names.join(' or ') + '?' : "Not on the list. Try another."; return; }
        clearInterval(this.timer); this.radarEnd(m.hit);
      },
      radarEnd(hit) {
        const t = hit ? RADAR_TIERS[hit.tier] : null; this.score += t ? t.pts : 0;
        $('duel-fb').innerHTML = hit ? `<b>${escapeHtml(hit.name)}</b> · <span style="color:${t.color}">${t.name} +${t.pts}</span>` : "Time's up";
        $('duel-input').disabled = true;
        setTimeout(() => this.next(), 1200);
      },
      renderOver() {
        if (this.opp()) this.final = this.view.players; // the score stays up if the other player leaves
        const gone = !this.opp(), ps = this.final || this.view.players, me = ps.find(p => p.seat === this.you), op = ps.find(p => p.seat !== this.you);
        if (op) Versus.ended(this.view.game, this.code, me.score === op.score ? 'draw' : me.score > op.score ? me.seat : op.seat);
        const result = !op ? '' : me.score > op.score ? 'You win! 🏆' : me.score < op.score ? `${escapeHtml(op.name)} wins` : "It's a draw";
        if (op && me.score > op.score) [660, 880, 1100].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12), i * 100));
        $('duel-body').innerHTML = `<div id="duel-hdr">${this.header()}</div><div class="duel-center"><div class="h2" style="font-size:28px">${result}</div><div class="mono" style="font-size:20px">${me.score} – ${op ? op.score : 0}</div>
          ${gone && op ? `<p class="muted">${escapeHtml(op.name)} has left.</p>` : ''}
          <div class="row">${gone ? '' : `<button class="btn primary" onclick="Duel.rematch()">${icon('refresh')}Rematch</button>`}<button class="btn" onclick="Duel.leave()">Leave</button></div></div>`;
      },
      async rematch() { try { await this.post('rematch', {}); } catch (e) { showToast(e.message); } }
    };
