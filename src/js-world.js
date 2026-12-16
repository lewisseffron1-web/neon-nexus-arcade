
    /* =========================================================
       6. WORLD MAP QUIZ (with typo autocorrect)
    ========================================================= */
    const REGION_COLORS = {
      'Europe': '#60a5fa', 'Asia': '#fb7185', 'Africa': '#fbbf24',
      'North America': '#34d399', 'South America': '#c084fc', 'Oceania': '#22d3ee'
    };
    const REGIONS = Object.keys(REGION_COLORS);

/*@@COUNTRY_DB@@*/

/*@@ATLAS@@*/

    let worldMapInitialized = false;
    let guessedCountryIds = new Set();
    let worldTimerMode = '15min';
    let worldSecondsRemaining = 15 * 60;
    let worldTimerInterval = null;
    let worldQuizEnded = false;
    let worldZoomBehavior = null;
    let autocorrectMode = 'harsh';
    let autocorrectedIds = new Set();

    function normalizeName(str) {
      return String(str).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
        .replace(/&/g, ' and ').replace(/\bst\.?\s/g, 'saint ').replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
    }
    // Every accepted spelling, normalised, pointing at its country.
    let NAME_INDEX = null;
    function buildNameIndex() {
      NAME_INDEX = [];
      COUNTRY_DB.forEach(c => {
        const names = new Set([c.name, ...(c.aliases || [])].map(normalizeName));
        const n = normalizeName(c.name);
        if (n.startsWith('the ')) names.add(n.slice(4));
        else names.add('the ' + n);
        names.forEach(name => NAME_INDEX.push({ name, country: c }));
      });
    }
    // Optimal string alignment distance (Levenshtein + adjacent swaps), with an early exit.
    function editDistance(a, b, max = 9) {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      const d = [];
      for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
      for (let j = 0; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) {
        let rowMin = Infinity;
        for (let j = 1; j <= b.length; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
          d[i][j] = v;
          if (v < rowMin) rowMin = v;
        }
        if (rowMin > max) return max + 1;
      }
      return d[a.length][b.length];
    }
    function allowedTypos(len) {
      if (autocorrectMode === 'off') return 0;
      if (autocorrectMode === 'lenient') return len <= 4 ? 1 : len <= 8 ? 2 : 3;
      // Harsh: short names must be exact, 1 typo for medium names, 2 only for long names.
      return len <= 4 ? 0 : len <= 9 ? 1 : 2;
    }
    function exactMatch(guess) {
      const g = normalizeName(guess);
      if (!g) return null;
      const hit = NAME_INDEX.find(e => e.name === g);
      return hit ? hit.country : null;
    }
    // Returns {country, typed} | {ambiguous:[a,b]} | {already:country} | null
    function fuzzyMatch(guess) {
      const g = normalizeName(guess);
      if (g.length < 3) return null;
      const limit = allowedTypos(g.length);
      if (limit === 0) return null;
      const best = new Map(); // country id -> {dist, country}
      for (const e of NAME_INDEX) {
        if (autocorrectMode === 'harsh' && e.name[0] !== g[0]) continue; // harsh: first letter must be right
        const dist = editDistance(g, e.name, limit);
        if (dist > limit) continue;
        const cur = best.get(e.country.id);
        if (!cur || dist < cur.dist) best.set(e.country.id, { dist, country: e.country });
      }
      const ranked = [...best.values()].sort((a, b) => a.dist - b.dist);
      if (!ranked.length) return null;
      const top = ranked[0];
      // Harsh: if two countries are equally close, refuse to guess for you.
      if (ranked[1] && ranked[1].dist === top.dist && autocorrectMode !== 'lenient') return { ambiguous: [top.country, ranked[1].country] };
      if (ranked[1] && ranked[1].dist === top.dist && autocorrectMode === 'lenient') {
        const fresh = ranked.filter(x => x.dist === top.dist && !guessedCountryIds.has(x.country.id));
        if (fresh.length !== 1) return { ambiguous: [top.country, ranked[1].country] };
        return { country: fresh[0].country, typed: guess };
      }
      if (guessedCountryIds.has(top.country.id)) return { already: top.country };
      return { country: top.country, typed: guess };
    }
    function setAutocorrectMode(mode) {
      autocorrectMode = ['harsh', 'lenient', 'off'].includes(mode) ? mode : 'harsh';
      store.set('gm_autocorrect', autocorrectMode);
      updateAutocorrectLabel();
    }
    function updateAutocorrectLabel() {
      const el = $('ac-mode-label');
      if (el) el.textContent = autocorrectMode === 'off' ? 'off' : autocorrectMode;
    }
    function guessFeedback(html, tone) {
      const box = $('guess-feedback');
      box.innerHTML = html ? `<span class="badge ${tone || ''}" style="max-width:100%"><span class="truncate">${html}</span></span>` : '';
      clearTimeout(guessFeedback.t);
      if (html) guessFeedback.t = setTimeout(() => { box.innerHTML = ''; }, 3200);
    }

    // Stopwatch mode: the clock starts on the first country and records your fastest times.
    const WORLD_SPLITS = [25, 50, 100, 150];
    let worldWatchStart = 0, worldWatchElapsed = 0;
    function fmtClock(sec, tenths) {
      const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` + (tenths ? '.' + Math.floor((sec % 1) * 10) : '');
    }
    function worldWatchSeconds() { return worldWatchStart ? (performance.now() - worldWatchStart) / 1000 : worldWatchElapsed; }
    function startWorldStopwatch() {
      worldWatchStart = performance.now();
      clearInterval(worldTimerInterval);
      worldTimerInterval = setInterval(() => { if (!worldQuizEnded) $('world-timer-display').textContent = fmtClock(worldWatchSeconds(), true); }, 100);
    }
    function stopWorldStopwatch() {
      if (!worldWatchStart) return;
      worldWatchElapsed = worldWatchSeconds(); worldWatchStart = 0;
      clearInterval(worldTimerInterval);
      $('world-timer-display').textContent = fmtClock(worldWatchElapsed, true);
    }
    function checkWorldSplit() {
      if (worldTimerMode !== 'stopwatch' || !worldWatchStart) return;
      const n = guessedCountryIds.size;
      if (!WORLD_SPLITS.includes(n)) return;
      const t = worldWatchSeconds();
      const splits = store.json('gm_world_splits', {});
      const prev = splits[n];
      if (!prev || t < prev) {
        splits[n] = t; store.setJson('gm_world_splits', splits);
        showToast(`${n} countries in ${fmtClock(t, true)}${prev ? ' · new best, ' + fmtClock(prev - t, true) + ' faster' : ' · first record set'}`, 3500);
      } else showToast(`${n} countries in ${fmtClock(t, true)} · best is ${fmtClock(prev, true)}`, 3000);
      renderWorldSplits();
    }
    function renderWorldSplits() {
      const box = $('world-splits'); if (!box) return;
      box.classList.toggle('hidden', worldTimerMode !== 'stopwatch');
      const splits = store.json('gm_world_splits', {}), best = store.get('gm_world_besttime', '');
      box.innerHTML = '<span class="eyebrow">Your best times</span>' + WORLD_SPLITS.concat([COUNTRY_DB.length]).map(n => {
        const v = n === COUNTRY_DB.length ? (best ? +best : 0) : splits[n];
        const done = guessedCountryIds.size >= n;
        return `<span class="split ${done ? 'done' : ''}"><b>${n === COUNTRY_DB.length ? 'All ' + n : n}</b><span class="mono">${v ? fmtClock(v, true) : '--:--'}</span></span>`;
      }).join('');
    }
    function setWorldTimerMode(mode) {
      worldTimerMode = mode;
      $('wt-15min').classList.toggle('active', mode === '15min');
      $('wt-stopwatch').classList.toggle('active', mode === 'stopwatch');
      $('wt-unlimited').classList.toggle('active', mode === 'unlimited');
      store.set('gm_world_mode', mode);
      resetWorldQuiz();
    }
    function startWorldTimer() {
      clearInterval(worldTimerInterval);
      worldWatchStart = 0; worldWatchElapsed = 0;
      $('world-timer-display').classList.remove('bad');
      renderWorldSplits();
      if (worldTimerMode === 'stopwatch') { $('world-timer-display').textContent = '00:00.0'; return; }
      if (worldTimerMode === 'unlimited') { $('world-timer-display').textContent = '∞'; return; }
      worldSecondsRemaining = 15 * 60;
      updateWorldTimerText();
      worldTimerInterval = setInterval(() => {
        if (worldQuizEnded) return;
        worldSecondsRemaining--;
        updateWorldTimerText();
        if (worldSecondsRemaining <= 0) {
          clearInterval(worldTimerInterval);
          playTone(220, 'sawtooth', 0.3);
          finishWorldQuiz(`Time's up! You found ${guessedCountryIds.size} countries.`);
        }
      }, 1000);
    }
    function updateWorldTimerText() {
      const m = Math.floor(worldSecondsRemaining / 60), s = worldSecondsRemaining % 60;
      const el = $('world-timer-display');
      el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      el.classList.toggle('bad', worldSecondsRemaining <= 60);
    }
    function renderRegionGrid() {
      $('region-grid').innerHTML = REGIONS.map(reg => `
        <div class="region"><div class="nm"><i style="background:${REGION_COLORS[reg]}"></i>${reg}</div>
        <div class="ct" id="reg-count-${reg}">0/0</div><div class="bar"><span id="reg-bar-${reg.replace(' ', '-')}" style="width:0;background:${REGION_COLORS[reg]}"></span></div></div>`).join('');
    }
    function updateWorldCounters() {
      $('world-total-count').textContent = COUNTRY_DB.length;
      $('world-found-count').textContent = guessedCountryIds.size;
      const frac = guessedCountryIds.size / COUNTRY_DB.length;
      $('world-ring').setAttribute('stroke-dashoffset', String(97.4 * (1 - frac)));
      REGIONS.forEach(reg => {
        const all = COUNTRY_DB.filter(c => c.region === reg);
        const found = all.filter(c => guessedCountryIds.has(c.id)).length;
        const el = document.getElementById('reg-count-' + reg);
        if (el) el.textContent = `${found}/${all.length}`;
        const bar = document.getElementById('reg-bar-' + reg.replace(' ', '-'));
        if (bar) bar.style.width = (found / all.length * 100) + '%';
      });
      const best = store.get('gm_world_best', ''), bt = store.get('gm_world_besttime', '');
      $('world-best-line').textContent = (best ? 'Record: ' + best + ' / ' + COUNTRY_DB.length : '') + (bt ? ' · Fastest full run: ' + fmtClock(+bt, true) : '');
    }
    function initWorldMap() {
      worldMapInitialized = true;
      buildNameIndex();
      renderRegionGrid();
      updateWorldCounters();
      startWorldTimer();
      try {
        const worldData = WORLD_ATLAS_110M;
        const countriesGeo = topojson.feature(worldData, worldData.objects.countries);
        countriesGeo.features = countriesGeo.features.filter(f => Number(f.id) !== 10);
        const svg = d3.select('#world-map-svg');
        const projection = d3.geoNaturalEarth1().fitExtent([[8, 8], [952, 492]], countriesGeo);
        const pathGen = d3.geoPath().projection(projection);
        const g = svg.append('g').attr('class', 'map-layer');
        g.append('path').datum({ type: 'Sphere' }).attr('class', 'sphere').attr('d', pathGen);
        g.append('path').datum(d3.geoGraticule10()).attr('class', 'graticule').attr('d', pathGen);
        g.selectAll('path.country').data(countriesGeo.features).enter().append('path')
          .attr('class', 'country').attr('id', d => 'country-path-' + Number(d.id)).attr('d', pathGen).attr('fill', '#1c2742');
        COUNTRY_DB.forEach(c => {
          const xy = SMALL_COUNTRY_COORDS[c.id];
          if (!xy || document.getElementById('country-path-' + c.id)) return;
          const [px, py] = projection(xy);
          g.append('circle').attr('class', 'country').attr('id', 'country-path-' + c.id).attr('cx', px).attr('cy', py).attr('r', 3.5).attr('fill', '#1c2742');
        });
        worldZoomBehavior = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [960, 500]])
          .on('zoom', ev => { g.attr('transform', ev.transform); g.selectAll('circle.country').attr('r', 3.5 / Math.sqrt(ev.transform.k)); g.selectAll('.country').style('stroke-width', (0.5 / ev.transform.k) + 'px'); });
        svg.call(worldZoomBehavior);
        // Hover names for countries already found or revealed.
        const tip = $('map-tip');
        svg.on('mousemove', ev => {
          const el = ev.target.closest && ev.target.closest('.country');
          const name = el && el.dataset.name;
          if (!name) { tip.classList.add('hidden'); return; }
          const box = $('world-map-svg').parentElement.getBoundingClientRect();
          tip.textContent = name;
          tip.style.left = (ev.clientX - box.left) + 'px'; tip.style.top = (ev.clientY - box.top) + 'px';
          tip.classList.remove('hidden');
        }).on('mouseleave', () => tip.classList.add('hidden'));
        $('map-loading-msg').classList.add('hidden');
      } catch (err) {
        console.error(err);
        $('map-loading-msg').textContent = 'The map could not be drawn, but guessing still works.';
      }
    }
    function worldZoom(factor) {
      if (!worldZoomBehavior) return;
      const svg = d3.select('#world-map-svg').transition().duration(350);
      if (factor === 0) svg.call(worldZoomBehavior.transform, d3.zoomIdentity);
      else svg.call(worldZoomBehavior.scaleBy, factor);
    }
    function acceptCountry(match, how) {
      if (worldTimerMode === 'stopwatch' && !worldWatchStart && !guessedCountryIds.size) startWorldStopwatch();
      guessedCountryIds.add(match.id);
      if (how === 'fixed') autocorrectedIds.add(match.id);
      $('country-guess-input').value = '';
      highlightCountryOnMap(match, false, how === 'fixed');
      updateWorldCounters();
      playTone(how === 'fixed' ? 560 : 660, 'triangle', 0.12);
      if (how === 'fixed') guessFeedback(`✎ Autocorrected to <b>${escapeHtml(match.name)}</b>`, 'warn');
      else guessFeedback(`✓ ${escapeHtml(match.name)}`, 'ok');
      checkWorldSplit();
      if (guessedCountryIds.size === COUNTRY_DB.length) finishWorldQuiz('Incredible! You named every country on Earth 🌍');
    }
    function finishWorldQuiz(msg) {
      worldQuizEnded = true;
      if (worldTimerMode === 'stopwatch') {
        stopWorldStopwatch();
        if (guessedCountryIds.size === COUNTRY_DB.length) {
          const prev = parseFloat(store.get('gm_world_besttime', '0')) || 0;
          msg += ` Time: ${fmtClock(worldWatchElapsed, true)}.`;
          if (!prev || worldWatchElapsed < prev) { store.set('gm_world_besttime', worldWatchElapsed.toFixed(1)); msg += ' New best time!'; }
          else msg += ` Best: ${fmtClock(prev, true)}.`;
        } else if (worldWatchElapsed) msg += ` Clock stopped at ${fmtClock(worldWatchElapsed, true)}.`;
        renderWorldSplits();
      }
      clearInterval(worldTimerInterval);
      const best = parseInt(store.get('gm_world_best', '0'), 10);
      if (guessedCountryIds.size > best) { store.set('gm_world_best', guessedCountryIds.size); msg += ' New record!'; }
      updateWorldCounters();
      showToast(msg, 4500);
    }
    function initWorldInput() {
      const savedMode = store.get('gm_world_mode', '');
      if (savedMode) { worldTimerMode = savedMode; ['15min', 'stopwatch', 'unlimited'].forEach(m => $('wt-' + m).classList.toggle('active', m === savedMode)); }
      const input = $('country-guess-input');
      input.addEventListener('input', e => {
        if (worldQuizEnded || !NAME_INDEX) return;
        const match = exactMatch(e.target.value);
        if (!match || guessedCountryIds.has(match.id)) return;
        // "Niger" could be the start of "Nigeria", "UK" the start of "Ukraine": wait for Enter.
        const g = normalizeName(e.target.value);
        const longer = NAME_INDEX.some(x => x.country.id !== match.id && !guessedCountryIds.has(x.country.id) && x.name.length > g.length && x.name.startsWith(g));
        if (longer) { guessFeedback(`Press Enter for <b>${escapeHtml(match.name)}</b>`, 'accent'); return; }
        acceptCountry(match, 'exact');
      });
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (worldQuizEnded) { guessFeedback('Quiz over · press Reset', 'warn'); return; }
        if (!NAME_INDEX) buildNameIndex();
        const val = input.value;
        if (!normalizeName(val)) return;
        const exact = exactMatch(val);
        if (exact) {
          if (guessedCountryIds.has(exact.id)) { guessFeedback(`Already found ${escapeHtml(exact.name)}`, 'warn'); input.select(); }
          else acceptCountry(exact, 'exact');
          return;
        }
        const res = fuzzyMatch(val);
        const shake = () => { input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); playTone(180, 'square', 0.08, 0.05); input.select(); };
        if (!res) { guessFeedback(autocorrectMode === 'off' ? 'Not a country (exact spelling needed)' : 'Not close enough to any country', 'bad'); shake(); return; }
        if (res.ambiguous) { guessFeedback(`Too close to call: ${escapeHtml(res.ambiguous[0].name)} or ${escapeHtml(res.ambiguous[1].name)}?`, 'bad'); shake(); return; }
        if (res.already) { guessFeedback(`Already found ${escapeHtml(res.already.name)}`, 'warn'); shake(); return; }
        acceptCountry(res.country, 'fixed');
      });
    }
    function highlightCountryOnMap(country, isMissed, fixed) {
      const el = document.getElementById('country-path-' + country.id);
      const color = REGION_COLORS[country.region] || '#38bdf8';
      if (el) {
        el.setAttribute('fill', color);
        el.setAttribute('fill-opacity', isMissed ? '0.35' : '1');
        el.dataset.name = country.name + (isMissed ? ' (missed)' : '');
      }
      const list = $('guessed-countries-list');
      if (list.querySelector('.muted')) list.innerHTML = '';
      const chip = document.createElement('span');
      chip.className = 'found-chip' + (isMissed ? ' missed' : '');
      chip.style.backgroundColor = color;
      chip.innerHTML = escapeHtml(country.name) + (fixed ? ' <span class="fix" title="Autocorrected">✎</span>' : '');
      list.prepend(chip);
    }
    function revealMissingCountries() {
      if (worldQuizEnded && guessedCountryIds.size === COUNTRY_DB.length) return;
      COUNTRY_DB.forEach(c => { if (!guessedCountryIds.has(c.id)) highlightCountryOnMap(c, true); });
      if (!worldQuizEnded) finishWorldQuiz(`Final score: ${guessedCountryIds.size}/${COUNTRY_DB.length}`);
    }
    function resetWorldQuiz() {
      guessedCountryIds.clear(); autocorrectedIds.clear();
      worldQuizEnded = false;
      $('country-guess-input').value = '';
      guessFeedback('');
      $('guessed-countries-list').innerHTML = '<span class="muted" style="font-size:12.5px">Countries you name will appear here…</span>';
      document.querySelectorAll('#world-map-svg .country').forEach(el => { el.setAttribute('fill', '#1c2742'); el.setAttribute('fill-opacity', '1'); delete el.dataset.name; });
      if (worldMapInitialized) { updateWorldCounters(); startWorldTimer(); }
    }
