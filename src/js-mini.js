
    /* =========================================================
       5f. MORE ARCADE: typing test, word ladder, Four in a Row, Pong
    ========================================================= */
    /* ---------- typing test ---------- */
    const Typing = {
      dur: +store.get('gm_type_dur', '30'), words: [], wi: 0, started: 0, timer: null, done: false,
      correctChars: 0, keys: 0, goodKeys: 0, results: [],
      setDur(d) { this.dur = d; store.set('gm_type_dur', d); document.querySelectorAll('#type-seg button').forEach(b => b.classList.toggle('active', +b.dataset.d === d)); this.reset(); },
      reset() {
        clearInterval(this.timer); this.timer = null;
        this.words = Array.from({ length: 220 }, () => TYPING_WORDS[Math.floor(Math.random() * Math.min(TYPING_WORDS.length, 900))]);
        this.wi = 0; this.started = 0; this.done = false; this.correctChars = 0; this.keys = 0; this.goodKeys = 0; this.results = [];
        $('type-input').value = ''; $('type-input').disabled = false;
        $('type-time').textContent = this.dur + 's'; $('type-wpm').textContent = '0'; $('type-acc').textContent = '100%';
        $('type-result').classList.add('hidden');
        this.render();
      },
      render() {
        const cur = $('type-input').value;
        const html = this.words.slice(0, this.wi + 40).map((w, i) => {
          if (i < this.wi) return `<span class="tw ${this.results[i] ? 'ok' : 'bad'}">${w}</span>`;
          if (i === this.wi) {
            let s = '';
            for (let k = 0; k < Math.max(w.length, cur.length); k++) {
              const ch = w[k], typed = cur[k];
              if (typed === undefined) s += `<span class="${k === cur.length ? 'caret' : ''}">${ch}</span>`;
              else if (ch === undefined) s += `<span class="x extra">${escapeHtml(typed)}</span>`;
              else s += `<span class="${typed === ch ? 'g' : 'x'}">${ch}</span>`;
            }
            if (cur.length >= w.length) s += '<span class="caret"> </span>';
            return `<span class="tw cur">${s}</span>`;
          }
          return `<span class="tw">${w}</span>`;
        }).join(' ');
        const box = $('type-words'); box.innerHTML = html;
        const curEl = box.querySelector('.tw.cur');
        if (curEl) box.scrollTop = Math.max(0, curEl.offsetTop - box.offsetTop - 44);
      },
      onInput(e) {
        if (this.done) return;
        const inp = $('type-input');
        if (!this.started) { this.started = performance.now(); this.timer = setInterval(() => this.tick(), 100); }
        let v = inp.value;
        if (v.includes(' ')) {
          const typed = v.trim(); inp.value = '';
          if (typed.length) { const ok = typed === this.words[this.wi]; this.results[this.wi] = ok; if (ok) this.correctChars += typed.length + 1; this.wi++; }
        }
        this.render();
      },
      onKey(e) {
        if (this.done || e.key.length !== 1 || e.key === ' ') return;
        this.keys++;
        const w = this.words[this.wi], pos = $('type-input').value.length;
        if (w && w[pos] === e.key) this.goodKeys++;
      },
      tick() {
        const el = (performance.now() - this.started) / 1000, left = Math.max(0, this.dur - el);
        $('type-time').textContent = Math.ceil(left) + 's';
        const wpm = Math.round(this.correctChars / 5 / Math.max(el, 4) * 60);
        $('type-wpm').textContent = wpm;
        $('type-acc').textContent = (this.keys ? Math.round(this.goodKeys / this.keys * 100) : 100) + '%';
        if (left <= 0) this.finish();
      },
      finish() {
        clearInterval(this.timer); this.done = true; $('type-input').disabled = true;
        const wpm = Math.round(this.correctChars / 5 / this.dur * 60);
        const acc = this.keys ? Math.round(this.goodKeys / this.keys * 100) : 100;
        const key = 'gm_type_best_' + this.dur, best = +store.get(key, '0');
        const isBest = wpm > best; if (isBest) store.set(key, wpm);
        $('type-result').innerHTML = `<div class="h2">${wpm} WPM</div><div class="muted">${acc}% accuracy · ${this.results.filter(Boolean).length} correct words${isBest ? ' · <b style="color:var(--ok)">new best!</b>' : ' · best ' + best + ' WPM'}</div><button class="btn primary" onclick="Typing.reset();$('type-input').focus()">Try again</button>`;
        $('type-result').classList.remove('hidden');
        refreshArcadeBests();
        playTone(isBest ? 880 : 520, 'sine', 0.2);
      }
    };

    /* ---------- word ladder ---------- */
    const Ladder = {
      daily: true, start: '', end: '', par: 0, steps: [], won: false, hint: 0,
      diff(a, b) { let n = 0, at = -1; for (let i = 0; i < 4; i++) if (a[i] !== b[i]) { n++; at = i; } return { n, at }; },
      path(from, to) {
        const prev = new Map([[from, null]]), q = [from];
        while (q.length) { const w = q.shift(); if (w === to) { const p = []; let x = to; while (x) { p.unshift(x); x = prev.get(x); } return p; }
          for (let i = 0; i < 4; i++) for (let c = 97; c < 123; c++) { const n = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1); if (n !== w && LADDER_COMMON.has(n) && !prev.has(n)) { prev.set(n, w); q.push(n); } } }
        return null;
      },
      load(daily) {
        this.daily = daily;
        let p;
        if (daily) p = LADDER_PAIRS[(radarDay() * 13 + 5) % LADDER_PAIRS.length];
        else p = LADDER_PAIRS[Math.floor(Math.random() * LADDER_PAIRS.length)];
        this.start = p.slice(0, 4); this.end = p.slice(4, 8); this.par = +p.slice(8);
        this.steps = [this.start]; this.won = false; this.hint = 0;
        document.querySelectorAll('#ladder-seg button').forEach(b => b.classList.toggle('active', (b.dataset.m === 'daily') === daily));
        const saved = store.json('nx_ladder_daily', null);
        if (daily && saved && saved.day === radarDay()) { this.steps = saved.steps; this.won = saved.won; }
        this.render(); $('ladder-input').value = '';
        $('ladder-msg').textContent = daily ? `Daily ladder #${radarDay()}: change one letter at a time to turn ${this.start.toUpperCase()} into ${this.end.toUpperCase()}.` : `Change one letter at a time to turn ${this.start.toUpperCase()} into ${this.end.toUpperCase()}.`;
      },
      save() { if (this.daily) store.setJson('nx_ladder_daily', { day: radarDay(), steps: this.steps, won: this.won }); },
      tiles(w, changedAt, cls) { return `<div class="lad-row ${cls || ''}">${[...w].map((ch, i) => `<span class="lad-tile ${i === changedAt ? 'chg' : ''} ${this.end[i] === ch ? 'hit' : ''}">${ch.toUpperCase()}</span>`).join('')}</div>`; },
      render() {
        let html = '';
        this.steps.forEach((w, i) => { const at = i ? this.diff(this.steps[i - 1], w).at : -1; html += this.tiles(w, at, i === 0 ? 'start' : ''); });
        if (!this.won) html += `<div class="lad-gap">${this.par - (this.steps.length - 1) > 0 ? '⋮' : '⋮'}</div>` + this.tiles(this.end, -1, 'end');
        $('ladder-board').innerHTML = html;
        $('ladder-steps').textContent = `${this.steps.length - 1} step${this.steps.length === 2 ? '' : 's'} · par ${this.par}`;
        $('ladder-form').classList.toggle('hidden', this.won);
        $('ladder-win').classList.toggle('hidden', !this.won);
        if (this.won) {
          const n = this.steps.length - 1, d = n - this.par;
          $('ladder-win').innerHTML = `<div class="h2">${d <= 0 ? 'Perfect ladder! 🎉' : 'Solved!'}</div><div class="muted">${n} steps (par ${this.par})${d > 0 ? ', ' + d + ' over par' : ''}.</div>${this.daily ? '<div class="muted" style="font-size:12.5px">A new ladder arrives tomorrow.</div>' : ''}<button class="btn primary" onclick="Ladder.load(false)">${this.daily ? 'Play unlimited' : 'New ladder'}</button>`;
        }
      },
      submit() {
        if (this.won) return;
        const inp = $('ladder-input'); const w = inp.value.trim().toLowerCase();
        const last = this.steps[this.steps.length - 1];
        const bad = msg => { $('ladder-msg').innerHTML = `<span style="color:var(--bad)">${msg}</span>`; inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); inp.select(); };
        if (!/^[a-z]{4}$/.test(w)) return bad('Use a 4-letter word.');
        if (this.diff(last, w).n !== 1) return bad(`Change exactly one letter of ${last.toUpperCase()}.`);
        if (!LADDER_WORDS.has(w) && w !== this.end) return bad(`${w.toUpperCase()} isn't in the word list.`);
        if (this.steps.includes(w)) return bad(`You've already used ${w.toUpperCase()}.`);
        this.steps.push(w); inp.value = ''; this.hint = 0;
        playTone(520 + this.steps.length * 30, 'triangle', 0.08);
        if (w === this.end) {
          this.won = true; [660, 880, 1100].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12), i * 90));
          const st = store.json('gm_ladder_stats', { solved: 0, par: 0 }); st.solved++; if (this.steps.length - 1 <= this.par) st.par++; store.setJson('gm_ladder_stats', st);
        }
        $('ladder-msg').textContent = this.won ? '' : `${this.end.toUpperCase()} is ${this.diff(w, this.end).n} letter${this.diff(w, this.end).n === 1 ? '' : 's'} away.`;
        this.save(); this.render();
      },
      undo() { if (this.won || this.steps.length < 2) return; this.steps.pop(); this.save(); this.render(); $('ladder-msg').textContent = 'Step undone.'; },
      giveHint() {
        if (this.won) return;
        const last = this.steps[this.steps.length - 1];
        const p = this.path(last, this.end);
        if (!p) { $('ladder-msg').textContent = 'No path from here with common words. Try undoing a step.'; return; }
        const next = p[1], at = this.diff(last, next).at;
        this.hint++;
        $('ladder-msg').innerHTML = this.hint === 1 ? `Hint: change the <b>${['1st', '2nd', '3rd', '4th'][at]}</b> letter. (${p.length - 1} steps left from here)` : `Hint: try <b>${next.toUpperCase()}</b>.`;
      }
    };

    /* ---------- four in a row ---------- */
    const Four = {
      COLS: 7, ROWS: 6, grid: [], turn: 1, mode: 'bot', level: 2, over: false, score: { 1: 0, 2: 0, d: 0 }, busy: false, winLine: null,
      net: null, starter: 1,
      reset(fromNet) {
        if (this.mode === 'net' && !fromNet && this.net && this.net.code) { this.starter = 3 - this.starter; this.net.send({ t: 'reset', starter: this.starter, score: this.score }); }
        this.grid = Array.from({ length: this.ROWS }, () => Array(this.COLS).fill(0)); this.turn = this.mode === 'net' ? this.starter : 1; this.over = false; this.winLine = null; this.busy = false; this.render(); this.status();
      },
      setMode(m) {
        this.mode = m; document.querySelectorAll('#four-seg button').forEach(b => b.classList.toggle('active', b.dataset.m === m));
        $('four-level').classList.toggle('hidden', m !== 'bot');
        $('four-net-slot').classList.toggle('hidden', m !== 'net');
        if (m !== 'net' && this.net && this.net.code) this.netLeave();
        this.score = { 1: 0, 2: 0, d: 0 }; this.starter = 1; this.reset(true);
      },
      ensureNet() {
        if (!this.net) this.net = new NetRoom('four', {
          room: () => { netShowRoom('four', this.net); this.status(); },
          msg: m => {
            if (m.t === 'move' && !this.over && this.turn !== this.net.seat + 1) this.move(m.c);
            else if (m.t === 'reset') { this.starter = m.starter; this.reset(true); }
          },
          // the whole game so far, sent on every connection: play it back
          init: d => {
            this.score = { 1: 0, 2: 0, d: 0 }; this.starter = 1; this.reset(true);
            for (const { data: m } of d.history) {
              if (m.t === 'reset') { this.starter = m.starter === 2 ? 2 : 1; if (m.score) this.score = { 1: +m.score[1] || 0, 2: +m.score[2] || 0, d: +m.score.d || 0 }; this.reset(true); }
              else if (m.t === 'move' && !this.over) this.move(m.c, true);
            }
          }
        });
        return this.net;
      },
      async netCreate() { try { $('four-net-msg').textContent = ''; await this.ensureNet().create(); this.starter = 1; this.reset(true); } catch (e) { $('four-net-msg').textContent = e.message; } },
      async netJoin() { const c = $('four-net-code').value.trim().toUpperCase(); if (!/^[A-Z2-9]{5}$/.test(c)) { $('four-net-msg').textContent = 'Enter the 5-letter code.'; return; } try { $('four-net-msg').textContent = ''; await this.ensureNet().join(c); this.starter = 1; this.reset(true); } catch (e) { $('four-net-msg').textContent = e.message; } },
      async netLeave() { if (this.net) { Versus.left('four', this.net.code, this.net.opponent()); await this.net.leave(); } netShowRoom('four', this.ensureNet()); this.status(); },
      drop(g, c, p) { for (let r = this.ROWS - 1; r >= 0; r--) if (!g[r][c]) { g[r][c] = p; return r; } return -1; },
      winner(g) {
        const D = [[0, 1], [1, 0], [1, 1], [1, -1]];
        for (let r = 0; r < this.ROWS; r++) for (let c = 0; c < this.COLS; c++) { const p = g[r][c]; if (!p) continue;
          for (const [dr, dc] of D) { const cells = [[r, c]]; for (let k = 1; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= this.ROWS || cc < 0 || cc >= this.COLS || g[rr][cc] !== p) break; cells.push([rr, cc]); } if (cells.length === 4) return { p, cells }; } }
        return null;
      },
      full(g) { return g[0].every(Boolean); },
      play(c) {
        if (this.over || this.busy) return;
        if (this.mode === 'bot' && this.turn === 2) return;
        if (this.grid[0][c]) return;
        if (this.mode === 'net') {
          if (!this.net || !this.net.connected()) { showToast('Create or join a room first, then wait for your friend.'); return; }
          if (this.turn !== this.net.seat + 1) { showToast("It's your friend's turn."); return; }
          this.move(c); this.net.send({ t: 'move', c }); return;
        }
        this.move(c);
        if (!this.over && this.mode === 'bot' && this.turn === 2) { this.busy = true; this.status(); setTimeout(() => { this.busy = false; this.move(this.bestMove()); }, 380); }
      },
      move(c, quiet) {
        if (!Number.isInteger(c) || c < 0 || c >= this.COLS) return;
        const r = this.drop(this.grid, c, this.turn);
        if (r < 0) return;
        if (!quiet) playTone(this.turn === 1 ? 420 : 340, 'triangle', 0.07);
        const w = this.winner(this.grid);
        if (w) { this.over = true; this.winLine = w.cells; this.score[w.p]++; if (!quiet) [660, 880].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12), i * 100)); }
        else if (this.full(this.grid)) { this.over = true; this.score.d++; }
        else this.turn = 3 - this.turn;
        this.render(r, c); this.status();
        if (this.over && this.mode === 'net') Versus.ended('four', this.net.code, w ? w.p - 1 : 'draw');
      },
      // bot: alpha-beta search, centre columns first, scoring windows of four
      evalGrid(g) {
        let s = 0;
        const W = (a, b, c2, d) => { const v = [a, b, c2, d]; const n2 = v.filter(x => x === 2).length, n1 = v.filter(x => x === 1).length; if (n2 && n1) return 0; if (n2 === 3) return 6; if (n2 === 2) return 2; if (n1 === 3) return -7; if (n1 === 2) return -2; return 0; };
        for (let r = 0; r < this.ROWS; r++) s += (g[r][3] === 2 ? 3 : g[r][3] === 1 ? -3 : 0);
        for (let r = 0; r < this.ROWS; r++) for (let c = 0; c < this.COLS; c++) {
          if (c + 3 < this.COLS) s += W(g[r][c], g[r][c + 1], g[r][c + 2], g[r][c + 3]);
          if (r + 3 < this.ROWS) s += W(g[r][c], g[r + 1][c], g[r + 2][c], g[r + 3][c]);
          if (r + 3 < this.ROWS && c + 3 < this.COLS) s += W(g[r][c], g[r + 1][c + 1], g[r + 2][c + 2], g[r + 3][c + 3]);
          if (r + 3 < this.ROWS && c - 3 >= 0) s += W(g[r][c], g[r + 1][c - 1], g[r + 2][c - 2], g[r + 3][c - 3]);
        }
        return s;
      },
      search(g, depth, a, b, me) {
        const w = this.winner(g);
        if (w) return w.p === 2 ? 100000 + depth : -100000 - depth;
        if (this.full(g)) return 0;
        if (depth === 0) return this.evalGrid(g);
        const order = [3, 2, 4, 1, 5, 0, 6];
        if (me) { let v = -Infinity; for (const c of order) { if (g[0][c]) continue; const r = this.drop(g, c, 2); v = Math.max(v, this.search(g, depth - 1, a, b, false)); g[r][c] = 0; a = Math.max(a, v); if (a >= b) break; } return v; }
        let v = Infinity; for (const c of order) { if (g[0][c]) continue; const r = this.drop(g, c, 1); v = Math.min(v, this.search(g, depth - 1, a, b, true)); g[r][c] = 0; b = Math.min(b, v); if (a >= b) break; } return v;
      },
      bestMove() {
        const depth = [1, 3, 5, 8][this.level] || 5, g = this.grid.map(r => r.slice());
        const cols = [3, 2, 4, 1, 5, 0, 6].filter(c => !g[0][c]);
        if (this.level === 0 && Math.random() < 0.5) return cols[Math.floor(Math.random() * cols.length)];
        let best = cols[0], bv = -Infinity;
        for (const c of cols) { const r = this.drop(g, c, 2); const v = this.search(g, depth - 1, -Infinity, Infinity, false) + (this.level < 2 ? Math.random() * 6 : 0); g[r][c] = 0; if (v > bv) { bv = v; best = c; } }
        return best;
      },
      status() {
        let names = this.mode === 'bot' ? { 1: 'You', 2: 'Bot' } : { 1: 'Red', 2: 'Yellow' };
        if (this.mode === 'net' && this.net && this.net.room) {
          const pl = this.net.room.players, nm = i => { const p = pl.find(x => x.seat === i); return p ? (i === this.net.seat ? 'You' : escapeHtml(p.name)) : i ? 'Yellow' : 'Red'; };
          names = { 1: nm(0), 2: nm(1) };
          if (!this.net.connected() && !this.over) { $('four-status').innerHTML = `<span class="four-dot p${this.net.seat + 1}"></span>You're ${this.net.seat === 0 ? 'red' : 'yellow'}. ${pl.length < 2 ? 'Waiting for your friend…' : 'Waiting for your friend to reconnect…'}`; $('four-score').innerHTML = `${names[1]} ${this.score[1]} · ${names[2]} ${this.score[2]} · Draws ${this.score.d}`; return; }
        } else if (this.mode === 'net') { $('four-status').textContent = 'Create a room or join one with a code.'; $('four-score').textContent = ''; return; }
        let s;
        if (this.over) { const w = this.winner(this.grid); s = w ? `${names[w.p]} win${names[w.p] === 'You' ? '' : 's'}!` : "It's a draw."; if (this.mode === 'net') s += ' Press New game for a rematch.'; }
        else s = this.busy ? 'Bot is thinking…' : names[this.turn] === 'You' ? 'Your turn' : `${names[this.turn]}'s turn`;
        $('four-status').innerHTML = `<span class="four-dot p${this.over ? 0 : this.turn}"></span>${s}`;
        $('four-score').innerHTML = `${names[1]} ${this.score[1]} · ${names[2]} ${this.score[2]} · Draws ${this.score.d}`;
      },
      render(lr, lc) {
        const win = new Set((this.winLine || []).map(x => x.join()));
        let html = '';
        for (let c = 0; c < this.COLS; c++) {
          html += `<div class="four-col" onclick="Four.play(${c})">`;
          for (let r = 0; r < this.ROWS; r++) {
            const p = this.grid[r][c];
            html += `<div class="four-cell">${p ? `<span class="four-disc p${p} ${win.has(r + ',' + c) ? 'win' : ''} ${r === lr && c === lc ? 'drop' : ''}" style="--fall:${r + 1}"></span>` : ''}</div>`;
          }
          html += '</div>';
        }
        $('four-board').innerHTML = html;
      }
    };

    /* ---------- pong ---------- */
    const Pong = {
      W: 800, H: 480, mode: 'cpu', ball: null, pads: null, score: [0, 0], keys: {}, raf: 0, last: 0, state: 'ready', touch: {}, toWin: 7,
      net: null, remoteY: null, lastSent: 0, target: null,
      setMode(m) {
        this.mode = m; document.querySelectorAll('#pong-seg button').forEach(b => b.classList.toggle('active', b.dataset.m === m));
        $('pong-net-slot').classList.toggle('hidden', m !== 'net');
        if (m !== 'net' && this.net && this.net.code) this.netLeave();
        this.reset();
      },
      mySide() { return this.mode === 'net' && this.net && this.net.seat === 1 ? 1 : 0; },
      isGuest() { return this.mode === 'net' && this.net && this.net.seat === 1; },
      ensureNet() {
        if (!this.net) this.net = new NetRoom('pong', {
          room: () => { netShowRoom('pong', this.net); this.netOverlay(); },
          msg: m => {
            if (m.t === 'p') this.remoteY = m.y;                       // the other player's paddle
            else if (m.t === 's' && this.isGuest()) { this.target = m; if (this.state === 'ready' && !m.over) this.join(m.sc); else if (m.over && this.state !== 'over') { this.score = m.sc; this.finish(); } }     // the host's game state
            else if (m.t === 'start' && this.isGuest()) this.join(m.sc);
            else if (m.t === 'pause') { if (this.state === 'play') { this.state = 'paused'; cancelAnimationFrame(this.raf); this.netOverlay('Paused'); } }
          },
          // back after a refresh (or someone new joined): pick up the score
          init: d => {
            if (this.state === 'play') return;
            const s = d.latest.state && d.latest.state.data, mine = this.score, over = this.state === 'over';
            if (s && !this.isGuest() && mine[0] + mine[1] > s.sc[0] + s.sc[1]) { Object.assign(s, { sc: mine, over }); if (over) this.sendState(performance.now()); } // the host keeps the score: the server missed the last point
            this.reset(); this.target = null;
            if (s && Array.isArray(s.sc)) { this.score = s.sc.map(Number); if (s.over) this.finish(); else this.draw(); }
            this.netOverlay();
          }
        });
        return this.net;
      },
      // the player on the right follows the host's game
      join(sc) { this.score = sc || [0, 0]; this.target = null; this.state = 'play'; $('pong-overlay').classList.add('hidden'); this.loop(); },
      sendState(now) { this.lastSent = now; this.net.send({ t: 's', b: [Math.round(this.ball.x), Math.round(this.ball.y), Math.round(this.ball.vx), Math.round(this.ball.vy)], p: [Math.round(this.pads[0].y), Math.round(this.pads[1].y)], sc: this.score, over: this.state === 'over' }, true); },
      finish() {
        const w = this.score[1] > this.score[0] ? 1 : 0, op = this.net.opponent();
        this.state = 'over'; this.draw();
        $('pong-overlay').classList.remove('hidden');
        $('pong-title').textContent = w === this.net.seat ? 'You win! 🏆' : `${op ? op.name : 'Your friend'} wins`;
        $('pong-sub').textContent = `${this.score[0]} - ${this.score[1]}` + (this.isGuest() ? '' : ' · press Play for a rematch');
        $('pong-overlay').querySelector('button').classList.toggle('hidden', this.isGuest());
        Versus.ended('pong', this.net.code, w);
      },
      netOverlay(title) {
        if (this.mode !== 'net') return;
        const n = this.net, op = n && n.opponent();
        if (n && n.connected() && !title && (this.state === 'play' || this.state === 'over')) return; // nothing changed for the two of you
        if (this.state === 'play' && !title) { this.state = 'paused'; cancelAnimationFrame(this.raf); }
        $('pong-overlay').classList.remove('hidden');
        $('pong-title').textContent = title || (!n || !n.code ? 'Online Pong' : !n.room ? 'Reconnecting…' : !op ? (n.left ? `${n.left} left` : 'Waiting for your friend…') : !op.connected ? `${op.name} is reconnecting…` : this.score[0] + this.score[1] ? `${op.name} is here` : this.isGuest() ? `Playing ${op.name}` : `${op.name} joined!`);
        $('pong-sub').textContent = !n || !n.code ? 'Create a room and send the code to a friend, or join theirs.' : this.isGuest() ? 'You are the right paddle. The host starts the game.' : 'You are the left paddle. Press Play when you are ready.';
        $('pong-overlay').querySelector('button').classList.toggle('hidden', !!(n && n.code && (this.isGuest() || !n.connected())) || !(n && n.code));
      },
      async netCreate() { try { $('pong-net-msg').textContent = ''; await this.ensureNet().create(); this.reset(); this.netOverlay(); } catch (e) { $('pong-net-msg').textContent = e.message; } },
      async netJoin() { const c = $('pong-net-code').value.trim().toUpperCase(); if (!/^[A-Z2-9]{5}$/.test(c)) { $('pong-net-msg').textContent = 'Enter the 5-letter code.'; return; } try { $('pong-net-msg').textContent = ''; await this.ensureNet().join(c); this.reset(); this.netOverlay(); } catch (e) { $('pong-net-msg').textContent = e.message; } },
      async netLeave() { if (this.net) { Versus.left('pong', this.net.code, this.net.opponent()); await this.net.leave(); } netShowRoom('pong', this.ensureNet()); this.reset(); },
      reset() { this.score = [0, 0]; this.pads = [{ y: this.H / 2 }, { y: this.H / 2 }]; this.state = 'ready'; this.serve(1); this.draw(); $('pong-overlay').classList.remove('hidden'); $('pong-title').textContent = this.mode === 'cpu' ? 'You vs CPU' : 'Player 1 vs Player 2'; $('pong-sub').textContent = this.mode === 'cpu' ? 'Move with W/S, the arrow keys, or by dragging. First to 7.' : 'Left: W and S · Right: ↑ and ↓ · Or drag on your half of the table. First to 7.'; },
      serve(dir) { const a = (Math.random() * 0.6 - 0.3); this.ball = { x: this.W / 2, y: this.H / 2, vx: Math.cos(a) * 340 * dir, vy: Math.sin(a) * 340, r: 8 }; },
      start() {
        if (this.mode === 'net') {
          if (!this.net || !this.net.code) { showToast('Create or join a room first.'); return; }
          if (this.isGuest()) return;
          if (!this.net.connected()) { showToast('Wait for your friend to join.'); return; }
          if (this.state === 'over') { this.score = [0, 0]; this.serve(1); }
          this.net.send({ t: 'start', sc: this.score });
        } else if (this.state === 'over') this.reset();
        this.state = 'play'; $('pong-overlay').classList.add('hidden'); this.loop();
      },
      loop() {
        cancelAnimationFrame(this.raf); this.last = performance.now();
        const step = now => {
          const dt = Math.min(0.033, (now - this.last) / 1000); this.last = now;
          if (currentTab !== 'arcade' || currentArcadeGame !== 'pong' || document.hidden) { this.pause(); return; }
          this.update(dt); this.draw();
          if (this.state === 'play') this.raf = requestAnimationFrame(step);
        };
        this.raf = requestAnimationFrame(step);
      },
      pause() {
        if (this.state === 'play') {
          this.state = 'paused';
          if (this.mode === 'net') { if (this.net) this.net.send({ t: 'pause' }); this.netOverlay('Paused'); }
          else { $('pong-overlay').classList.remove('hidden'); $('pong-title').textContent = 'Paused'; $('pong-sub').textContent = `${this.score[0]} - ${this.score[1]}`; }
        }
        cancelAnimationFrame(this.raf);
      },
      update(dt) {
        const sp = 460, PH = 86, half = PH / 2, k = this.keys;
        const move = (i, dir) => { this.pads[i].y = Math.max(half, Math.min(this.H - half, this.pads[i].y + dir * sp * dt)); };
        if (this.mode === 'net') {
          const me = this.mySide(), other = 1 - me;
          if (k.w || k.arrowup) move(me, -1); if (k.s || k.arrowdown) move(me, 1);
          if (this.touch[me] != null) this.pads[me].y += (Math.max(half, Math.min(this.H - half, this.touch[me])) - this.pads[me].y) * Math.min(1, dt * 18);
          const now = performance.now();
          if (this.isGuest()) {
            if (now - this.lastSent > 45) { this.lastSent = now; this.net.send({ t: 'p', y: Math.round(this.pads[me].y) }, true); }
            const s = this.target; if (!s) return;
            const b = this.ball;
            b.x += b.vx * dt; b.y += b.vy * dt;                         // predict between updates
            b.x += (s.b[0] - b.x) * Math.min(1, dt * 12); b.y += (s.b[1] - b.y) * Math.min(1, dt * 12);
            b.vx = s.b[2]; b.vy = s.b[3];
            this.pads[other].y += (s.p[other] - this.pads[other].y) * Math.min(1, dt * 15);
            this.score = s.sc;
            if (s.over && this.state !== 'over') this.finish();
            return;
          }
          if (this.remoteY != null) this.pads[other].y += (this.remoteY - this.pads[other].y) * Math.min(1, dt * 15);
          if (now - this.lastSent > 45) this.sendState(now);
        } else if (this.mode === 'two') {
          if (k.w) move(0, -1); if (k.s) move(0, 1);
          if (k.arrowup) move(1, -1); if (k.arrowdown) move(1, 1);
        } else {
          if (k.w || k.arrowup) move(0, -1); if (k.s || k.arrowdown) move(0, 1);
          // CPU: follows the ball with a reaction limit so it can be beaten
          const target = this.ball.vx > 0 ? this.ball.y : this.H / 2, d = target - this.pads[1].y;
          this.pads[1].y += Math.max(-1, Math.min(1, d / 30)) * 330 * dt;
          this.pads[1].y = Math.max(half, Math.min(this.H - half, this.pads[1].y));
        }
        for (const i of [0, 1]) if (this.touch[i] != null) this.pads[i].y += (Math.max(half, Math.min(this.H - half, this.touch[i])) - this.pads[i].y) * Math.min(1, dt * 18);
        const b = this.ball;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); playTone(300, 'square', 0.03, 0.03); }
        if (b.y > this.H - b.r) { b.y = this.H - b.r; b.vy = -Math.abs(b.vy); playTone(300, 'square', 0.03, 0.03); }
        const hit = (i, px) => {
          const p = this.pads[i];
          if (Math.abs(b.y - p.y) <= half + b.r) {
            const off = (b.y - p.y) / half, speed = Math.min(900, Math.hypot(b.vx, b.vy) * 1.06), ang = off * 0.95;
            b.vx = Math.cos(ang) * speed * (i === 0 ? 1 : -1); b.vy = Math.sin(ang) * speed; b.x = px;
            playTone(i === 0 ? 520 : 460, 'square', 0.05, 0.05); return true;
          } return false;
        };
        if (b.vx < 0 && b.x - b.r <= 34 && b.x - b.r > 16) hit(0, 34 + b.r);
        if (b.vx > 0 && b.x + b.r >= this.W - 34 && b.x + b.r < this.W - 16) hit(1, this.W - 34 - b.r);
        if (b.x < -20 || b.x > this.W + 20) {
          const scorer = b.x < 0 ? 1 : 0; this.score[scorer]++;
          playTone(scorer === 0 ? 880 : 220, 'sine', 0.15);
          if (this.score[scorer] >= this.toWin) {
            this.state = 'over';
            if (this.mode === 'net') { this.net.send({ t: 's', b: [this.W / 2, this.H / 2, 0, 0], p: [this.pads[0].y, this.pads[1].y], sc: this.score, over: true }, true); this.finish(); refreshArcadeBests(); return; }
            $('pong-overlay').classList.remove('hidden');
            $('pong-title').textContent = this.mode === 'cpu' ? (scorer === 0 ? 'You win! 🏆' : 'The CPU wins') : `Player ${scorer + 1} wins! 🏆`;
            $('pong-sub').textContent = `${this.score[0]} - ${this.score[1]}`;
            if (this.mode === 'cpu' && scorer === 0) store.set('gm_pong_wins', (+store.get('gm_pong_wins', '0')) + 1);
            refreshArcadeBests();
          } else { this.serve(scorer === 0 ? 1 : -1); if (this.mode === 'net') this.sendState(performance.now()); } // the server keeps the score for a refresh
        }
      },
      draw() {
        const c = $('pong-canvas'); if (!c || !c.width) return;
        const g = c.getContext('2d'), s = c.width / this.W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.fillStyle = '#060913'; g.fillRect(0, 0, this.W, this.H);
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.setLineDash([10, 14]); g.lineWidth = 3; g.beginPath(); g.moveTo(this.W / 2, 0); g.lineTo(this.W / 2, this.H); g.stroke(); g.setLineDash([]);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.font = '700 64px "JetBrains Mono", monospace'; g.textAlign = 'center';
        g.fillText(this.score[0], this.W / 2 - 80, 80); g.fillText(this.score[1], this.W / 2 + 80, 80);
        const acc = cssVar('--accent') || '#5eead4', acc2 = cssVar('--accent-2') || '#a78bfa';
        [[0, 18, acc], [1, this.W - 34, acc2]].forEach(([i, x, col]) => { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 16; g.fillRect(x, this.pads[i].y - 43, 16, 86); });
        g.shadowBlur = 18; g.shadowColor = '#fff'; g.fillStyle = '#fff'; g.beginPath(); g.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      },
      resize() { const c = $('pong-canvas'); if (!c || !c.clientWidth) return; const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr); this.draw(); }
    };

    function initMiniGames() {
      const ti = $('type-input');
      ti.addEventListener('input', e => Typing.onInput(e));
      ti.addEventListener('keydown', e => Typing.onKey(e));
      $('type-words').addEventListener('click', () => ti.focus());
      Typing.setDur(Typing.dur);
      $('ladder-form').addEventListener('submit', e => { e.preventDefault(); Ladder.submit(); });
      Ladder.load(true);
      Four.reset();
      const pc = $('pong-canvas');
      const tpos = t => { const r = pc.getBoundingClientRect(); return { side: (t.clientX - r.left) < r.width / 2 ? 0 : 1, y: (t.clientY - r.top) / r.height * Pong.H }; };
      pc.addEventListener('pointerdown', e => { if (Pong.state !== 'play') return; const p = tpos(e); if (Pong.mode === 'cpu') p.side = 0; if (Pong.mode === 'net') p.side = Pong.mySide(); Pong.touch[p.side] = p.y; pc.setPointerCapture(e.pointerId); pc.dataset['side' + e.pointerId] = p.side; });
      pc.addEventListener('pointermove', e => { const s = pc.dataset['side' + e.pointerId]; if (s == null) return; Pong.touch[s] = tpos(e).y; });
      const up = e => { const s = pc.dataset['side' + e.pointerId]; if (s != null) { Pong.touch[s] = null; delete pc.dataset['side' + e.pointerId]; } };
      pc.addEventListener('pointerup', up); pc.addEventListener('pointercancel', up);
      window.addEventListener('keydown', e => {
        if (currentTab !== 'arcade' || currentArcadeGame !== 'pong') return;
        const k = e.key.toLowerCase();
        if (['w', 's', 'arrowup', 'arrowdown'].includes(k)) { Pong.keys[k] = true; e.preventDefault(); }
        if (k === ' ' && Pong.state !== 'play') { e.preventDefault(); Pong.start(); }
        else if (k === ' ' || k === 'p') { e.preventDefault(); Pong.pause(); }
      });
      window.addEventListener('keyup', e => { Pong.keys[e.key.toLowerCase()] = false; });
      Pong.setMode('cpu');
    }
