
    /* =========================================================
       6b. FLAG GAME: six tiles hide a flag; every wrong guess uncovers one more
    ========================================================= */
    const FLAG_CODES = {"8":"al","40":"at","112":"by","56":"be","70":"ba","100":"bg","191":"hr","196":"cy","203":"cz","208":"dk","233":"ee","246":"fi","250":"fr","276":"de","300":"gr","348":"hu","352":"is","372":"ie","380":"it","428":"lv","440":"lt","442":"lu","498":"md","499":"me","528":"nl","807":"mk","578":"no","616":"pl","620":"pt","642":"ro","643":"ru","688":"rs","703":"sk","705":"si","724":"es","752":"se","756":"ch","804":"ua","826":"gb","20":"ad","438":"li","470":"mt","492":"mc","674":"sm","336":"va","4":"af","51":"am","31":"az","50":"bd","64":"bt","96":"bn","116":"kh","156":"cn","268":"ge","356":"in","360":"id","364":"ir","368":"iq","376":"il","392":"jp","400":"jo","398":"kz","414":"kw","417":"kg","418":"la","422":"lb","458":"my","496":"mn","104":"mm","524":"np","408":"kp","512":"om","586":"pk","275":"ps","608":"ph","634":"qa","682":"sa","410":"kr","144":"lk","760":"sy","762":"tj","764":"th","626":"tl","792":"tr","795":"tm","784":"ae","860":"uz","704":"vn","887":"ye","48":"bh","462":"mv","702":"sg","12":"dz","24":"ao","204":"bj","72":"bw","854":"bf","108":"bi","120":"cm","140":"cf","148":"td","178":"cg","180":"cd","384":"ci","262":"dj","818":"eg","226":"gq","232":"er","748":"sz","231":"et","266":"ga","270":"gm","288":"gh","324":"gn","624":"gw","404":"ke","426":"ls","430":"lr","434":"ly","450":"mg","454":"mw","466":"ml","478":"mr","504":"ma","508":"mz","516":"na","562":"ne","566":"ng","646":"rw","686":"sn","694":"sl","706":"so","710":"za","728":"ss","729":"sd","834":"tz","768":"tg","788":"tn","800":"ug","894":"zm","716":"zw","132":"cv","174":"km","480":"mu","678":"st","690":"sc","84":"bz","124":"ca","188":"cr","192":"cu","214":"do","222":"sv","320":"gt","332":"ht","340":"hn","388":"jm","484":"mx","558":"ni","591":"pa","840":"us","28":"ag","44":"bs","52":"bb","212":"dm","308":"gd","659":"kn","662":"lc","670":"vc","780":"tt","32":"ar","68":"bo","76":"br","152":"cl","170":"co","218":"ec","328":"gy","600":"py","604":"pe","740":"sr","858":"uy","862":"ve","36":"au","242":"fj","554":"nz","598":"pg","90":"sb","548":"vu","296":"ki","584":"mh","583":"fm","520":"nr","585":"pw","882":"ws","776":"to","798":"tv"};
    const FLAG_REGIONS = [['all', 'Whole world'], ['Europe', 'Europe'], ['Asia', 'Asia'], ['Africa', 'Africa'], ['Americas', 'Americas'], ['Oceania', 'Oceania']];
    function flagUrl(code, fallback) {
      if (!fallback && serverAvailable) return '/flags/' + code + '.svg';
      return fallback === 2 ? 'https://flagcdn.com/w640/' + code + '.png' : 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.8.0/flags/4x3/' + code + '.svg';
    }
    function dailyFlagCountry() {
      const order = COUNTRY_DB.map((c, i) => i);
      // walk a fixed shuffle so no flag repeats until all have been used
      const cycle = Math.floor((radarDay() - 1) / order.length), slot = (radarDay() - 1) % order.length;
      const rr = radarSeeded(9001 + cycle);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      return COUNTRY_DB[order[slot]];
    }
    const Flags = {
      region: store.get('gm_flag_region', 'all'), current: null, order: [], revealed: 0, guesses: [], done: false, deck: [],
      stats: store.json('gm_flag_stats', { played: 0, correct: 0, streak: 0, best: 0, points: 0 }),
      regionOf(c) { return /America|Caribbean/.test(c.region) ? 'Americas' : c.region; },
      pool() { return COUNTRY_DB.filter(c => this.region === 'all' || this.regionOf(c) === this.region); },
      setRegion(r) { this.region = r; store.set('gm_flag_region', r); this.deck = []; this.renderChips(); this.next(); },
      renderChips() { $('flag-chips').innerHTML = FLAG_REGIONS.map(([k, l]) => `<button class="chip ${this.region === k ? 'active' : ''}" onclick="Flags.setRegion('${k}')">${l}</button>`).join(''); },
      daily: false,
      startDaily() {
        const fd = store.json('nx_flag_daily', null);
        this.daily = true;
        const c = dailyFlagCountry();
        this.load(c);
        $('flag-mode-label').innerHTML = `<span class="badge accent">Daily flag #${radarDay()}</span><button class="btn ghost sm" onclick="Flags.leaveDaily()">Back to endless</button>`;
        if (fd && fd.day === radarDay() && fd.done) { // already played today: show the result
          this.revealed = fd.squares || 6; this.guesses = fd.guesses || []; this.done = true;
          $('flag-input').disabled = true;
          $('flag-feedback').innerHTML = fd.won ? `<span class="flag-answer ok">✓ ${escapeHtml(c.name)}</span> <span class="muted">· come back tomorrow for a new flag</span>` : `<span class="flag-answer">It was ${escapeHtml(c.name)}</span> <span class="muted">· new flag tomorrow</span>`;
          $('flag-next').classList.add('hidden'); $('flag-skip').classList.add('hidden');
          this.renderTiles(); this.renderGuesses();
        }
      },
      leaveDaily() { this.daily = false; $('flag-mode-label').innerHTML = ''; $('flag-input').disabled = false; this.next(); },
      next() {
        if (this.daily) { this.leaveDaily(); return; }
        if (!this.deck.length) { this.deck = this.pool().slice(); for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; } }
        let c = this.deck.pop();
        if (this.current && c && c.id === this.current.id && this.deck.length) c = this.deck.pop();
        this.load(c);
      },
      load(c) {
        this.current = c; this.guesses = []; this.done = false;
        this.order = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
        this.revealed = 1;
        const code = FLAG_CODES[c.id];
        const img = $('flag-img');
        img.classList.add('loading');
        img.onload = () => img.classList.remove('loading');
        img.onerror = () => { const n = (+img.dataset.fb || 0) + 1; if (n <= 2) { img.dataset.fb = n; img.src = flagUrl(code, n); } };
        img.dataset.fb = 0;
        img.src = flagUrl(code);
        img.alt = 'Mystery flag';
        $('flag-input').value = ''; $('flag-input').disabled = false;
        $('flag-feedback').innerHTML = '<span class="muted">Which country is this? Each wrong guess uncovers another square.</span>';
        $('flag-next').classList.add('hidden'); $('flag-skip').classList.remove('hidden');
        this.renderTiles(); this.renderGuesses(); this.renderStats();
        setTimeout(() => { if (currentTab === 'world' && worldMode === 'flags') $('flag-input').focus(); }, 50);
      },
      renderTiles() {
        const open = new Set(this.done ? [0, 1, 2, 3, 4, 5] : this.order.slice(0, this.revealed));
        $('flag-tiles').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<div class="ft ${open.has(i) ? 'open' : ''}" style="transition-delay:${this.done ? (i * 40) : 0}ms"><span>${i + 1}</span></div>`).join('');
        $('flag-squares').textContent = `${this.done ? 6 : this.revealed} / 6 squares`;
      },
      renderGuesses() {
        $('flag-guesses').innerHTML = this.guesses.map(g => `<span class="chip bad-chip">✗ ${escapeHtml(g)}</span>`).join('');
      },
      renderStats() {
        const s = this.stats;
        $('flag-stats').innerHTML = `<span class="badge accent">Streak <b class="mono">${s.streak}</b></span><span class="badge">Best <b class="mono">${s.best}</b></span><span class="badge">Points <b class="mono">${s.points}</b></span><span class="badge">${s.played ? Math.round(s.correct / s.played * 100) : 0}% right</span>`;
      },
      match(raw) {
        if (!NAME_INDEX) buildNameIndex();
        const g = normalizeName(raw);
        if (!g) return { kind: 'empty' };
        const hit = NAME_INDEX.find(e => e.name === g);
        if (hit) return { kind: 'ok', country: hit.country };
        const limit = Math.max(1, allowedTypos(g.length));
        const best = new Map();
        for (const e of NAME_INDEX) {
          const dist = editDistance(g, e.name, limit);
          if (dist > limit) continue;
          const cur = best.get(e.country.id);
          if (!cur || dist < cur.dist) best.set(e.country.id, { dist, country: e.country });
        }
        const ranked = [...best.values()].sort((a, b) => a.dist - b.dist);
        if (!ranked.length) return { kind: 'none' };
        const tied = ranked.filter(x => x.dist === ranked[0].dist);
        if (tied.length > 1) return { kind: 'ambiguous', names: tied.map(x => x.country.name) };
        return { kind: 'ok', country: ranked[0].country, fixed: true };
      },
      guess() {
        if (this.done) { this.next(); return; }
        const input = $('flag-input');
        const m = this.match(input.value);
        if (m.kind === 'empty') return;
        const shake = () => { input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); input.select(); };
        if (m.kind === 'none') { $('flag-feedback').innerHTML = `<span style="color:var(--bad)">That isn't a country I know.</span>`; shake(); return; }
        if (m.kind === 'ambiguous') { $('flag-feedback').innerHTML = `Did you mean ${m.names.map(n => '<b>' + escapeHtml(n) + '</b>').join(' or ')}?`; shake(); return; }
        if (this.guesses.includes(m.country.name)) { $('flag-feedback').innerHTML = `You already guessed <b>${escapeHtml(m.country.name)}</b>.`; shake(); return; }
        if (m.country.id === this.current.id) { this.finish(true); return; }
        this.guesses.push(m.country.name);
        input.value = '';
        playTone(200, 'square', 0.08, 0.05);
        if (this.revealed >= 6) { this.finish(false); return; }
        this.revealed++;
        $('flag-feedback').innerHTML = `<span style="color:var(--bad)">Not ${escapeHtml(m.country.name)}.</span> Another square is uncovered.`;
        this.renderTiles(); this.renderGuesses();
      },
      skip() { if (!this.done) this.finish(false, true); },
      finish(won, skipped) {
        this.done = true;
        if (this.daily) {
          store.setJson('nx_flag_daily', { day: radarDay(), done: true, won, squares: this.revealed, name: this.current.name, guesses: this.guesses });
          markDaily('flag', won ? this.revealed : 0);
        }
        const s = this.stats;
        s.played++;
        const pts = won ? 7 - this.revealed : 0;
        if (won) { s.correct++; s.streak++; s.points += pts; s.best = Math.max(s.best, s.streak); if (this.revealed === 1) s.one = (s.one || 0) + 1; }
        else s.streak = 0;
        store.setJson('gm_flag_stats', s);
        if (won) [660, 880, 1100].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12, 0.06), i * 80)); else playTone(160, 'sawtooth', 0.25, 0.05);
        const c = this.current;
        $('flag-feedback').innerHTML = won
          ? `<span class="flag-answer ok">✓ ${escapeHtml(c.name)}</span> <span class="muted">· ${this.revealed === 1 ? 'from just one square!' : 'with ' + this.revealed + ' squares'} · +${pts} points${s.streak > 1 ? ' · streak ' + s.streak : ''}</span>`
          : `<span class="flag-answer">${skipped ? 'Skipped' : 'Out of squares'}: it was ${escapeHtml(c.name)}</span>`;
        $('flag-img').alt = 'Flag of ' + c.name;
        $('flag-input').value = '';
        $('flag-next').classList.remove('hidden'); $('flag-skip').classList.add('hidden');
        if (this.daily) $('flag-next').innerHTML = 'Play endless flags ' + icon('arrow');
        this.renderTiles(); this.renderStats();
        setTimeout(() => $('flag-input').focus(), 30);
      }
    };
    let worldMode = 'map';
    function setWorldMode(mode) {
      worldMode = mode;
      document.querySelectorAll('#world-mode-seg button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
      $('world-map-mode').classList.toggle('hidden', mode !== 'map');
      $('world-flag-mode').classList.toggle('hidden', mode !== 'flags');
      store.set('gm_world_view', mode);
      if (typeof rememberSpot === 'function') rememberSpot();
      if (mode === 'flags') { if (!Flags.current) { Flags.renderChips(); Flags.next(); } else setTimeout(() => $('flag-input').focus(), 30); }
      else if (!worldMapInitialized) initWorldMap();
    }
    function initFlags() {
      const dl = $('flag-names');
      dl.innerHTML = COUNTRY_DB.map(c => c.name).sort().map(n => `<option value="${escapeHtml(n)}">`).join('');
      $('flag-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); Flags.guess(); } });
    }
