
    /* =========================================================
       8g. DUELS: live 1v1 for the Flag game and Off the Radar
    ========================================================= */
    const Duel = {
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
          const r = await fetch('/api/duel/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: this.game, name: $('duel-name').value }) });
          const j = await r.json(); if (!j.ok) throw new Error(j.error);
          this.code = j.code; this.token = j.token; this.you = j.you; this.view = j.view; this.connect(); this.render();
        } catch (e) { this.renderLobby(e.message); }
      },
      async join() {
        const code = $('duel-code').value.trim().toUpperCase();
        if (!/^[A-Z2-9]{5}$/.test(code)) { this.renderLobby('Enter the 5-character code your friend sees.'); return; }
        try {
          const r = await fetch('/api/duel/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: $('duel-name').value }) });
          const j = await r.json(); if (!j.ok) throw new Error(j.error);
          this.code = j.code; this.token = j.token; this.you = j.you; this.view = j.view; this.game = j.view.game; this.connect(); this.render();
        } catch (e) { this.renderLobby(e.message); }
      },
      connect() {
        if (this.es) this.es.close();
        this.es = new EventSource(`/api/duel/events?code=${this.code}&token=${this.token}`);
        this.es.addEventListener('closed', () => { showToast('An admin closed this duel.'); this.leave(); });
        this.es.addEventListener('state', e => { const v = JSON.parse(e.data); setWatched('duel', v.watching > 0); const newRound = v.round !== this.round; this.view = v; if (newRound && v.state === 'countdown') this.prepare(); this.render(); });
      },
      async leave() {
        setWatched('duel', false);
        try { await this.post('leave', {}); } catch (e) {}
        if (this.es) this.es.close(); this.es = null;
        clearInterval(this.timer); clearInterval(this.cdTimer);
        this.code = ''; this.token = ''; this.view = null; this.round = 0;
        this.renderLobby();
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
        this.i = 0; this.score = 0; this.done = false; this.started = false;
      },
      opp() { return this.view && this.view.players[1 - this.you]; },
      me() { return this.view && this.view.players[this.you]; },
      header() {
        const v = this.view, me = this.me(), op = this.opp(), max = v.rounds;
        const bar = (p, cls) => p ? `<div class="duel-player ${cls}"><div class="row between"><b>${escapeHtml(p.name)}${p === me ? ' (you)' : ''}${p.connected === false && p !== me ? ' <span class="muted">· offline</span>' : ''}</b><span class="mono">${p.score} pts</span></div><div class="duel-bar"><div style="width:${p.index / max * 100}%"></div></div><small class="muted">${p.done ? 'Finished' : (v.game === 'flags' ? 'Flag ' : 'Question ') + Math.min(max, p.index + 1) + '/' + max}</small></div>` : `<div class="duel-player waiting"><b>Waiting for a friend…</b><small class="muted">Send them the code</small></div>`;
        return `<div class="duel-head"><div class="duel-code">Code <b class="mono">${v.code}</b><button class="btn ghost sm" onclick="copyText('${v.code}','Code copied')">${icon('copy', 'sm')}</button></div><button class="btn ghost sm" onclick="Duel.leave()">Leave</button></div><div class="duel-players">${bar(me, 'me')}${bar(op, 'op')}</div>`;
      },
      render() {
        const v = this.view; if (!v) return this.renderLobby();
        const body = $('duel-body');
        if (v.state === 'waiting') { body.innerHTML = this.header() + `<div class="duel-center"><div class="duel-bigcode mono">${v.code}</div><p class="muted">Your friend opens Neon Nexus, taps <b>Duel</b> and enters this code.</p><span class="spinner"></span></div>`; return; }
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
      async report() { try { await this.post('progress', { index: this.i, score: this.score, done: this.done }); } catch (e) {} },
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
        const me = this.me(), op = this.opp();
        const result = !op ? '' : me.score > op.score ? 'You win! 🏆' : me.score < op.score ? `${escapeHtml(op.name)} wins` : "It's a draw";
        if (op && me.score > op.score) [660, 880, 1100].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12), i * 100));
        $('duel-body').innerHTML = `<div id="duel-hdr">${this.header()}</div><div class="duel-center"><div class="h2" style="font-size:28px">${result}</div><div class="mono" style="font-size:20px">${me.score} – ${op ? op.score : 0}</div>
          <div class="row"><button class="btn primary" onclick="Duel.rematch()">${icon('refresh')}Rematch</button><button class="btn" onclick="Duel.leave()">Leave</button></div></div>`;
      },
      async rematch() { try { await this.post('rematch', {}); } catch (e) { showToast(e.message); } }
    };
