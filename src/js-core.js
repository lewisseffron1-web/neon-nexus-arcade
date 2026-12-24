    /* =========================================================
       0. SMALL HELPERS
    ========================================================= */
    const $ = id => document.getElementById(id);
    const store = {
      get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} store.changed(k); },
      json(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
      setJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} store.changed(k); },
      listeners: [],
      changed(k) { for (const f of store.listeners) try { f(k); } catch (e) {} }
    };
    /* Outside games and pictures load through the arcade's own Cloudflare proxy (proxy/ folder), so those
       sites see Cloudflare instead of the visitor. Only on the arcade's Cloudflare addresses (the proxy refuses
       other sites), and it can be switched off in Settings. Hosts it carries are listed in proxy/allowlist.js. */
    const PROXY_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const PROXY_ORIGIN = PROXY_LOCAL ? store.get('nx_proxy_origin', '') : /^(ls-arcade\.lewisseffron1\.workers\.dev|(www\.)?lsarcade\.com)$/.test(location.hostname) ? 'https://ls-arcade-proxy.lewisseffron1.workers.dev' : '';
    const proxyOn = () => !!PROXY_ORIGIN && store.get('nx_proxy', '1') === '1';
    const proxyThumbsOn = () => proxyOn() && store.get('nx_proxy_thumbs', '0') === '1';
    // https://host/path -> <proxy>/p/host/path
    function viaProxy(url) {
      if (!proxyOn()) return url;
      try { const u = new URL(url); return u.protocol === 'https:' ? PROXY_ORIGIN + '/p/' + u.hostname + u.pathname + u.search + u.hash : url; } catch (e) { return url; }
    }
    function setProxySetting(key, on) { store.set(key, on ? '1' : '0'); $('setting-proxy-thumbs').disabled = !proxyOn(); if (typeof renderGames === 'function') renderGames(); }
    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }
    function icon(name, cls = '') { return `<svg class="ico ${cls}"><use href="#i-${name}"/></svg>`; }
    function fmtTime(s) {
      if (!isFinite(s) || s < 0) s = 0;
      s = Math.floor(s);
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
    }
    function fmtClock(sec, tenths) {
      const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` + (tenths ? '.' + Math.floor((sec % 1) * 10) : '');
    }
    function timeAgo(ts) {
      const d = Math.max(0, (Date.now() - ts) / 1000);
      if (d < 60) return 'now';
      if (d < 3600) return Math.floor(d / 60) + 'm';
      if (d < 86400) return Math.floor(d / 3600) + 'h';
      return Math.floor(d / 86400) + 'd';
    }
    function copyText(text, okMsg) {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
      } else fallbackCopy(text, okMsg);
    }
    function fallbackCopy(text, okMsg) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); showToast(okMsg); } catch (e) { showToast('Copy failed'); }
      ta.remove();
    }
    function cssVar(name) { const s = getComputedStyle(document.body); return (s.getPropertyValue(name + '-game') || s.getPropertyValue(name)).trim(); }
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
    function withTimeout(promise, ms, msg = 'Timed out') {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(msg)), ms);
        promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
      });
    }
    async function fetchJson(url, ms = 8000, opts = {}) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), ms);
      try {
        const r = await fetch(url, { ...opts, signal: ctrl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } finally { clearTimeout(t); }
    }
    function loadScriptOnce(src) {
      loadScriptOnce.cache = loadScriptOnce.cache || {};
      if (loadScriptOnce.cache[src]) return loadScriptOnce.cache[src];
      loadScriptOnce.cache[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src; s.async = true;
        s.onload = () => resolve();
        s.onerror = () => { delete loadScriptOnce.cache[src]; reject(new Error('Could not load ' + src)); };
        document.head.appendChild(s);
      });
      return loadScriptOnce.cache[src];
    }
    const serverAvailable = location.protocol === 'http:' || location.protocol === 'https:';

    /* =========================================================
       1. SOUND SYNTHESIZER (Web Audio, no files)
    ========================================================= */
    let audioCtx = null;
    let isMuted = false;
    function getAudioCtx() {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    }
    function fxVolume() { const v = parseFloat(store.get('nx_fx_vol', '1')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }
    function setFxVolume(v) { try { localStorage.setItem('nx_fx_vol', String(v)); } catch (e) {} const s = $('setting-fxvol'); if (s) s.style.setProperty('--val', Math.round(v * 100) + '%'); }
    function playTone(freq, type = 'sine', duration = 0.1, vol = 0.12) {
      if (isMuted) return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      try {
        const ctx = getAudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(Math.max(0.0001, vol * fxVolume()), ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + duration);
      } catch (e) {}
    }
    function toggleMute() { setSoundEnabled(isMuted); }
    function setSoundEnabled(enabled) {
      isMuted = !enabled;
      store.set('gm_muted', isMuted);
      refreshMuteButton();
      const t = $('setting-sound'); if (t) t.checked = !isMuted;
      showToast(isMuted ? 'Sound effects off' : 'Sound effects on');
    }
    function refreshMuteButton() {
      const b = $('mute-btn');
      if (b) b.innerHTML = icon(isMuted ? 'volx' : 'vol') + (isMuted ? 'Muted' : 'Effects');
    }

    /* =========================================================
       2. TOASTS, SETTINGS, THEMES, NAVIGATION
    ========================================================= */
    function showToast(msg, ms = 2800) {
      const wrap = $('toast-wrap');
      if (!wrap) return;
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = msg;
      wrap.appendChild(el);
      while (wrap.children.length > 3) wrap.firstChild.remove();
      setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, ms);
    }

    let showBoardCoordinates = true, showLegalMoveHints = true, premovesEnabled = true; // chess
    let autocorrectMode = 'harsh'; // the map quiz
    let fullSongsOn = store.get('nx_full_songs', '1') === '1';
    function openSettings() {
      $('board-theme').value = store.get('gm_board_theme', 'theme');
      $('setting-coordinates').checked = showBoardCoordinates;
      $('setting-legal-hints').checked = showLegalMoveHints;
      $('setting-premoves').checked = premovesEnabled;
      $('setting-sound').checked = !isMuted;
      $('setting-motion').checked = document.body.classList.contains('reduce-motion');
      $('setting-autocorrect').value = autocorrectMode;
      syncPanicSettings();
      $('setting-fullsongs').checked = fullSongsOn;
      $('setting-proxy').checked = proxyOn(); $('setting-proxy').disabled = !PROXY_ORIGIN;
      $('setting-proxy-thumbs').checked = proxyThumbsOn(); $('setting-proxy-thumbs').disabled = !proxyOn();
      { const s = $('setting-fxvol'); s.value = Math.round(fxVolume() * 100); s.style.setProperty('--val', s.value + '%'); }
      $('settings-modal').classList.remove('hidden');
    }
    function closeSettings() { $('settings-modal').classList.add('hidden'); }

    function setReduceMotion(on) {
      document.body.classList.toggle('reduce-motion', !!on);
      store.set('gm_reduce_motion', !!on);
      if (typeof applySeason === 'function') applySeason();
    }
    function setChessDisplayOption(option, enabled) {
      if (option === 'coordinates') { showBoardCoordinates = !!enabled; store.set('gm_board_coordinates', !!enabled); }
      if (option === 'hints') { showLegalMoveHints = !!enabled; store.set('gm_legal_hints', !!enabled); }
      if (option === 'premoves') { premovesEnabled = !!enabled; store.set('gm_premoves', !!enabled); }
      redrawChess();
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
    function setFullSongs(on) {
      fullSongsOn = on; store.set('nx_full_songs', on ? '1' : '0');
      if (!on && Player.current && Player.current.source === 'youtube') Player.stop();
      if (libTab === 'songs') renderLib();
    }
    function setBoardTheme(v) {
      const board = $('board');
      ['classic', 'wood', 'ice', 'neon'].forEach(t => board.classList.remove('bt-' + t));
      if (v && v !== 'theme') board.classList.add('bt-' + v);
      store.set('gm_board_theme', v || 'theme');
    }

    function loadArcadeSettings() {
      showBoardCoordinates = store.get('gm_board_coordinates') !== 'false';
      showLegalMoveHints = store.get('gm_legal_hints') !== 'false';
      premovesEnabled = store.get('gm_premoves') !== 'false';
      isMuted = store.get('gm_muted') === 'true';
      autocorrectMode = store.get('gm_autocorrect', 'harsh');
      if (store.get('gm_reduce_motion') === 'true') document.body.classList.add('reduce-motion');
      setBoardTheme(store.get('gm_board_theme', 'theme'));
      refreshMuteButton();
      updateAutocorrectLabel();
    }

    const TAB_META = {
      home:   ['Home', 'Your arcade, radio and cinema in one place'],
      party:  ['Party', 'Play with up to 8 friends, all on one link'],
      chess:  ['Chess Arena', 'Premoves, planning arrows, bots, puzzles and online rooms'],
      arcade: ['Arcade', 'Quick-fire reflex and skill games'],
      games:  ['Games', 'Over 680 free browser games: html5games.com and open-source picks'],
      radar:  ['Off the Radar', 'A daily quiz where the rarest right answer wins'],
      profile: ['Profile', 'Your level, achievements, leaderboards and cloud save'],
      admin: ['Admin', 'Owner tools: who’s online, live games, accounts, bans and the server'],
      world:  ['World Map Quiz', 'Name every country before the clock runs out'],
      music:  ['Music Centre', 'Live radio, chart songs, any artist and your own files'],
      video:  ['LS Player', 'Paste a link and watch, without the clutter'],
      tiktok: ['TikTok', 'Scroll through TikToks you and your friends add'],
      sounds: ['Soundboard', 'Tap a pad, hit a key, or record your own']
    };
    // what a tab does each time it's opened, once its code is in
    const TAB_OPEN = {
      world() { const v = store.get('gm_world_view', 'map'); if (v !== worldMode) setWorldMode(v); else if (v === 'map' && !worldMapInitialized) initWorldMap(); else if (v === 'flags' && !Flags.current) setWorldMode('flags'); },
      arcade() { resizeArcadeCanvases(); },
      chess() { sizeBoard(); },
      music() { renderLib(); resizeMusicCanvases(); },
      home() { renderHome(); renderContinue(); },
      games() { onGamesTab(); },
      party() { onPartyTab(); },
      radar() { onRadarTab(); },
      profile() { onProfileTab(); },
      admin() { onAdminTab(); },
      tiktok() { TikTok.open(); }
    };
    // Until a tab's code is in, the tab can't be used and says it's loading. If you've left by the time it arrives, it waits for your next visit.
    let tabOpens = 0, tabSlow = 0;
    function openTab(tab) {
      const n = ++tabOpens, sec = $('section-' + tab), open = () => { if (TAB_OPEN[tab]) TAB_OPEN[tab](); };
      clearTimeout(tabSlow); partNote('');
      if (tabReady(tab)) return open();
      sec.inert = true; sec.setAttribute('aria-busy', 'true');
      tabSlow = setTimeout(() => partNote('Loading…'), 400);
      need(...TAB_PARTS[tab]).then(() => {
        sec.inert = false; sec.removeAttribute('aria-busy');
        if (n !== tabOpens) return;
        clearTimeout(tabSlow); partNote('');
        open(); rememberSpot();
      }, e => {
        if (n !== tabOpens) return;
        clearTimeout(tabSlow);
        partNote(e.message, e.updated ? '<button class="btn sm primary" onclick="location.reload()">Refresh</button>' : '<button class="btn sm primary" onclick="switchMainTab(currentTab)">Try again</button>');
      });
    }
    function partNote(text, button = '') { $('part-note').innerHTML = text && `<div class="panel pad-sm">${text} ${button}</div>`; }
    let currentTab = 'home';
    function switchMainTab(tab) {
      if (!TAB_META[tab]) tab = 'home';
      if (typeof siteOff !== 'undefined' && siteOff[tab]) { showToast('That part of the site is switched off right now.'); tab = 'home'; }
      const changed = tab !== currentTab;
      currentTab = tab;
      Object.keys(TAB_META).forEach(t => {
        const sec = $('section-' + t);
        if (sec) sec.classList.toggle('hidden', t !== tab);
      });
      document.querySelectorAll('.rail-btn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      $('page-title').textContent = TAB_META[tab][0];
      $('page-sub').textContent = TAB_META[tab][1];
      if (changed) playTone(440, 'sine', 0.06);
      if (typeof rememberSpot === 'function') setTimeout(rememberSpot, 0);
      document.body.classList.remove('rail-open'); document.body.dataset.tab = tab;
      if (tab === 'admin' && !AdminAuth.get()) { openAdminLogin(); return switchMainTab('home'); }
      openTab(tab);
      if (tab !== 'party' && typeof Party !== 'undefined') Party.renderPill();
      if (tab !== 'games' && typeof Games !== 'undefined' && Games.current) closeGame();
      if (tab !== 'sounds') sfxStopAll();
      if (tab !== 'tiktok') TikTok.close();
      if (tab !== 'video' && document.body.classList.contains('cinema')) toggleCinema(false);
      updateDock();
      try { history.replaceState(null, '', '#' + tab); } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    }

    function downloadStandaloneApp() {
      try {
        const clone = document.documentElement.cloneNode(true);
        // Strip live, per-session state from the copy.
        clone.querySelectorAll('#toast-wrap > *, #chess-board > *, #board-svg > *, #world-map-svg > *, #lib-body > *, #vqueue > *, #vhistory > *, #yt-frame, #np-yt, #gv-stage > *, #games-browse > *, #sfx-grid > *, iframe').forEach(n => n.remove());
        const htmlContent = '<!DOCTYPE html>\n' + clone.outerHTML;
        const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'ls-arcade.html';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        playTone(660, 'triangle', 0.15);
        showToast('Downloaded ls-arcade.html');
      } catch (err) {
        showToast('Download failed. Try saving the page from your browser menu.');
      }
    }

    function tickClock() {
      const d = new Date();
      const el = $('top-clock');
      if (el) el.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function renderHome() {
      renderDailyHub();
      const h = new Date().getHours();
      $('home-greeting').textContent = (h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (seasonGreeting() ? ' · ' + seasonGreeting() : '');
      const box = $('home-stations');
      if (box && typeof STATIONS !== 'undefined') {
        const favs = getFavs();
        const xmas = typeof seasonActive === 'function' && seasonActive();
        const rest = STATIONS.filter(s => !favs.includes(s.id));
        const ordered = xmas ? rest.filter(s => (s.genres || []).includes('xmas')).slice(0, 2).concat(rest.filter(s => !(s.genres || []).includes('xmas'))) : rest.filter(s => !(s.genres || []).includes('xmas'));
        const list = STATIONS.filter(s => favs.includes(s.id)).concat(ordered).slice(0, 8);
        box.innerHTML = list.map(s => `
          <button class="st-row" style="background:rgb(var(--lo) / .18);border:1px solid var(--line)" onclick="switchMainTab('music'); playStation('${s.id}')">
            <span class="logo">${stationLogoHtml(s)}</span>
            <span class="grow"><span class="nm truncate" style="display:block">${escapeHtml(s.name)}</span><span class="sub truncate" style="display:block">${escapeHtml(s.tag)}</span></span>
          </button>`).join('');
      }
      const snake = store.get('gm_snake_best', '0'), cps = store.get('gm_cps_best', '0'), rx = store.get('gm_rx_best', '');
      $('home-arcade-line').textContent = `Snake best ${snake} · Orbit Pins level ${store.get('gm_orbit_level', '1')} · CPS ${Number(cps).toFixed(1)}${rx ? ' · Reaction ' + rx + 'ms' : ''}`;
      const wb = store.get('gm_world_best', '');
      $('home-world-line').textContent = wb ? `Your record: ${wb} countries` : 'Name every country on Earth';
      $('home-chess-line').textContent = `Premoves, arrows, 6 bots · ${store.get('gm_puzzles_solved', '0')} puzzles solved`;
    }
