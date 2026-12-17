
    /* =========================================================
       5e. OFF THE RADAR: name something right that nobody else would think of
    ========================================================= */
    const RADAR_TIERS = [
      { name: 'Common', pts: 10, color: '#94a3b8', emoji: '🟦' },
      { name: 'Familiar', pts: 30, color: '#34d399', emoji: '🟩' },
      { name: 'Rare', pts: 60, color: '#fbbf24', emoji: '🟨' },
      { name: 'Obscure', pts: 85, color: '#fb923c', emoji: '🟧' },
      { name: 'Off the radar', pts: 100, color: '#f472b6', emoji: '🟥' }
    ];
    const RADAR_ROUND = 7, RADAR_SECONDS = 30;
    const radarNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ').replace(/^(the|a|an) /, '').replace(/[^a-z0-9+#]+/g, ' ').trim();
    function radarIndex(p) {
      if (p._idx) return p._idx;
      const list = [];
      p.t.forEach((tier, ti) => tier.split('|').forEach(item => {
        const names = item.split('/');
        names.forEach(n => list.push({ key: radarNorm(n), name: names[0], tier: ti }));
      }));
      return (p._idx = list);
    }
    function radarDist(a, b) { // optimal string alignment distance
      const m = a.length, n = b.length;
      if (Math.abs(m - n) > 2) return 9;
      const d = Array.from({ length: m + 1 }, (_, i) => [i]);
      for (let j = 1; j <= n; j++) d[0][j] = j;
      for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
      return d[m][n];
    }
    function radarMatch(p, raw) {
      const key = radarNorm(raw);
      if (!key) return { kind: 'empty' };
      const idx = radarIndex(p);
      const variants = [...new Set([key, key.replace(/ies$/, 'y'), key.replace(/s$/, ''), key.replace(/es$/, ''), key + 's'])];
      for (const v of variants) { const hit = idx.find(e => e.key === v); if (hit) return { kind: 'ok', hit }; }
      const allowed = key.length <= 4 ? 0 : key.length <= 8 ? 1 : 2;
      if (!allowed) return { kind: 'miss' };
      let best = 9, hits = [];
      for (const e of idx) {
        const d = Math.min(...variants.map(v => radarDist(v, e.key)));
        if (d < best) { best = d; hits = [e]; } else if (d === best && !hits.some(h => h.name === e.name)) hits.push(e);
      }
      if (best > allowed) return { kind: 'miss' };
      const names = [...new Set(hits.map(h => h.name))];
      if (names.length > 1) return { kind: 'ambiguous', names };
      return { kind: 'ok', hit: hits[0], corrected: true };
    }
    // Day number in the player's own time zone, so the daily set changes at their midnight.
    function radarDay(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000) + 1; }
    function radarSeeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    // A new set of 7 every day. Each cycle uses every question once (7 different topics a day),
    // so nothing repeats until the whole bank has been played.
    const radarCycleCache = {};
    function radarCycle(c) {
      if (radarCycleCache[c]) return radarCycleCache[c];
      const r = radarSeeded(9173 + c * 7919);
      const pool = [...Array(RADAR_ALL.length).keys()];
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const days = [], perCycle = Math.floor(pool.length / RADAR_ROUND);
      for (let d = 0; d < perCycle; d++) {
        const set = [], fams = new Set();
        for (let pass = 0; pass < 2 && set.length < RADAR_ROUND; pass++)
          for (let i = 0; i < pool.length && set.length < RADAR_ROUND; i++) {
            const q = pool[i];
            if (q < 0 || (pass === 0 && fams.has(RADAR_ALL[q].fam))) continue;
            set.push(q); fams.add(RADAR_ALL[q].fam); pool[i] = -1;
          }
        days.push(set);
      }
      return (radarCycleCache[c] = days);
    }
    function radarDailySet(day) {
      const perCycle = Math.floor(RADAR_ALL.length / RADAR_ROUND);
      const c = Math.floor((day - 1) / perCycle), slot = (day - 1) % perCycle;
      return radarCycle(c)[slot];
    }

    // Real rarity: what share of today's players gave the same answer (once enough people have played).
    const RADAR_CROWD_MIN = 10;
    let radarCrowd = {};
    async function loadRadarCrowd(day, qs) {
      if (!serverAvailable) return;
      try { const j = await fetchJson('/api/radar/stats?day=' + day + '&qs=' + qs.join(','), 6000); if (j && j.ok) radarCrowd = j.stats || {}; } catch (e) {}
    }
    function crowdTier(q, name) {
      const st = radarCrowd[q];
      if (!st || st.total < RADAR_CROWD_MIN) return null;
      const pct = ((st.counts[name] || 0) + 1) / (st.total + 1) * 100;
      const tier = pct > 25 ? 0 : pct > 10 ? 1 : pct > 4 ? 2 : pct > 1 ? 3 : 4;
      return { tier, pct, total: st.total };
    }
    function sendRadarAnswer(q, name) {
      if (!serverAvailable) return;
      fetch('/api/radar/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ day: radarDay(), q, answer: name, device: Auth.device() }) }).catch(() => {});
    }
    const pctText = p => p < 1 ? 'under 1%' : Math.round(p) + '%';

    const Radar = {
      mode: 'daily', set: [], i: 0, results: [], timer: null, left: RADAR_SECONDS, locked: false, used: new Set(),
      state() { return store.json('nx_radar_daily', null); },
      save() {
        if (this.mode !== 'daily') return;
        store.setJson('nx_radar_daily', { day: radarDay(), v: RADAR_VERSION, set: this.set, i: this.i, results: this.results, done: this.i >= RADAR_ROUND });
      },
      setMode(m) {
        this.stopTimer();
        this.mode = m;
        document.querySelectorAll('#radar-seg button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
        if (m === 'daily') this.loadDaily(); else this.newUnlimited();
      },
      loadDaily() {
        const day = radarDay(), s = this.state();
        if (s && s.day === day && s.v === RADAR_VERSION) { this.set = s.set; this.i = s.i; this.results = s.results || []; }
        else { this.set = radarDailySet(day); this.i = 0; this.results = []; }
        if (this.i >= RADAR_ROUND) this.showEnd();
        else if (this.i === 0 && !this.results.length) this.showIntro();
        else this.ask();
      },
      newUnlimited() {
        const pool = [...Array(RADAR_ALL.length).keys()].filter(i => !this.used.has(i));
        if (pool.length < RADAR_ROUND) this.used.clear();
        const p2 = [...Array(RADAR_ALL.length).keys()].filter(i => !this.used.has(i));
        for (let i = p2.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p2[i], p2[j]] = [p2[j], p2[i]]; }
        this.set = p2.slice(0, RADAR_ROUND); this.set.forEach(i => this.used.add(i));
        this.i = 0; this.results = [];
        this.showIntro();
      },
      showIntro() {
        const daily = this.mode === 'daily';
        $('radar-stage').innerHTML = `<div class="radar-intro">
          <div class="radar-scope big">${radarScopeSvg([])}</div>
          <div class="h2" style="font-size:24px">${daily ? 'Today’s scan · #' + radarDay() : 'Unlimited scan'}</div>
          <p class="muted" style="max-width:440px">${RADAR_ROUND} questions, ${RADAR_SECONDS} seconds each. Any right answer scores, but the fewer people who'd think of it, the more points you get. Go for the answers nobody else says.</p>
          <div class="radar-legend">${RADAR_TIERS.map(t => `<span><i style="background:${t.color}"></i>${t.name} <b>${t.pts}</b></span>`).join('')}</div>
          <button class="btn primary lg" onclick="Radar.ask()">${icon('play')}Start${daily ? ' today’s scan' : ''}</button>
        </div>`;
      },
      ask() {
        this.stopTimer();
        if (this.i >= RADAR_ROUND) { this.showEnd(); return; }
        if (this.mode === 'daily') loadRadarCrowd(radarDay(), this.set);
        const p = RADAR_ALL[this.set[this.i]];
        this.locked = false; this.left = RADAR_SECONDS;
        $('radar-stage').innerHTML = `<div class="radar-q">
          <div class="radar-top"><span class="badge">Question ${this.i + 1} / ${RADAR_ROUND}</span><span class="badge accent">Score <b class="mono" id="radar-score">${this.total()}</b></span></div>
          <div class="radar-timer"><div id="radar-timer-bar"></div></div>
          <div class="radar-prompt">${escapeHtml(p.q)}</div>
          <form class="radar-form" onsubmit="event.preventDefault(); Radar.submit()">
            <input id="radar-input" class="field lg" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type an answer nobody else would say…">
            <button class="btn primary lg" type="submit">Lock in</button>
          </form>
          <div class="radar-feedback" id="radar-feedback"><span class="mono" id="radar-secs">${RADAR_SECONDS}s</span> · Wrong answers don't count against you. Keep trying until the time runs out.</div>
          <div class="radar-scope">${radarScopeSvg(this.results)}</div>
        </div>`;
        setTimeout(() => $('radar-input')?.focus(), 50);
        const start = performance.now();
        this.timer = setInterval(() => {
          this.left = Math.max(0, RADAR_SECONDS - (performance.now() - start) / 1000);
          const bar = $('radar-timer-bar'); if (bar) { bar.style.width = (this.left / RADAR_SECONDS * 100) + '%'; bar.classList.toggle('low', this.left < 6); }
          const s = $('radar-secs'); if (s) s.textContent = Math.ceil(this.left) + 's';
          if (this.left <= 0) this.timeUp();
        }, 100);
      },
      stopTimer() { clearInterval(this.timer); this.timer = null; },
      submit() {
        if (this.locked) return;
        const input = $('radar-input'); if (!input) return;
        const p = RADAR_ALL[this.set[this.i]];
        const m = radarMatch(p, input.value);
        const fb = $('radar-feedback');
        if (m.kind === 'empty') return;
        if (m.kind === 'miss' || m.kind === 'ambiguous') {
          fb.innerHTML = m.kind === 'miss' ? `<b style="color:var(--bad)">“${escapeHtml(input.value.trim())}”</b> isn't on the list. Try another.` : `Did you mean ${m.names.map(n => '<b>' + escapeHtml(n) + '</b>').join(' or ')}? Type it more fully.`;
          input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
          input.select();
          playTone(180, 'square', 0.08, 0.04);
          return;
        }
        const crowd = this.mode === 'daily' ? crowdTier(this.set[this.i], m.hit.name) : null;
        const tier = crowd ? crowd.tier : m.hit.tier;
        if (this.mode === 'daily') sendRadarAnswer(this.set[this.i], m.hit.name);
        this.lock({ answer: m.hit.name, tier, pts: RADAR_TIERS[tier].pts, corrected: !!m.corrected, pct: crowd ? crowd.pct : null, players: crowd ? crowd.total : 0 });
      },
      timeUp() { if (!this.locked) this.lock({ answer: '', tier: -1, pts: 0 }); },
      lock(res) {
        this.locked = true; this.stopTimer();
        res.q = this.set[this.i];
        this.results.push(res);
        this.i++;
        this.save();
        const p = RADAR_ALL[res.q];
        const t = RADAR_TIERS[res.tier];
        if (res.tier >= 0) [523, 659, 784, 988, 1175].slice(0, res.tier + 1).forEach((f, k) => setTimeout(() => playTone(f, 'sine', 0.1, 0.05), k * 70));
        else playTone(150, 'sawtooth', 0.25, 0.05);
        const rarest = p.t[4].split('|').concat(p.t[3].split('|')).map(x => x.split('/')[0]).filter(x => x !== res.answer);
        const pick = []; while (pick.length < 4 && rarest.length) pick.push(rarest.splice(Math.floor(Math.random() * Math.min(rarest.length, 12)), 1)[0]);
        $('radar-stage').innerHTML = `<div class="radar-q">
          <div class="radar-top"><span class="badge">Question ${this.i} / ${RADAR_ROUND}</span><span class="badge accent">Score <b class="mono">${this.total()}</b></span></div>
          <div class="radar-prompt small">${escapeHtml(p.q)}</div>
          <div class="radar-result" style="--tc:${t ? t.color : 'var(--bad)'}">
            ${res.tier >= 0 ? `<div class="radar-answer">${escapeHtml(res.answer)}</div><div class="radar-tier">${t.name} <b>+${t.pts}</b></div>${res.pct != null ? `<div class="radar-pct">${pctText(res.pct)} of ${res.players} players said this</div>` : this.mode === 'daily' ? '<div class="muted" style="font-size:12px">Not enough players yet today, so rarity is estimated</div>' : ''}${res.corrected ? '<div class="muted" style="font-size:12px">Spelling auto-corrected</div>' : ''}` : `<div class="radar-answer">Time's up</div><div class="radar-tier">No answer <b>+0</b></div>`}
          </div>
          <div class="radar-scope">${radarScopeSvg(this.results, true)}</div>
          <div class="radar-rare"><span class="eyebrow">Answers almost nobody gives</span><div>${pick.map(x => `<span class="chip">${escapeHtml(x)}</span>`).join('')}</div></div>
          <button class="btn primary lg" id="radar-next" onclick="Radar.ask()">${this.i >= RADAR_ROUND ? 'See results' : 'Next question'} ${icon('arrow')}</button>
        </div>`;
        setTimeout(() => $('radar-next')?.focus(), 60);
      },
      total() { return this.results.reduce((a, r) => a + r.pts, 0); },
      shareText() {
        const head = this.mode === 'daily' ? `Off the Radar #${radarDay()}` : 'Off the Radar (unlimited)';
        return `${head} · ${this.total()}/${RADAR_ROUND * 100}\n${this.results.map(r => r.tier >= 0 ? RADAR_TIERS[r.tier].emoji : '⬛').join('')}`;
      },
      showEnd() {
        this.stopTimer();
        const total = this.total();
        const daily = this.mode === 'daily';
        if (daily && this.results.length >= RADAR_ROUND) markDaily('radar', total);
        let stats = store.json('nx_radar_stats', { played: 0, best: 0, streak: 0, maxStreak: 0, lastDay: 0, bestUnlimited: 0 });
        if (daily && stats.lastDay !== radarDay()) {
          stats.played++;
          stats.streak = stats.lastDay === radarDay() - 1 ? stats.streak + 1 : 1;
          stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
          stats.best = Math.max(stats.best, total);
          stats.lastDay = radarDay();
          store.setJson('nx_radar_stats', stats);
        }
        if (!daily && total > (stats.bestUnlimited || 0)) { stats.bestUnlimited = total; store.setJson('nx_radar_stats', stats); }
        const rank = total >= 600 ? 'Ghost signal' : total >= 450 ? 'Deep space' : total >= 300 ? 'Long range' : total >= 150 ? 'On the edge' : 'Right on the radar';
        $('radar-stage').innerHTML = `<div class="radar-end">
          <div class="radar-scope big">${radarScopeSvg(this.results, true)}</div>
          <div class="eyebrow">${daily ? 'Today’s scan · #' + radarDay() : 'Unlimited scan'}</div>
          <div class="radar-total">${total}<span>/${RADAR_ROUND * 100}</span></div>
          <div class="h2">${rank}</div>
          <div class="radar-share mono">${this.results.map(r => r.tier >= 0 ? RADAR_TIERS[r.tier].emoji : '⬛').join(' ')}</div>
          <div class="radar-recap">${this.results.map(r => { const t = RADAR_TIERS[r.tier]; return `<div class="rr"><span class="q">${escapeHtml(RADAR_ALL[r.q].q.replace(/^Name /, ''))}</span><span class="a">${r.tier >= 0 ? escapeHtml(r.answer) : '—'}</span><span class="t" style="color:${t ? t.color : 'var(--faint)'}">${t ? t.name : 'No answer'}${r.pct != null ? ' · ' + pctText(r.pct) : ''}</span><b class="mono">${r.pts}</b></div>`; }).join('')}</div>
          <div class="row wrap" style="justify-content:center">
            <button class="btn" onclick="copyText(Radar.shareText(), 'Result copied')">${icon('copy')}Copy result</button>
            ${daily ? `<button class="btn" onclick="switchMainTab('profile');loadLeaderboard('radar')">${icon('trophy')}Today’s leaderboard</button><button class="btn primary" onclick="Radar.setMode('unlimited')">${icon('refresh')}Play unlimited</button>` : `<button class="btn primary" onclick="Radar.newUnlimited()">${icon('refresh')}New scan</button>`}
          </div>
          ${daily ? `<div class="muted" style="font-size:12.5px">New questions in <b class="mono" id="radar-next-in"></b> · Streak <b>${stats.streak}</b> · Best <b>${stats.best}</b></div>` : `<div class="muted" style="font-size:12.5px">Best unlimited score <b>${stats.bestUnlimited || total}</b></div>`}
        </div>`;
        this.tickCountdown();
      },
      tickCountdown() {
        clearTimeout(this.cdTimer);
        const el = $('radar-next-in'); if (!el) return;
        const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const s = Math.max(0, Math.floor((next - now) / 1000));
        el.textContent = `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`;
        if (s === 0 && this.mode === 'daily') { this.loadDaily(); return; }
        this.cdTimer = setTimeout(() => this.tickCountdown(), 30000);
      }
    };
    function radarScopeSvg(results, sweep = true) {
      // Each answer becomes a blip: the rarer it is, the further out from the centre it lands.
      const blips = results.map((r, k) => {
        if (r.tier < 0) return '';
        const ang = (k / RADAR_ROUND) * Math.PI * 2 - Math.PI / 2 + 0.3;
        const rad = 14 + r.tier * 18 + (r.tier === 4 ? 6 : 0);
        const x = 100 + Math.cos(ang) * rad, y = 100 + Math.sin(ang) * rad;
        const c = RADAR_TIERS[r.tier].color;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${c}" class="blip" style="animation-delay:${k * 0.08}s"><title>${escapeHtml(r.answer)}</title></circle>`;
      }).join('');
      return `<svg viewBox="0 0 200 200" aria-hidden="true">
        <defs><linearGradient id="sweepg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--accent)" stop-opacity="0"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".45"/></linearGradient></defs>
        ${[1, 2, 3, 4].map(i => `<circle cx="100" cy="100" r="${i * 22}" fill="none" stroke="rgba(255,255,255,${0.05 + i * 0.02})" stroke-width="1"/>`).join('')}
        <line x1="100" y1="10" x2="100" y2="190" stroke="rgba(255,255,255,.06)"/><line x1="10" y1="100" x2="190" y2="100" stroke="rgba(255,255,255,.06)"/>
        ${sweep ? '<g class="sweep"><path d="M100 100 L100 12 A88 88 0 0 1 162 38 Z" fill="url(#sweepg)"/></g>' : ''}
        <circle cx="100" cy="100" r="3" fill="var(--accent)"/>
        ${blips}
      </svg>`;
    }
    let radarStarted = false;
    function onRadarTab() { if (!radarStarted) { radarStarted = true; Radar.setMode('daily'); } }
