    /* =========================================================
       8n. ONE ON ONE: two members of a party play one of the site's two-player games.
       The first player's browser makes the normal online room and passes its code to the party;
       the second player's browser joins it. Everyone else gets a card on the party page.
    ========================================================= */
    // for each game: the room this browser is in, how to make one, join one and get out of one. needs: the code it has to have first, except for code()
    const versusMini = (id, game) => ({
      needs: ['arcade'], code: () => (game().net && game().net.code) || '',
      show() { switchMainTab('arcade'); switchArcadeGame(id); if (game().mode !== 'net') game().setMode('net'); $('arcade-' + id).scrollIntoView({ block: 'start' }); },
      make: () => game().netCreate(), join(c) { $(id + '-net-code').value = c; return game().netJoin(); }, leave: () => game().netLeave(), why: () => $(id + '-net-msg').textContent
    });
    const versusDuel = id => ({
      code: () => Duel.code, show() { if (Duel.code) Duel.open(); else { Duel.open(id); Duel.renderLobby(); } },
      make: () => Duel.create(), join(c) { $('duel-code').value = c; return Duel.join(); }, leave: () => Duel.leave(), why: () => (document.querySelector('.duel-msg') || {}).textContent
    });
    const VERSUS_ROOMS = {
      chess: { needs: ['chess'], code: () => lanSession ? lanSession.room : '', show() { switchMainTab('chess'); }, make: () => createLanOffer(), join(c) { $('lan-sdp-box').value = c; return acceptLanOffer(); }, leave: () => leaveLanRoom(), why: () => '' },
      four: versusMini('four', () => Four), pong: versusMini('pong', () => Pong), flags: versusDuel('flags'), radar: versusDuel('radar'),
      // Block Arena is a page of its own in a frame, so this presses the buttons on its online menu and listens to its connection
      arena: {
        frame: null, ws: null, room: '', error: '', wins: [0, 0],
        // leaving the Games page closes the frame, which ends the match
        code() { return currentTab === 'games' && this.frame && this.frame.isConnected && this.ws && (this.ws.readyState < 2 || this.frame.contentDocument.body.classList.contains('reconnecting')) ? this.room : ''; }, // still in it while it reconnects
        show() { switchMainTab('games'); if (!this.code()) openGame('list', 'block-arena'); },
        make() { return this.press('on-create'); }, join(c) { return this.press('on-join', c); }, watch(c) { this.show(); return this.press('on-watch', c); },
        leave() { if (this.code()) closeGame(); }, why() { return this.error; },
        async press(button, code) {
          const f = this.frame = $('gv-stage').querySelector('iframe'), el = id => f.isConnected && f.contentDocument && f.contentDocument.getElementById(id);
          const wait = async (ok, ms) => { for (const end = Date.now() + ms; Date.now() < end && f.isConnected; await new Promise(r => setTimeout(r, 200))) if (ok()) return true; return false; };
          this.ws = null; this.room = this.error = ''; this.wins = [0, 0];
          if (!await wait(() => el(button) && el(button).onclick, 40000)) { this.error = 'Block Arena didn’t load. Try again.'; return; }
          const W = f.contentWindow, Socket = W.WebSocket, me = this;
          W.WebSocket = function (url) { const ws = me.ws = new Socket(url); ws.addEventListener('message', e => me.heard(e.data)); return ws; };
          el('btn-online').click(); el('on-name').value = Party.me().name; if (code) el('on-code').value = code;
          if (button !== 'on-watch') new W.MutationObserver(() => { const t = el('banner-big').textContent; if (/^YOU (WIN|LOSE)$/.test(t)) this.round(t === 'YOU WIN'); }).observe(el('banner-big'), { childList: true });
          el(button).click();
          await wait(() => this.room || this.error, 10000);
        },
        heard(raw) {
          if (!/^\{"t":"(hello|error|leave)"/.test(raw)) return;
          const m = JSON.parse(raw);
          if (m.t === 'hello') this.room = String(m.code); else if (m.t === 'error') this.error = String(m.error);
          else { this.room = ''; Versus.stopped('The other player left the match.'); }
        },
        // Block Arena plays round after round: first to three wins the match
        round(won) { if (++this.wins[won ? 0 : 1] < 3) return; const v = Versus.now(), mine = v && v.a === Party.id ? 0 : 1; Versus.ended('arena', this.room, won ? mine : 1 - mine); this.wins = [0, 0]; }
      }
    };

    const Versus = {
      key: '', agreed: false, tried: '', busy: false, error: '', arenaWorks: null, over: '',
      now() { return Party.party && Party.party.versus; },
      mine(v = this.now()) { return !!v && (v.a === Party.id || v.b === Party.id); },
      name(id) { const m = Party.member(id); return m ? m.name : 'Someone'; },
      foe(v) { return this.name(v.a === Party.id ? v.b : v.a); },
      inRoom(v) { return !!v.code && VERSUS_ROOMS[v.game].code() === v.code; },
      // called by the games
      ended(game, code, seat) { const v = this.now(); if (this.mine(v) && !v.winner && v.game === game && v.code === code) Party.act('vresult', { n: v.n, winner: seat === 'draw' ? 'draw' : seat ? v.b : v.a }); },
      left(game, code, started) {
        const v = this.now(); if (this.busy || !this.mine(v) || v.winner || v.game !== game || v.code !== code) return;
        this.agreed = false;
        if (started) Party.act('vresult', { n: v.n, winner: v.a === Party.id ? v.b : v.a }); else Party.act('vcancel', { n: v.n });
      },
      stopped(why) { const v = this.now(); if (this.busy || !this.mine(v) || v.winner) return; this.error = why; showToast(why); this.draw(); },

      changed() {
        const v = this.now(), key = v ? Party.code + v.n : '';
        if (key !== this.key) {
          const was = this.key && this.playing; this.key = key; this.error = this.tried = this.over = ''; this.agreed = false; this.playing = this.mine(v) && !v.winner;
          if (!v && was && Party.code) this.over = 'That game was called off.';
          if (v && v.game === 'arena' && this.arenaWorks === null) { this.arenaWorks = true; fetch('/api/arena/ws').then(r => { this.arenaWorks = r.status !== 404; this.draw(); }, () => {}); }
          if (this.playing) setTimeout(() => this.go(), v.game === 'arena' ? 600 : 0);
        } else if (v && v.winner && this.playing) {
          this.playing = false; this.over = v.winner === 'draw' ? 'It’s a draw.' : v.winner === Party.id ? 'You won! +5 points' : `${this.name(v.winner)} won.`;
        } else if (this.agreed && !v.winner && !this.busy && !this.inRoom(v) && (v.a === Party.id ? !v.code && !this.tried : v.code && v.code !== this.tried)) setTimeout(() => this.enter(), 0);
        this.draw();
      },
      // why this browser can't play or watch the game, if it can't
      cant(v) {
        if (v.game !== 'arena') return '';
        if (!matchMedia('(any-pointer: fine)').matches) return 'Block Arena needs a computer with a mouse and keyboard.';
        return this.arenaWorks ? '' : 'Block Arena matches between players only work on the main site, not on this copy of it.';
      },
      go(sure) {
        const v = this.now(); if (!this.mine(v) || v.winner || this.busy || this.cant(v)) return;
        if (this.inRoom(v)) { this.agreed = true; Party.closeModal(); VERSUS_ROOMS[v.game].show(); return this.draw(); }
        const last = sessionStorage.getItem('nx_versus');
        const other = Object.keys(VERSUS_ROOMS).find(g => { const c = VERSUS_ROOMS[g].code(); return c && c !== last; });
        if (other && !sure) return Party.modal(`${Party.gameName(v.game)} with ${this.foe(v)}`, `<p>You’re still in another online game (${escapeHtml(Party.gameName(other === 'flags' ? Duel.game : other))}). Playing this one leaves it.</p><div class="row wrap" style="margin-top:14px"><button class="btn primary" onclick="Party.closeModal();Versus.go(true)">Leave it and play</button><button class="btn" onclick="Party.closeModal();Versus.quit()">Not now</button></div>`);
        // our seat is gone (another tab, or a match that broke up): starting again is a choice, so a running game isn't thrown away
        if (v.a === Party.id && v.code && !sure) { this.error = this.error || 'You’re not in the game any more.'; return this.draw(); }
        this.agreed = true; this.error = '';
        if (v.a === Party.id || v.code) this.enter(); else this.draw();
      },
      async enter() {
        const v = this.now(); if (this.busy || !this.mine(v) || v.winner) return;
        const R = VERSUS_ROOMS[v.game], first = v.a === Party.id, key = this.key;
        this.busy = true; this.tried = v.code; this.error = ''; Party.closeModal();
        try {
          for (const g in VERSUS_ROOMS) if (VERSUS_ROOMS[g].code()) await VERSUS_ROOMS[g].leave();
          await need(...(R.needs || []));
          if (this.key !== key) { this.busy = false; return this.draw(); } // called off while it loaded
          R.show(); await (first ? R.make() : R.join(v.code));
          const code = R.code();
          if (!code) this.error = R.why() || 'Couldn’t get into the game.';
          else {
            sessionStorage.setItem('nx_versus', code);
            $('toast-wrap').replaceChildren(); showToast(`${Party.gameName(v.game)} with ${this.foe(v)}. Good luck!`);
            this.tried = code; // the party hears about it a moment later
            if (first) await Party.act('vcode', { n: v.n, room: code });
          }
        } catch (e) { this.error = e.message; }
        this.busy = false;
        if (this.error) { this.agreed = false; showToast(this.error, 4500); }
        this.changed(); // the party may have moved on meanwhile
      },
      // give up a game that has started, or call off one that hasn't
      quit() { const v = this.now(); if (!this.mine(v)) return; if (this.inRoom(v)) VERSUS_ROOMS[v.game].leave(); else Party.act('vcancel', { n: v.n }); },
      back() { this.over = ''; Duel.close(); hideBoardBanner(); switchMainTab('party'); this.draw(); },
      again() { const v = this.now(); Party.act('versus', { game: v.game, a: v.b, b: v.a }); }, // sides swap

      async watch() {
        const v = this.now(), key = this.key; if (!v || !v.code) return;
        if (v.game === 'arena') return VERSUS_ROOMS.arena.watch(v.code);
        try { await need('admin', ...(v.game === 'chess' ? ['chess'] : [])); } catch (e) { return showToast(e.message); } // the owner's tab knows how to draw a game someone else is playing
        if (this.key !== key) return;
        closeSpec();
        const S = specState = { kind: v.game === 'chess' ? 'chess' : v.game === 'four' || v.game === 'pong' ? 'play' : 'duel', history: [] };
        $('spec-title').textContent = Party.gameName(v.game); $('spec-body').innerHTML = '<div class="empty"><span class="spinner"></span></div>'; $('spec-status').textContent = '';
        $('spec-modal').classList.remove('hidden');
        const es = specEs = roomStream(`/api/play/watch?party=${Party.code}&token=${Party.token}`, () => { if (specState === S) this.watch(); }, () => { if (specState === S) $('spec-status').textContent = 'The game has ended.'; });
        const on = (ev, fn) => es.addEventListener(ev, e => { if (specState !== S) return; fn(JSON.parse(e.data)); renderSpec(); $('spec-status').textContent = 'You’re watching live.'; });
        on('init', d => { S.room = d.room; S.history = d.history; S.pongState = d.latest.state && d.latest.state.data; });
        on('room', d => { S.room = d; });
        on('msg', m => { if (m.data.t === 's') S.pongState = m.data; else if (m.data.t !== 'p') S.history.push(m); });
        on('state', d => { S.duel = d; });
        on('snapshot', d => { S.chess = d; }); on('presence', d => { S.chess = d; }); on('reset', d => { S.chess = d; });
        on('move', d => { if (S.chess) S.chess.moves.push(d.move); });
        es.addEventListener('error', () => { if (specState === S) $('spec-status').textContent = 'Reconnecting…'; });
      },

      draw() {
        const v = this.now(), el = $('party-versus');
        if (el) el.innerHTML = v ? this.card(v) : '';
        // once it's over, the players get a way back wherever they are
        let bar = $('versus-bar');
        const show = this.over && Party.code && (currentTab !== 'party' || !$('duel-modal').classList.contains('hidden'));
        if (!show) { if (bar) bar.remove(); return; }
        if (!bar) { bar = document.createElement('div'); bar.id = 'versus-bar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
        const html = `<b>${escapeHtml(this.over)}</b><span class="row"><button class="btn primary" onclick="Versus.back()">Back to the party</button><button class="btn icon" onclick="Versus.over='';Versus.draw()" aria-label="Hide this">${icon('x')}</button></span>`;
        if (bar.dataset.for !== this.over) { bar.dataset.for = this.over; bar.innerHTML = html; }
      },
      card(v) {
        const g = VERSUS_GAMES[v.game], mine = this.mine(v), cant = this.cant(v), host = Party.isHost(), here = mine && this.inRoom(v), first = v.a === Party.id;
        const out = mine && !here && !this.busy && (first ? v.code || !this.agreed : !this.agreed || (v.code && v.code === this.tried)); // needs a tap to get in
        const who = id => { const m = Party.member(id), won = v.winner === id; return `<div class="vs-who ${won ? 'won' : ''}" style="--c:${m ? PLAYER_COLORS[m.color] : 'var(--muted)'}"><i>${m ? faceOf(m) : '?'}</i><b>${escapeHtml(this.name(id))}</b>${won ? '<small>Winner</small>' : m && !m.online ? '<small>Reconnecting</small>' : ''}</div>`; };
        const say = v.winner ? (v.winner === 'draw' ? 'It’s a draw.' : `${this.name(v.winner)} won and gets 5 points.`)
          : (mine || v.game === 'arena') && cant ? cant : mine && this.error ? this.error
          : !v.code ? (out ? 'Ready when you are.' : first ? 'Setting up the game…' : `Waiting for ${this.name(v.a)} to set up the game…`)
          : v.game === 'arena' ? `First to three rounds. Room code ${v.code}, in case you need to type it in.` : mine ? (here ? 'Your game is on.' : 'Your game is waiting for you.') : 'They’re playing now.';
        let b = '';
        if (mine && !v.winner) {
          if (!cant && (here || out)) b += `<button class="btn primary" onclick="Versus.go(${here ? '' : 'true'})">${here ? 'Go to the game' : first && v.code ? 'Start it again' : this.tried ? 'Try again' : 'Play'}</button>`;
          b += `<button class="btn" onclick="Versus.quit()">${here ? 'Give up' : 'Call it off'}</button>`;
        }
        if (!mine && v.code && !v.winner && !cant) b += `<button class="btn primary" onclick="Versus.watch()">${icon('eye')}Watch</button>`;
        if (host && v.winner) b += `<button class="btn primary" onclick="Versus.again()">${icon('refresh')}Rematch</button>`;
        if (host && (v.winner || !mine)) b += `<button class="btn" onclick="Party.act('stop')">${v.winner ? 'Close' : 'End this game'}</button>`;
        return `<section class="panel pad vs-card" aria-label="${escapeHtml(g.name)}, one on one">${who(v.a)}<div class="vs-mid"><div class="h2">${escapeHtml(g.name)}</div><p class="muted" role="status">${escapeHtml(say)}</p><div class="row wrap">${b}</div></div>${who(v.b)}</section>`;
      }
    };
    Party.listeners.push(() => Versus.changed());
