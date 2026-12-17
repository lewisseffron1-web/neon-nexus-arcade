
    /* =========================================================
       7. MUSIC CENTRE — live radio, Audius tracks, local files
    ========================================================= */
    const BBC_HLS = (pool, id) => `https://as-hls-ww-live.akamaized.net/${pool}/live/ww/${id}/${id}.isml/${id}-audio%3d96000.norewind.m3u8`;
    const bbc = (id, pool) => [BBC_HLS(pool, id), BBC_HLS('pool_904', id)];
    const GLOBAL = id => 'https://media-ssl.musicradio.com/' + id;
    const BAUER = id => ['https://stream-mz.hellorayo.co.uk/' + id + '.mp3', 'https://stream-mz.planetradio.co.uk/' + id + '.mp3'];

    const STATIONS = [
      { id: 'capital-uk', name: 'Capital UK', short: 'Capital', tag: "The UK's No.1 hit music station", genres: ['hits'], colors: ['#e4002b', '#24306b'], streams: [GLOBAL('CapitalUK')], rb: 'Capital UK', cc: 'GB' },
      { id: 'heart-uk', name: 'Heart UK', short: 'Heart', tag: 'Turn up the feel good', genres: ['hits'], colors: ['#ff1f5a', '#a8003a'], streams: [GLOBAL('HeartUK')], rb: 'Heart UK', cc: 'GB' },
      { id: 'bbc-r1', name: 'BBC Radio 1', short: 'R1', tag: 'New music and the biggest hits', genres: ['hits', 'bbc'], colors: ['#ff2fa0', '#3a1fff'], streams: bbc('bbc_radio_one', 'pool_01505109'), bbc: 'bbc_radio_one', rb: 'BBC Radio 1', cc: 'GB' },
      { id: 'bbc-r2', name: 'BBC Radio 2', short: 'R2', tag: 'The UK’s most listened-to station', genres: ['gold', 'bbc'], colors: ['#ff7a00', '#c2185b'], streams: bbc('bbc_radio_two', 'pool_74208725'), bbc: 'bbc_radio_two', rb: 'BBC Radio 2', cc: 'GB' },
      { id: 'capital-xtra', name: 'Capital XTRA', short: 'XTRA', tag: 'Hip-hop, R&B and grime', genres: ['urban'], colors: ['#ff0a54', '#1b1b1b'], streams: [GLOBAL('CapitalXTRANational')], rb: 'Capital XTRA', cc: 'GB' },
      { id: 'bbc-1xtra', name: 'BBC Radio 1Xtra', short: '1X', tag: 'The home of black music', genres: ['urban', 'bbc'], colors: ['#e50914', '#ff9f1c'], streams: bbc('bbc_1xtra', 'pool_92079267'), bbc: 'bbc_1xtra', rb: 'BBC Radio 1Xtra', cc: 'GB' },
      { id: 'capital-dance', name: 'Capital Dance', short: 'Dance', tag: 'Non-stop dance anthems', genres: ['dance'], colors: ['#00c2ff', '#e4002b'], streams: [GLOBAL('CapitalDance')], rb: 'Capital Dance', cc: 'GB' },
      { id: 'bbc-r1-dance', name: 'BBC Radio 1 Dance', short: 'R1D', tag: 'Dance music, all day', genres: ['dance', 'bbc'], colors: ['#7c3aed', '#ff2fa0'], streams: bbc('bbc_radio_one_dance', 'pool_62063831'), bbc: 'bbc_radio_one_dance', rb: 'BBC Radio 1 Dance', cc: 'GB' },
      { id: 'heart-dance', name: 'Heart Dance', short: 'Heart', tag: 'Feel-good dance classics', genres: ['dance'], colors: ['#ff1f5a', '#6d28d9'], streams: [GLOBAL('HeartDance')], rb: 'Heart Dance', cc: 'GB' },
      { id: 'kiss', name: 'KISS', short: 'KISS', tag: 'Beats and anthems', genres: ['urban', 'dance'], colors: ['#ff2d8a', '#1a1aff'], streams: BAUER('kissnational'), rb: 'KISS', cc: 'GB' },
      { id: 'kisstory', name: 'KISSTORY', short: 'KISS', tag: 'Old skool and anthems', genres: ['dance', 'gold'], colors: ['#ffd400', '#ff2d8a'], streams: BAUER('kisstory'), rb: 'KISSTORY', cc: 'GB' },
      { id: 'heart-80s', name: 'Heart 80s', short: '80s', tag: 'The biggest hits of the 1980s', genres: ['gold'], colors: ['#ff3fbf', '#00e5ff'], streams: [GLOBAL('Heart80s')], rb: 'Heart 80s', cc: 'GB' },
      { id: 'heart-90s', name: 'Heart 90s', short: '90s', tag: 'Non-stop 90s hits', genres: ['gold'], colors: ['#ff6b00', '#ff1f5a'], streams: [GLOBAL('Heart90s')], rb: 'Heart 90s', cc: 'GB' },
      { id: 'smooth', name: 'Smooth Radio', short: 'Smooth', tag: 'Relaxing music mix', genres: ['chill', 'gold'], colors: ['#00a19a', '#004d73'], streams: [GLOBAL('SmoothUK')], rb: 'Smooth Radio', cc: 'GB' },
      { id: 'radio-x', name: 'Radio X', short: 'X', tag: 'Rock and indie', genres: ['rock'], colors: ['#111111', '#e10600'], streams: [GLOBAL('RadioXUK')], rb: 'Radio X', cc: 'GB' },
      { id: 'bbc-6music', name: 'BBC Radio 6 Music', short: '6', tag: 'Alternative and indie', genres: ['rock', 'bbc'], colors: ['#00b894', '#0c4a6e'], streams: bbc('bbc_6music', 'pool_81827798'), bbc: 'bbc_6music', rb: 'BBC Radio 6 Music', cc: 'GB' },
      { id: 'virgin', name: 'Virgin Radio UK', short: 'Virgin', tag: 'Hits and the breakfast show', genres: ['hits', 'rock'], colors: ['#e10a0a', '#5b0000'], streams: ['https://radio.virginradio.co.uk/stream'], rb: 'Virgin Radio UK', cc: 'GB' },
      { id: 'classic-fm', name: 'Classic FM', short: 'Classic', tag: 'The world’s greatest music', genres: ['chill'], colors: ['#7c3aed', '#1e1b4b'], streams: [GLOBAL('ClassicFMMP3')], rb: 'Classic FM', cc: 'GB' },
      { id: 'gold', name: 'Gold', short: 'Gold', tag: 'The greatest hits of all time', genres: ['gold'], colors: ['#d4a017', '#5a3e00'], streams: [GLOBAL('Gold')], rb: 'Gold', cc: 'GB' },
      { id: 'bbc-r4', name: 'BBC Radio 4', short: 'R4', tag: 'News, drama and comedy', genres: ['talk', 'bbc'], colors: ['#0f6fde', '#0b2e59'], streams: bbc('bbc_radio_fourfm', 'pool_55057080'), bbc: 'bbc_radio_fourfm', rb: 'BBC Radio 4', cc: 'GB' },
      { id: 'lbc', name: 'LBC', short: 'LBC', tag: 'Leading Britain’s Conversation', genres: ['talk'], colors: ['#1e3a8a', '#e11d48'], streams: [GLOBAL('LBCUK')], rb: 'LBC', cc: 'GB' },
      { id: 'talksport', name: 'talkSPORT', short: 'talk', tag: 'The home of sport', genres: ['talk'], colors: ['#e30613', '#111'], streams: ['https://radio.talksport.com/stream'], rb: 'talkSPORT', cc: 'GB' },
      { id: 'bbc-asian', name: 'BBC Asian Network', short: 'Asian', tag: 'New British Asian music', genres: ['urban', 'bbc'], colors: ['#ff6a00', '#8e0038'], streams: bbc('bbc_asian_network', 'pool_22108647'), bbc: 'bbc_asian_network', rb: 'BBC Asian Network', cc: 'GB' },
      { id: 'bbc-ws', name: 'BBC World Service', short: 'WS', tag: 'Global news, 24/7', genres: ['talk', 'bbc'], colors: ['#bb1919', '#3f0d0d'], streams: bbc('bbc_world_service', 'pool_87948813'), bbc: 'bbc_world_service', rb: 'BBC World Service', cc: 'GB' },
      { id: 'groove-salad', name: 'Groove Salad', short: 'Groove', tag: 'SomaFM · ambient downtempo', genres: ['chill'], colors: ['#34d399', '#0e7490'], streams: ['https://ice1.somafm.com/groovesalad-128-mp3', 'https://ice2.somafm.com/groovesalad-128-mp3'], rb: 'Groove Salad' },
      { id: 'radio-paradise', name: 'Radio Paradise', short: 'RP', tag: 'Eclectic, listener-supported', genres: ['chill', 'rock'], colors: ['#f59e0b', '#7c2d12'], streams: ['https://stream.radioparadise.com/aac-128', 'https://stream.radioparadise.com/mp3-128'], rb: 'Radio Paradise' },
      // Christmas stations (some only broadcast in November and December; a backup stream is looked up by name if needed)
      { id: 'heart-xmas', name: 'Heart Xmas', short: 'Xmas', tag: 'Non-stop Christmas hits', genres: ['xmas'], colors: ['#ff1f5a', '#0f7a3d'], streams: [GLOBAL('HeartXmas'), GLOBAL('HeartXmasMP3')], rb: 'Heart Xmas', cc: 'GB' },
      { id: 'capital-xmas', name: 'Capital Xmas', short: 'Xmas', tag: 'Christmas hits from Capital', genres: ['xmas'], colors: ['#e4002b', '#0f7a3d'], streams: [GLOBAL('CapitalXmas'), GLOBAL('CapitalXmasMP3')], rb: 'Capital Xmas', cc: 'GB' },
      { id: 'smooth-xmas', name: 'Smooth Christmas', short: 'Xmas', tag: 'Relaxing Christmas classics', genres: ['xmas'], colors: ['#00a19a', '#b91c1c'], streams: [GLOBAL('SmoothChristmas'), GLOBAL('SmoothXmas')], rb: 'Smooth Christmas', cc: 'GB' },
      { id: 'magic-xmas', name: 'Magic Christmas', short: 'Xmas', tag: 'Christmas songs all day', genres: ['xmas'], colors: ['#7c3aed', '#b91c1c'], streams: BAUER('magicchristmas'), rb: 'Magic Christmas', cc: 'GB' },
      { id: 'soma-xmas', name: 'Christmas Lounge', short: 'Xmas', tag: 'SomaFM · chilled holiday music', genres: ['xmas', 'chill'], colors: ['#16a34a', '#991b1b'], streams: ['https://ice1.somafm.com/christmas-128-mp3', 'https://ice2.somafm.com/christmas-128-mp3'], rb: 'SomaFM Christmas Lounge' },
      { id: 'soma-xmasfrisko', name: 'Xmas in Frisko', short: 'Xmas', tag: 'SomaFM · quirky holiday mix', genres: ['xmas'], colors: ['#dc2626', '#15803d'], streams: ['https://ice1.somafm.com/xmasinfrisko-128-mp3', 'https://ice2.somafm.com/xmasinfrisko-128-mp3'], rb: 'Xmas in Frisko' }
    ].map(s => ({ ...s, kind: 'station' }));
    const STATION_FILTERS = [
      ['all', 'All'], ['fav', '♥ Favourites'], ['xmas', '🎄 Christmas'], ['hits', 'Hits'], ['dance', 'Dance'], ['urban', 'Hip-Hop & R&B'],
      ['rock', 'Rock & Indie'], ['gold', 'Throwbacks'], ['chill', 'Chill'], ['talk', 'Talk & Sport'], ['bbc', 'BBC']
    ];
    const TRACK_FILTERS = [['trending', 'Trending'], ['Electronic', 'Electronic'], ['Hip-Hop/Rap', 'Hip-Hop'], ['Pop', 'Pop'], ['Lo-Fi', 'Lo-Fi'], ['House', 'House'], ['R&B/Soul', 'R&B']];

    function getFavs() { return store.json('nx_fav_stations', []); }
    function toggleFav(id) {
      const f = getFavs();
      const i = f.indexOf(id);
      if (i >= 0) f.splice(i, 1); else f.unshift(id);
      store.setJson('nx_fav_stations', f);
      playTone(i >= 0 ? 400 : 700, 'sine', 0.06);
      showToast(i >= 0 ? 'Removed from favourites' : 'Added to favourites ♥');
      renderLib(); updateNowPlayingUI();
    }
    function toggleFavCurrent() {
      const c = Player.current;
      if (!c) return;
      if (c.kind === 'station') {
        if (!STATIONS.some(s => s.id === c.id)) { const custom = store.json('nx_custom_stations', []); if (!custom.some(s => s.id === c.id)) { custom.unshift(c); store.setJson('nx_custom_stations', custom.slice(0, 30)); } }
        toggleFav(c.id);
      } else showToast('Favourites are for radio stations');
    }
    function allStations() {
      const custom = store.json('nx_custom_stations', []).filter(s => !STATIONS.some(x => x.id === s.id)).map(s => ({ ...s, kind: 'station', genres: s.genres || [] }));
      return STATIONS.concat(custom);
    }
    function findStation(id) { return allStations().find(s => s.id === id); }
    function hashColor(str, sat = 70, light = 52) {
      let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360;
      return `hsl(${h} ${sat}% ${light}%)`;
    }
    function stationLogoHtml(s, big = false) {
      const [a, b] = s.colors || [hashColor(s.name), hashColor(s.name + 'x', 60, 30)];
      const tile = `<div class="logo-tile" style="background:linear-gradient(135deg, ${a}, ${b});font-size:${big ? '34px' : '9px'}"><span class="l1">${escapeHtml(s.short || s.name.split(' ')[0])}</span>${big ? `<span class="l2">${escapeHtml(s.name)}</span>` : ''}</div>`;
      if (s.logo && !big) return `<img src="${escapeHtml(s.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.fallback))" data-fallback="${escapeHtml(tile)}">`;
      return tile;
    }

    /* ---------- radio-browser.info (worldwide stations) ---------- */
    const RB_HOSTS = ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://all.api.radio-browser.info'];
    async function rbQuery(path) {
      let lastErr;
      for (const host of RB_HOSTS) {
        try { return await fetchJson(host + path, 7000); } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('Station directory unreachable');
    }
    function rbToStation(r) {
      return {
        kind: 'station', id: 'rb-' + r.stationuuid, name: (r.name || 'Station').trim().slice(0, 60), short: (r.name || '?').trim().split(/\s+/)[0].slice(0, 8),
        tag: [r.country, r.codec && r.bitrate ? `${r.codec} ${r.bitrate}k` : r.codec, (r.tags || '').split(',').slice(0, 2).join(', ')].filter(Boolean).join(' · '),
        genres: [], colors: [hashColor(r.name), hashColor(r.name + 'x', 60, 28)], streams: [r.url_resolved || r.url].filter(Boolean), logo: r.favicon || '', rb: r.name, rbUuid: r.stationuuid
      };
    }
    async function rbFallbackStreams(st) {
      const q = new URLSearchParams({ name: st.rb || st.name, limit: '8', hidebroken: 'true', order: 'clickcount', reverse: 'true' });
      if (st.cc) q.set('countrycode', st.cc);
      const rows = await rbQuery('/json/stations/search?' + q);
      const want = normalizeStationName(st.rb || st.name);
      return rows.filter(r => normalizeStationName(r.name).includes(want) || want.includes(normalizeStationName(r.name)))
        .map(r => r.url_resolved || r.url).filter(u => u && !st.streams.includes(u))
        .sort((a, b) => (b.startsWith('https') ? 1 : 0) - (a.startsWith('https') ? 1 : 0));
    }
    function normalizeStationName(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

    /* ---------- Audius (free full-length tracks) ---------- */
    const AUDIUS_APP = 'neon-nexus-arcade';
    let audiusBase = null;
    async function audiusFetch(path) {
      const sep = path.includes('?') ? '&' : '?';
      const tryBase = async base => (await fetchJson(base + '/v1' + path + sep + 'app_name=' + AUDIUS_APP, 9000)).data;
      if (audiusBase) { try { return await tryBase(audiusBase); } catch (e) { audiusBase = null; } }
      try { const d = await tryBase('https://api.audius.co'); audiusBase = 'https://api.audius.co'; return d; } catch (e) {}
      const hosts = (await fetchJson('https://api.audius.co', 6000)).data || [];
      for (const h of hosts.slice(0, 4)) {
        try { const d = await tryBase(h); audiusBase = h; return d; } catch (e) {}
      }
      throw new Error('Audius is unreachable right now');
    }
    function audiusToTrack(t) {
      return {
        kind: 'track', source: 'audius', id: 'au-' + t.id, audiusId: t.id, title: t.title, artist: t.user?.name || 'Unknown artist',
        artwork: t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || '', duration: t.duration || 0, genre: t.genre || '',
        permalink: t.permalink ? 'https://audius.co' + t.permalink : ''
      };
    }
    function audiusStreamUrl(track) { return (audiusBase || 'https://api.audius.co') + '/v1/tracks/' + track.audiusId + '/stream?app_name=' + AUDIUS_APP; }

    /* ---------- IndexedDB library for the user's own files ---------- */
    const FileLib = {
      db: null,
      open() {
        if (this.db) return Promise.resolve(this.db);
        return new Promise((resolve, reject) => {
          if (!window.indexedDB) return reject(new Error('Storage unavailable'));
          const req = indexedDB.open('neon-nexus-music', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('tracks', { keyPath: 'id' });
          req.onsuccess = () => { this.db = req.result; resolve(this.db); };
          req.onerror = () => reject(req.error);
        });
      },
      async all() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
          const req = db.transaction('tracks').objectStore('tracks').getAll();
          req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.added - a.added));
          req.onerror = () => reject(req.error);
        });
      },
      async put(rec) {
        const db = await this.open();
        return new Promise((resolve, reject) => { const tx = db.transaction('tracks', 'readwrite'); tx.objectStore('tracks').put(rec); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
      },
      async del(id) {
        const db = await this.open();
        return new Promise((resolve, reject) => { const tx = db.transaction('tracks', 'readwrite'); tx.objectStore('tracks').delete(id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
      }
    };
    let fileTracks = [];
    const objectUrls = new Map();
    function fileToTrack(rec) {
      let artist = 'Your library', title = rec.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ');
      const m = title.match(/^(.+?)\s+-\s+(.+)$/);
      if (m) { artist = m[1].replace(/^\d+[\s.-]*/, '').trim() || artist; title = m[2].trim(); }
      return { kind: 'track', source: 'file', id: rec.id, title, artist, artwork: '', duration: rec.duration || 0, rec };
    }
    async function refreshFileTracks() {
      try { fileTracks = (await FileLib.all()).map(fileToTrack); } catch (e) { fileTracks = fileTracks || []; }
    }
    async function addFiles(files) {
      const list = [...files].filter(f => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|webm)$/i.test(f.name));
      if (!list.length) { showToast('No audio files found in that selection'); return; }
      let added = 0;
      for (const f of list) {
        const rec = { id: 'file-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: f.name, type: f.type || 'audio/mpeg', size: f.size, added: Date.now(), blob: f };
        try { await FileLib.put(rec); added++; }
        catch (e) { fileTracks.unshift(fileToTrack(rec)); added++; } // storage full / private mode: keep for this session
      }
      await refreshFileTracks();
      showToast(`Added ${added} track${added === 1 ? '' : 's'} to your library`);
      renderLib();
    }
    async function deleteFileTrack(id, ev) {
      ev && ev.stopPropagation();
      try { await FileLib.del(id); } catch (e) {}
      if (objectUrls.has(id)) { URL.revokeObjectURL(objectUrls.get(id)); objectUrls.delete(id); }
      fileTracks = fileTracks.filter(t => t.id !== id);
      renderLib();
    }
    function fileTrackUrl(t) {
      if (!objectUrls.has(t.id)) objectUrls.set(t.id, URL.createObjectURL(t.rec.blob));
      return objectUrls.get(t.id);
    }

    /* ---------- history ---------- */
    function pushHistory(entry) {
      const h = store.json('nx_music_history', []);
      if (h[0] && h[0].title === entry.title && h[0].artist === entry.artist) return;
      h.unshift({ ...entry, at: Date.now() });
      store.setJson('nx_music_history', h.slice(0, 80));
      if (libTab === 'history') renderLib();
    }

    /* ---------- the player ---------- */
    const audioRaw = new Audio();          // radio streams (no Web Audio, so any stream plays)
    const audioFx = new Audio();           // tracks + files, routed through the analyser
    audioRaw.preload = 'none';
    audioFx.preload = 'auto';
    audioFx.crossOrigin = 'anonymous';
    let analyser = null, analyserData = null, fxSourceConnected = false;
    function ensureAnalyser() {
      if (fxSourceConnected) return;
      try {
        const ctx = getAudioCtx();
        const src = ctx.createMediaElementSource(audioFx);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        analyserData = new Uint8Array(analyser.frequencyBinCount);
        src.connect(analyser); analyser.connect(ctx.destination);
        fxSourceConnected = true;
      } catch (e) { analyser = null; }
    }

    const Player = {
      current: null, el: null, hls: null, token: 0, state: 'idle', // idle | loading | playing | paused | error
      queue: [], qIndex: -1, shuffle: false, repeat: false, volume: 0.8, muted: false,
      streamUrl: '', reconnects: 0, np: null, npTimer: null, palette: null, usingFx: false,
      stationList() { return currentStationList.length ? currentStationList : allStations(); },

      setVolume(v) {
        this.volume = Math.max(0, Math.min(1, v));
        [audioRaw, audioFx].forEach(a => { a.volume = this.volume; a.muted = this.muted; });
        if (this.el === ytEl) ytEl.volume = this.volume;
        store.set('nx_volume', this.volume);
        const s = $('np-volume'); if (s) { s.value = Math.round(this.volume * 100); s.style.setProperty('--val', s.value + '%'); }
      },
      toggleMute() {
        this.muted = !this.muted;
        [audioRaw, audioFx].forEach(a => a.muted = this.muted);
        if (this.el === ytEl) ytEl.muted = this.muted;
        $('np-mute').innerHTML = icon(this.muted ? 'volx' : 'vol', 'sm');
      },
      toggleShuffle() { this.shuffle = !this.shuffle; $('np-shuffle').classList.toggle('on', this.shuffle); showToast('Shuffle ' + (this.shuffle ? 'on' : 'off')); },
      toggleRepeat() { this.repeat = !this.repeat; $('np-repeat').classList.toggle('on', this.repeat); showToast('Repeat ' + (this.repeat ? 'on' : 'off')); },

      teardown() {
        this.token++;
        clearInterval(this.npTimer); this.npTimer = null;
        if (this.hls) { try { this.hls.destroy(); } catch (e) {} this.hls = null; }
        [audioRaw, audioFx].forEach(a => { try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) {} });
        if (typeof ytEl !== 'undefined') ytEl.stop();
        this.el = null; this.streamUrl = ''; this.np = null;
      },
      stop() {
        this.teardown();
        this.current = null; this.state = 'idle';
        updateNowPlayingUI(); updateDock(); renderLib();
        document.title = baseTitle;
        if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
      },
      setState(s, msg) {
        this.state = s;
        setNpStatus(msg || '');
        updateNowPlayingUI(); updateDock();
        document.querySelectorAll('.st-row .eq').forEach(e => e.classList.toggle('paused', s !== 'playing'));
      },

      async playStation(st) {
        this.teardown();
        const token = this.token;
        this.current = st; this.queue = []; this.qIndex = -1; this.reconnects = 0;
        this.palette = st.colors ? [st.colors[0], st.colors[1], mixColor(st.colors[0], st.colors[1])] : null;
        store.set('nx_last_station', st.id);
        if (st.rbUuid) { const c = store.json('nx_recent_custom', []); store.setJson('nx_recent_custom', [st, ...c.filter(x => x.id !== st.id)].slice(0, 12)); }
        this.setState('loading', 'Connecting to ' + st.name + '…');
        applyPalette(); renderLib();
        pushHistory({ type: 'station', title: st.name, artist: 'Live radio', stationId: st.id });
        const tried = new Set();
        const attempt = async urls => {
          for (const url of urls) {
            if (token !== this.token) return 'cancel';
            if (tried.has(url)) continue;
            tried.add(url);
            const r = await this.tryStream(url, token);
            if (r === true || r === 'blocked') return r;
          }
          return false;
        };
        let res = await attempt(st.streams || []);
        if (res === false && token === this.token) {
          setNpStatus('Looking up a backup stream…');
          try { res = await attempt(await rbFallbackStreams(st)); } catch (e) { res = false; }
        }
        if (token !== this.token || res === 'cancel') return;
        if (res === 'blocked') { this.setState('paused', 'Tap play to start the stream'); return; }
        if (!res) { this.setState('error', `Couldn't connect to ${st.name}. It may be offline or blocked on this network. Try another station.`); return; }
        this.setState('playing', '');
        this.startNowPlaying();
        setMediaSession();
      },

      tryStream(url, token) {
        return new Promise(async resolve => {
          const el = audioRaw;
          this.el = el; this.usingFx = false;
          let done = false;
          const finish = ok => {
            if (done) return; done = true;
            clearTimeout(timer);
            el.removeEventListener('playing', onPlaying); el.removeEventListener('error', onError);
            if (ok !== true && this.hls) { try { this.hls.destroy(); } catch (e) {} this.hls = null; }
            if (ok === true) this.streamUrl = url;
            resolve(ok);
          };
          const onPlaying = () => finish(true);
          const onError = () => finish(false);
          const timer = setTimeout(() => finish(false), 11000);
          el.addEventListener('playing', onPlaying);
          el.addEventListener('error', onError);
          try {
            const isHls = /\.m3u8(\?|$)/i.test(url);
            if (isHls && !el.canPlayType('application/vnd.apple.mpegurl')) {
              await loadScriptOnce('https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js').catch(() => loadScriptOnce('https://unpkg.com/hls.js@1/dist/hls.min.js'));
              if (token !== this.token) return finish('cancel');
              if (!window.Hls || !Hls.isSupported()) return finish(false);
              const hls = new Hls({ lowLatencyMode: false, maxBufferLength: 30 });
              this.hls = hls;
              hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) finish(false); });
              hls.loadSource(url);
              hls.attachMedia(el);
            } else {
              el.src = url;
            }
            el.volume = this.volume; el.muted = this.muted;
            const p = el.play();
            if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') finish('blocked'); });
          } catch (e) { finish(false); }
        });
      },

      async playQueue(list, index) {
        this.queue = list.slice(); this.qIndex = index;
        await this.playTrack(this.queue[index]);
      },
      async playTrack(t) {
        this.teardown();
        const token = this.token;
        this.current = t; this.reconnects = 0;
        this.palette = null;
        this.setState('loading', 'Loading ' + t.title + '…');
        applyPalette(); renderLib();
        if (t.artwork) extractPalette(t.artwork).then(p => { if (p && this.current === t) { this.palette = p; applyPalette(); } });
        else this.palette = [hashColor(t.title), hashColor(t.artist, 65, 40), hashColor(t.title + t.artist, 70, 60)], applyPalette();
        if (t.source === 'youtube') return this.playYouTube(t, token);
        const src = t.source === 'file' ? fileTrackUrl(t) : t.preview ? t.preview : audiusStreamUrl(t);
        // Prefer the analysed element; fall back to the plain one if the host blocks cross-origin audio.
        ensureAnalyser();
        const ok = await this.tryTrackOn(fxSourceConnected ? audioFx : audioRaw, src, token);
        if (token !== this.token) return;
        let res = ok;
        if (res === false && fxSourceConnected) res = await this.tryTrackOn(audioRaw, src, token);
        if (token !== this.token) return;
        if (res === 'blocked') { this.setState('paused', 'Tap play to start'); return; }
        if (!res && t.source === 'deezer' && !t.triedApple) {
          // Deezer's audio may be blocked here (or the link expired): try Apple's preview of the same song.
          t.triedApple = true;
          this.setState('loading', 'Trying another music server…');
          const alt = await applePreviewFor(t);
          if (token !== this.token) return;
          if (alt) { res = await this.tryTrackOn(audioRaw, alt, token); if (token !== this.token) return; if (res === true) t.preview = alt; }
          if (res === 'blocked') { this.setState('paused', 'Tap play to start'); return; }
        }
        if (!res) { this.setState('error', t.source === 'deezer' || t.source === 'itunes' ? "This song's preview wouldn't load. The music servers may be blocked on this network. Skipping…" : 'This track would not play. Skipping…'); setTimeout(() => { if (this.current === t) this.next(); }, 2200); return; }
        this.setState('playing', '');
        pushHistory({ type: 'track', title: t.title, artist: t.artist, artwork: t.artwork, source: t.source });
        setMediaSession();
      },
      async playYouTube(t, token) {
        this.setState('loading', 'Finding the full song…');
        let ids;
        try { ids = await findYouTubeVideo(t); }
        catch (e) {
          if (token !== this.token) return;
          if (t.base) { showToast("Couldn't find the full song, playing the preview"); this.queue[this.qIndex] = t.base; return this.playTrack(t.base); }
          this.setState('error', e.message); return;
        }
        if (token !== this.token) return;
        this.ytIds = ids.slice(); this.ytTry = 0;
        return this.tryNextYt(t, token);
      },
      async tryNextYt(t, token) {
        const id = this.ytIds[this.ytTry++];
        if (!id) {
          if (t.base) { showToast("The full song wouldn't play here, playing the preview"); this.queue[this.qIndex] = t.base; return this.playTrack(t.base); }
          this.setState('error', "The full song wouldn't play here."); return;
        }
        this.el = ytEl; this.usingFx = false;
        let r;
        try { r = await ytEl.load(id); } catch (e) { r = 'unavailable'; }
        if (token !== this.token || r === 'cancel') return;
        if (r === 'unavailable') { if (t.base) { showToast('YouTube is blocked on this network, playing the preview'); this.queue[this.qIndex] = t.base; return this.playTrack(t.base); } this.setState('error', 'YouTube is unavailable on this network.'); return; }
        if (r === 'blocked') { this.setState('paused', 'Tap play to start the full song'); return; }
        if (!r) return this.tryNextYt(t, token);
        this.setState('playing', '');
        pushHistory({ type: 'track', title: t.title, artist: t.artist, artwork: t.artwork, source: 'youtube' });
        setMediaSession();
      },
      fullSongFailed() {
        const t = this.current;
        if (t && t.source === 'youtube') this.tryNextYt(t, this.token);
      },
      tryTrackOn(el, src, token) {
        return new Promise(resolve => {
          this.el = el; this.usingFx = el === audioFx;
          let done = false;
          const finish = ok => { if (done) return; done = true; clearTimeout(timer); el.removeEventListener('playing', onOk); el.removeEventListener('error', onErr); resolve(ok); };
          const onOk = () => finish(true), onErr = () => finish(false);
          const timer = setTimeout(() => finish(false), 15000);
          el.addEventListener('playing', onOk); el.addEventListener('error', onErr);
          el.src = src; el.volume = this.volume; el.muted = this.muted;
          if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
          const p = el.play();
          if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') finish('blocked'); });
        });
      },

      toggle() {
        if (!this.current) { playStation((findStation(store.get('nx_last_station')) || STATIONS[0]).id); return; }
        if (this.state === 'error') { this.current.kind === 'station' ? this.playStation(this.current) : this.playTrack(this.current); return; }
        if (!this.el) return;
        if (this.el.paused) {
          if (this.current.kind === 'station' && this.pausedAt && Date.now() - this.pausedAt > 30000) { this.playStation(this.current); return; } // jump back to live
          if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
          this.el.play().then(() => this.setState('playing')).catch(() => this.setState('paused', 'Playback was blocked. Tap play again.'));
        } else {
          this.el.pause(); this.pausedAt = Date.now();
          this.setState('paused');
        }
      },
      next() {
        if (!this.current) return;
        if (this.current.kind === 'station') {
          const list = this.stationList(); const i = list.findIndex(s => s.id === this.current.id);
          this.playStation(list[(i + 1 + list.length) % list.length] || STATIONS[0]); return;
        }
        if (!this.queue.length) return;
        let i = this.shuffle ? Math.floor(Math.random() * this.queue.length) : this.qIndex + 1;
        if (i >= this.queue.length) { if (!this.repeat) { this.setState('paused', 'End of the queue'); return; } i = 0; }
        this.qIndex = i; this.playTrack(this.queue[i]);
      },
      prev() {
        if (!this.current) return;
        if (this.current.kind === 'station') {
          const list = this.stationList(); const i = list.findIndex(s => s.id === this.current.id);
          this.playStation(list[(i - 1 + list.length) % list.length] || STATIONS[0]); return;
        }
        if (this.el && this.el.currentTime > 4) { this.el.currentTime = 0; return; }
        if (this.qIndex > 0) { this.qIndex--; this.playTrack(this.queue[this.qIndex]); }
      },
      onEnded() {
        if (!this.current || this.current.kind === 'station') return;
        if (this.repeat && this.queue.length <= 1) { this.el.currentTime = 0; this.el.play(); return; }
        this.next();
      },
      onStreamError() {
        if (!this.current || this.current.kind !== 'station' || this.state !== 'playing') return;
        if (this.reconnects >= 4) { this.setState('error', 'The stream dropped. Tap play to reconnect.'); return; }
        this.reconnects++;
        setNpStatus('Signal lost. Reconnecting (' + this.reconnects + ')…');
        const st = this.current, keep = this.reconnects;
        setTimeout(() => { if (this.current === st) { this.playStation(st).then(() => { this.reconnects = keep; }); } }, 1500 * this.reconnects);
      },

      startNowPlaying() {
        clearInterval(this.npTimer);
        const st = this.current;
        const poll = async () => {
          if (this.current !== st || !serverAvailable) return;
          const q = st.bbc ? 'bbc=' + encodeURIComponent(st.bbc) : (this.streamUrl && !/\.m3u8/i.test(this.streamUrl) ? 'url=' + encodeURIComponent(this.streamUrl) : '');
          if (!q) return;
          try {
            const d = await fetchJson('/api/radio/nowplaying?' + q, 12000);
            if (this.current !== st || !d || !d.ok) return;
            const np = d.title ? { title: d.title, artist: d.artist || '', artwork: d.artwork || '' } : null;
            const changed = JSON.stringify(np) !== JSON.stringify(this.np);
            this.np = np;
            if (np && changed) {
              pushHistory({ type: 'song', title: np.title, artist: np.artist, artwork: np.artwork, station: st.name, stationId: st.id });
              if (np.artwork) extractPalette(np.artwork).then(p => { if (p && this.current === st) { this.palette = p; applyPalette(); } });
              else { this.palette = st.colors ? [st.colors[0], st.colors[1], mixColor(st.colors[0], st.colors[1])] : null; applyPalette(); }
            }
            if (changed) { updateNowPlayingUI(); updateDock(); setMediaSession(); }
          } catch (e) { /* metadata is optional */ }
        };
        poll();
        this.npTimer = setInterval(poll, 20000);
      }
    };
    [audioRaw, audioFx].forEach(a => {
      a.addEventListener('ended', () => { if (Player.el === a) Player.onEnded(); });
      a.addEventListener('error', () => { if (Player.el === a && Player.state === 'playing') Player.onStreamError(); });
      a.addEventListener('pause', () => { if (Player.el === a && Player.state === 'playing' && !a.ended) Player.setState('paused'); });
      a.addEventListener('play', () => { if (Player.el === a && Player.state === 'paused') Player.setState('playing'); });
      a.addEventListener('waiting', () => { if (Player.el === a && Player.state === 'playing') setNpStatus('Buffering…'); });
      a.addEventListener('playing', () => { if (Player.el === a && Player.state === 'playing') setNpStatus(''); });
      a.addEventListener('timeupdate', () => { if (Player.el === a) updateProgress(); });
    });
    const baseTitle = document.title;

    function playStation(id) {
      const st = typeof id === 'string' ? (findStation(id) || searchResults.find(s => s.id === id) || store.json('nx_recent_custom', []).find(s => s.id === id)) : id;
      if (!st) return;
      if (Player.current && Player.current.id === st.id && Player.state !== 'error') { Player.toggle(); return; }
      Player.playStation(st);
    }
    function playTrackFrom(listName, index) {
      const list = listName === 'files' ? fileTracks : trackResults;
      if (!list[index]) return;
      if (Player.current && Player.current.id === list[index].id) { Player.toggle(); return; }
      Player.playQueue(list, index);
    }

    /* ---------- now playing UI ---------- */
    function setNpStatus(msg) {
      const el = $('np-status');
      if (!el) return;
      el.innerHTML = msg ? (Player.state === 'loading' ? '<span class="spinner" style="width:14px;height:14px"></span>' : '') + escapeHtml(msg) : sleepLabel();
    }
    function sleepLabel() {
      if (!sleepAt) return '';
      return `${icon('moon', 'sm')} Sleeping in ${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} min`;
    }
    function currentMeta() {
      const c = Player.current;
      if (!c) return null;
      if (c.kind === 'station') {
        const np = Player.np;
        return { kind: 'station', title: np ? np.title : c.name, artist: np ? np.artist : c.tag, sub: c.name, artwork: np && np.artwork ? np.artwork : '', station: c };
      }
      const sub = c.source === 'file' ? 'Your library' : c.source === 'youtube' ? 'Full song' + (c.album ? ' · ' + c.album : '') : (c.source === 'deezer' || c.source === 'itunes') ? 'Preview' + (c.album ? ' · ' + c.album : '') : 'Audius' + (c.genre ? ' · ' + c.genre : '');
      return { kind: 'track', title: c.title, artist: c.artist, sub, artwork: c.artwork, track: c };
    }
    function artHtml(meta, big) {
      if (!meta) return `<div class="logo-tile" style="background:linear-gradient(135deg,var(--accent),var(--accent-2));font-size:${big ? '34px' : '9px'}"><span class="l1">♫</span></div>`;
      if (meta.artwork) return `<img src="${escapeHtml(meta.artwork)}" alt="" referrerpolicy="no-referrer">`;
      if (meta.kind === 'station') return stationLogoHtml(meta.station, big);
      const t = meta.track;
      return `<div class="logo-tile" style="background:linear-gradient(135deg, ${hashColor(t.title)}, ${hashColor(t.artist, 60, 30)});font-size:${big ? '30px' : '8px'}"><span class="l1">${escapeHtml((t.title || '♫').slice(0, 1).toUpperCase())}</span>${big ? `<span class="l2">${escapeHtml(t.artist)}</span>` : ''}</div>`;
    }
    let lastArtKey = '';
    function updateNowPlayingUI() {
      const meta = currentMeta();
      const card = $('np-card');
      if (!card) return;
      const playing = Player.state === 'playing';
      card.classList.toggle('playing', playing);
      const artKey = meta ? (meta.artwork || meta.sub + meta.title) : 'none';
      if (artKey !== lastArtKey) {
        lastArtKey = artKey;
        $('np-art').innerHTML = artHtml(meta, true);
        $('np-blur-art').style.backgroundImage = meta && meta.artwork ? `url("${meta.artwork.replace(/"/g, '')}")` : 'none';
      }
      const src = $('np-src');
      if (!meta) src.innerHTML = '<span class="dot"></span>Pick a station';
      else if (meta.kind === 'station') src.innerHTML = `<span class="dot ${playing ? 'pulse' : ''}"></span>${Player.state === 'loading' ? 'Tuning' : 'Live radio'}`;
      else src.innerHTML = `${icon('music', 'sm')}${({ file: 'My files', youtube: 'Full song', deezer: '30s preview', itunes: '30s preview' })[meta.track.source] || 'Audius'}`;
      $('np-station').textContent = meta ? meta.sub : 'Neon Nexus Radio';
      $('np-title').textContent = meta ? meta.title : 'Choose something to play';
      $('np-artist').textContent = meta ? meta.artist : 'Live UK radio, worldwide stations, Audius tracks or your own files';
      $('np-play').innerHTML = icon(playing || Player.state === 'loading' ? 'pause' : 'play');
      const isStation = !meta || meta.kind === 'station';
      $('np-live-track').classList.toggle('hidden', !isStation);
      $('np-seek').classList.toggle('hidden', isStation);
      if (isStation) { $('np-cur').textContent = 'LIVE'; $('np-dur').textContent = '∞'; }
      $('np-fav').classList.toggle('on', !!(meta && meta.kind === 'station' && getFavs().includes(meta.station.id)));
      $('rail-live-dot').classList.toggle('hidden', !playing);
      if (playing && meta) document.title = '▶ ' + meta.title + (meta.artist ? ' · ' + meta.artist : '');
      else if (!meta) document.title = baseTitle;
      updateProgress();
    }
    function updateProgress() {
      const el = Player.el;
      const c = Player.current;
      if (!el || !c || c.kind === 'station') { const dp = $('dock-progress'); if (dp) dp.style.width = c && c.kind === 'station' && Player.state === 'playing' ? '100%' : '0'; return; }
      const d = isFinite(el.duration) ? el.duration : (c.duration || 0);
      const frac = d ? el.currentTime / d : 0;
      const seek = $('np-seek');
      if (seek && !seek.dragging) { seek.value = Math.round(frac * 1000); seek.style.setProperty('--val', (frac * 100) + '%'); }
      $('np-cur').textContent = fmtTime(el.currentTime);
      $('np-dur').textContent = fmtTime(d);
      const dp = $('dock-progress'); if (dp) dp.style.width = (frac * 100) + '%';
    }
    function updateDock() {
      const dock = $('dock');
      if (!dock) return;
      const meta = currentMeta();
      const show = !!meta && currentTab !== 'music';
      dock.classList.toggle('hidden', !show);
      if (!meta) return;
      const key = meta.artwork || meta.sub + meta.title;
      if (dock.dataset.key !== key) { dock.dataset.key = key; $('dock-art').innerHTML = artHtml(meta, false); }
      $('dock-title').textContent = meta.title;
      $('dock-sub').textContent = meta.kind === 'station' ? (Player.np ? meta.artist + ' · ' : '') + meta.sub : meta.artist;
      $('dock-play').innerHTML = icon(Player.state === 'playing' || Player.state === 'loading' ? 'pause' : 'play');
    }
    function setMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const meta = currentMeta();
      if (!meta) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: meta.title, artist: meta.artist, album: meta.sub,
          artwork: meta.artwork ? [{ src: meta.artwork, sizes: '480x480', type: 'image/jpeg' }] : []
        });
        navigator.mediaSession.setActionHandler('play', () => Player.toggle());
        navigator.mediaSession.setActionHandler('pause', () => Player.toggle());
        navigator.mediaSession.setActionHandler('previoustrack', () => Player.prev());
        navigator.mediaSession.setActionHandler('nexttrack', () => Player.next());
        navigator.mediaSession.setActionHandler('stop', () => Player.stop());
      } catch (e) {}
    }
    function copyNowPlaying() {
      const meta = currentMeta();
      if (!meta) { showToast('Nothing is playing'); return; }
      const text = meta.kind === 'station' ? (Player.np ? `${Player.np.artist} - ${Player.np.title} (on ${meta.sub})` : `Listening to ${meta.sub}`) : `${meta.artist} - ${meta.title}` + (meta.track.permalink ? ' ' + meta.track.permalink : '');
      copyText(text, 'Copied: ' + text.slice(0, 60));
    }

    /* ---------- sleep timer ---------- */
    let sleepAt = 0, sleepTimer = null, sleepTicker = null;
    function toggleSleepMenu() { $('sleep-menu').classList.toggle('hidden'); }
    function setSleepTimer(min) {
      $('sleep-menu').classList.add('hidden');
      clearTimeout(sleepTimer); clearInterval(sleepTicker);
      sleepAt = 0;
      $('np-sleep-btn').classList.toggle('on', !!min);
      if (!min) { setNpStatus(''); showToast('Sleep timer off'); return; }
      sleepAt = Date.now() + min * 60000;
      showToast(`Music will fade out in ${min} minutes`);
      setNpStatus('');
      sleepTicker = setInterval(() => { if (!$('np-status').textContent || /Sleeping/.test($('np-status').textContent)) setNpStatus(''); }, 30000);
      sleepTimer = setTimeout(() => {
        const startVol = Player.volume;
        let step = 0;
        const fade = setInterval(() => {
          step++;
          [audioRaw, audioFx].forEach(a => a.volume = Math.max(0, startVol * (1 - step / 40)));
          if (step >= 40) {
            clearInterval(fade);
            if (Player.el && !Player.el.paused) Player.toggle();
            Player.setVolume(startVol);
            sleepAt = 0; clearInterval(sleepTicker);
            $('np-sleep-btn').classList.remove('on');
            setNpStatus('Sleep timer finished. Good night 🌙');
          }
        }, 200);
      }, min * 60000);
    }

    /* ---------- colour extraction & aurora ---------- */
    function mixColor(a, b) {
      const pa = parseColor(a), pb = parseColor(b);
      if (!pa || !pb) return a;
      return `rgb(${(pa[0] + pb[0]) >> 1}, ${(pa[1] + pb[1]) >> 1}, ${(pa[2] + pb[2]) >> 1})`;
    }
    const colorCanvas = document.createElement('canvas');
    function parseColor(c) {
      const ctx = colorCanvas.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillStyle = c;
      const v = ctx.fillStyle;
      if (v.startsWith('#')) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
      const m = v.match(/\d+(\.\d+)?/g);
      return m ? m.slice(0, 3).map(Number) : null;
    }
    function extractPalette(url) {
      return new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        const t = setTimeout(() => resolve(null), 6000);
        img.onload = () => {
          clearTimeout(t);
          try {
            const c = document.createElement('canvas'); c.width = c.height = 32;
            const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 32, 32);
            const px = ctx.getImageData(0, 0, 32, 32).data;
            const buckets = new Map();
            for (let i = 0; i < px.length; i += 4) {
              const r = px[i], g = px[i + 1], b = px[i + 2];
              const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2 / 255, s = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
              if (l < 0.12 || l > 0.92) continue;
              let h = 0;
              if (max !== min) { const d = max - min; h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
              const key = Math.round(h / 24);
              const cur = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, s: 0 };
              cur.n++; cur.r += r; cur.g += g; cur.b += b; cur.s += s;
              buckets.set(key, cur);
            }
            const ranked = [...buckets.values()].map(v => ({ ...v, score: v.n * (0.35 + v.s / v.n) })).sort((a, b) => b.score - a.score);
            if (!ranked.length) return resolve(null);
            const boost = v => { let r = v.r / v.n, g = v.g / v.n, b = v.b / v.n; const m = Math.max(r, g, b, 1), k = Math.min(1.6, 225 / m); return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`; };
            const cols = ranked.slice(0, 3).map(boost);
            while (cols.length < 3) cols.push(cols[0]);
            resolve(cols);
          } catch (e) { resolve(null); } // tainted canvas: host does not allow CORS
        };
        img.onerror = () => { clearTimeout(t); resolve(null); };
        img.src = url;
      });
    }
    function applyPalette() {
      const p = Player.palette || [cssVar('--accent') || '#5eead4', cssVar('--accent-2') || '#a78bfa', '#60a5fa'];
      const root = document.documentElement;
      root.style.setProperty('--np-c1', p[0]);
      root.style.setProperty('--np-c2', p[1]);
      auroraColors = p.map(c => parseColor(c) || [94, 234, 212]);
    }
    let auroraColors = [[94, 234, 212], [167, 139, 250], [96, 165, 250]];
    let auroraDisplayed = auroraColors.map(c => c.slice());
    let vizBars = new Float32Array(48), vizPeaks = new Float32Array(48), musicLevel = 0, lastMusicFrame = 0;
    function resizeMusicCanvases() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const a = $('np-aurora'), w = $('np-waves'), v = $('np-viz');
      // The aurora is made only of soft gradients, so a lower resolution scales up smoothly and stays cheap.
      if (a && a.clientWidth) { a.width = Math.max(120, Math.round(a.clientWidth * 0.3)); a.height = Math.max(120, Math.round(a.clientHeight * 0.3)); }
      if (w && w.clientWidth) { w.width = Math.round(w.clientWidth * dpr); w.height = Math.round(w.clientHeight * dpr); }
      if (v && v.clientWidth) { v.width = Math.round(v.clientWidth * dpr); v.height = Math.round(v.clientHeight * dpr); }
    }
    function audioLevel(t, dt) {
      const playing = Player.state === 'playing';
      const k = 1 - Math.pow(0.001, dt);      // frame-rate independent easing
      if (playing && Player.usingFx && analyser) {
        analyser.getByteFrequencyData(analyserData);
        let sum = 0;
        for (let i = 0; i < 48; i++) {
          const v = analyserData[Math.min(analyserData.length - 1, Math.floor(Math.pow(i / 48, 1.6) * analyserData.length * 0.85))] / 255;
          vizBars[i] += (v - vizBars[i]) * (v > vizBars[i] ? Math.min(1, k * 2.2) : k * 0.9);
          sum += vizBars[i];
        }
        return sum / 48;
      }
      // Live streams can't be analysed cross-origin, so animate a smooth, music-like spectrum.
      const target = playing ? 1 : 0.05;
      const beat = playing ? 0.75 + 0.25 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 2.05)), 6) : 1;
      let sum = 0;
      for (let i = 0; i < 48; i++) {
        const x = i / 48;
        const env = Math.pow(1 - x, 0.85) * 0.8 + 0.2;
        const wave = 0.46 + 0.22 * Math.sin(t * 2.1 + i * 0.42) + 0.16 * Math.sin(t * 3.7 - i * 0.77) + 0.1 * Math.sin(t * 6.3 + i * 1.31);
        const v = Math.max(0.03, target * env * wave * beat);
        vizBars[i] += (v - vizBars[i]) * (v > vizBars[i] ? Math.min(1, k * 1.6) : k * 0.7);
        sum += vizBars[i];
      }
      return sum / 48;
    }
    const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
    const lighten = (c, n) => [Math.min(255, c[0] + n), Math.min(255, c[1] + n), Math.min(255, c[2] + n)];
    function drawMusicFrame(now) {
      requestAnimationFrame(drawMusicFrame);
      if (currentTab !== 'music' || document.hidden) { lastMusicFrame = 0; return; }
      const dt = lastMusicFrame ? Math.min(0.1, (now - lastMusicFrame) / 1000) : 1 / 60;
      lastMusicFrame = now;
      const still = document.body.classList.contains('reduce-motion');
      const t = still ? 10 : now / 1000;
      const raw = audioLevel(t, dt);
      musicLevel += (raw - musicLevel) * (1 - Math.pow(0.02, dt));   // smooth the overall energy
      const level = musicLevel;
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) auroraDisplayed[i][k] += (auroraColors[i][k] - auroraDisplayed[i][k]) * Math.min(1, dt * 1.8);

      // 1) aurora curtains: soft, wide bands that rise behind the player
      const a = $('np-aurora');
      if (a && a.width) {
        const ctx = a.getContext('2d'), w = a.width, h = a.height;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#050811'; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
          const col = auroraDisplayed[i % 3];
          const base = h * (0.34 + i * 0.1), amp = h * (0.06 + level * 0.12 + i * 0.012);
          const height = h * (0.22 + level * 0.14);
          const pts = [];
          for (let x = -w * 0.05; x <= w * 1.05; x += w / 48) {
            const y = base + Math.sin(x / w * Math.PI * (1.2 + i * 0.45) + t * (0.22 + i * 0.06) + i * 1.3) * amp + Math.sin(x / w * Math.PI * 3.6 - t * 0.4 + i) * amp * 0.3;
            pts.push([x, y]);
          }
          // curtain: a band that fades upward from the wave line
          const g = ctx.createLinearGradient(0, base - height - amp, 0, base + amp);
          g.addColorStop(0, rgba(col, 0));
          g.addColorStop(0.75, rgba(col, 0.18 + level * 0.22));
          g.addColorStop(1, rgba(lighten(col, 40), 0.32 + level * 0.3));
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1] - height);
          for (const [x, y] of pts) ctx.lineTo(x, y - height * (0.7 + 0.3 * Math.sin(x / w * 7 + t * 0.6 + i)));
          for (let j = pts.length - 1; j >= 0; j--) ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.closePath();
          ctx.fillStyle = g; ctx.fill();
        }
      }

      // 2) sound waves: thin, sharp lines that ripple with the music
      const wv = $('np-waves');
      if (wv && wv.width) {
        const ctx = wv.getContext('2d'), w = wv.width, h = wv.height;
        ctx.clearRect(0, 0, w, h);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const lines = 5;
        for (let i = 0; i < lines; i++) {
          const col = auroraDisplayed[i % 3];
          const mid = h * (0.62 + i * 0.045);
          const amp = h * (0.012 + level * (0.05 + i * 0.012));
          const freq = 1.6 + i * 0.55, speed = 0.55 + i * 0.18;
          const step = Math.max(4, w / 160);
          ctx.beginPath();
          let px = 0, py = mid;
          for (let x = 0; x <= w + step; x += step) {
            const fade = Math.sin(Math.min(1, x / w) * Math.PI);   // calmer at the edges
            const y = mid + fade * amp * (Math.sin(x / w * Math.PI * 2 * freq + t * speed + i * 0.9) + 0.35 * Math.sin(x / w * Math.PI * 2 * freq * 2.3 - t * speed * 1.7));
            if (x === 0) ctx.moveTo(x, y); else ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
            px = x; py = y;
          }
          const g = ctx.createLinearGradient(0, 0, w, 0);
          g.addColorStop(0, rgba(col, 0));
          g.addColorStop(0.5, rgba(lighten(col, 50), 0.28 + level * 0.4 - i * 0.03));
          g.addColorStop(1, rgba(col, 0));
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          ctx.strokeStyle = g;
          ctx.globalAlpha = 0.18; ctx.lineWidth = 7 * dpr; ctx.stroke();   // soft glow
          ctx.globalAlpha = 1; ctx.lineWidth = (1.2 + (i === 0 ? 0.8 : 0)) * dpr; ctx.stroke();
        }
      }

      // 3) spectrum bars with falling peak caps
      const v = $('np-viz');
      if (v && v.width) {
        const ctx = v.getContext('2d'), w = v.width, h = v.height, n = 48;
        ctx.clearRect(0, 0, w, h);
        const gap = w / n * 0.38, bw = w / n - gap;
        const c1 = auroraDisplayed[0], c2 = auroraDisplayed[1];
        for (let i = 0; i < n; i++) {
          const val = Math.min(1, vizBars[i] * 1.15);
          vizPeaks[i] = Math.max(val, vizPeaks[i] - dt * 0.35);
          const bh = Math.max(h * 0.05, val * h * 0.86);
          const k = i / n;
          const col = [c1[0] * (1 - k) + c2[0] * k, c1[1] * (1 - k) + c2[1] * k, c1[2] * (1 - k) + c2[2] * k];
          const x = i * (bw + gap) + gap / 2, y = h - bh;
          const g = ctx.createLinearGradient(0, y, 0, h);
          g.addColorStop(0, rgba(lighten(col, 40), 0.55 + val * 0.45));
          g.addColorStop(1, rgba(col, 0.15));
          ctx.fillStyle = g;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, Math.min(bw / 2, 5)); else ctx.rect(x, y, bw, bh);
          ctx.fill();
          const py = h - Math.max(h * 0.05, vizPeaks[i] * h * 0.86) - 4 * (window.devicePixelRatio || 1);
          ctx.fillStyle = rgba(lighten(col, 70), 0.35 + vizPeaks[i] * 0.5);
          ctx.fillRect(x, py, bw, Math.max(2, bw * 0.22));
        }
      }
    }

    /* ---------- library panel ---------- */
    let libTab = 'radio', stationFilter = 'all', trackFilter = 'trending';
    let currentStationList = [];
    let searchResults = [], searchActive = false, trackResults = [], tracksLoadedFor = '', tracksLoading = false;
    function setLibTab(t) {
      libTab = t;
      document.querySelectorAll('[data-lib]').forEach(b => b.classList.toggle('active', b.dataset.lib === t));
      const ph = { radio: 'Search stations worldwide…', songs: 'Search any song or artist…', tracks: 'Search indie tracks on Audius…', files: 'Filter your files…', history: 'Filter history…' };
      $('lib-search').placeholder = ph[t];
      $('lib-search').value = '';
      searchActive = false;
      renderLib();
    }
    function renderChips() {
      const box = $('lib-chips');
      if (libTab === 'radio') box.innerHTML = STATION_FILTERS.map(([k, l]) => `<button class="chip ${stationFilter === k && !searchActive ? 'active' : ''}" onclick="stationFilter='${k}';searchActive=false;$('lib-search').value='';renderLib()">${l}</button>`).join('');
      else if (libTab === 'songs') box.innerHTML = songChipsHtml();
      else if (libTab === 'tracks') box.innerHTML = TRACK_FILTERS.map(([k, l]) => `<button class="chip ${trackFilter === k && !searchActive ? 'active' : ''}" onclick="trackFilter='${k.replace(/'/g, "\\'")}';searchActive=false;$('lib-search').value='';tracksLoadedFor='';renderLib()">${l}</button>`).join('');
      else if (libTab === 'files') box.innerHTML = `<button class="chip" onclick="$('file-input').click()">${icon('upload', 'sm')}Add files</button>` + (fileTracks.length ? `<button class="chip" onclick="Player.playQueue(fileTracks,0)">${icon('play', 'sm')}Play all</button><button class="chip" onclick="Player.shuffle=true;$('np-shuffle').classList.add('on');Player.playQueue(fileTracks,Math.floor(Math.random()*fileTracks.length))">${icon('shuffle', 'sm')}Shuffle</button>` : '');
      else box.innerHTML = `<button class="chip" onclick="if(confirm('Clear your listening history?')){store.setJson('nx_music_history',[]);renderLib()}">${icon('trash', 'sm')}Clear history</button>`;
    }
    function stationRowHtml(s, i) {
      const active = Player.current && Player.current.id === s.id;
      const fav = getFavs().includes(s.id);
      return `<div class="st-row ${active ? 'active' : ''}" role="button" tabindex="0" onclick="playStation('${s.id}')" onkeydown="if(event.key==='Enter')playStation('${s.id}')">
        <span class="logo">${stationLogoHtml(s)}</span>
        <span class="grow"><span class="nm truncate" style="display:block">${escapeHtml(s.name)}</span><span class="sub truncate" style="display:block">${escapeHtml(s.tag || '')}</span></span>
        <span class="side">${active ? `<span class="eq ${Player.state === 'playing' ? '' : 'paused'}"><i></i><i></i><i></i></span>` : ''}
        <button class="fav ${fav ? 'on' : ''}" onclick="event.stopPropagation();${s.rbUuid ? `saveCustom('${s.id}');` : ''}toggleFav('${s.id}')" aria-label="Favourite">${icon('heart', 'sm')}</button></span></div>`;
    }
    function saveCustom(id) {
      const s = searchResults.find(x => x.id === id) || store.json('nx_recent_custom', []).find(x => x.id === id);
      if (!s) return;
      const custom = store.json('nx_custom_stations', []);
      if (!custom.some(x => x.id === id)) { custom.unshift(s); store.setJson('nx_custom_stations', custom.slice(0, 30)); }
    }
    function trackRowHtml(t, i, listName) {
      const active = Player.current && Player.current.id === t.id;
      const art = t.artwork ? `<img src="${escapeHtml(t.artwork)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="logo-tile" style="background:linear-gradient(135deg, ${hashColor(t.title)}, ${hashColor(t.artist, 60, 30)})"><span class="l1">${escapeHtml(t.title.slice(0, 1).toUpperCase())}</span></div>`;
      return `<div class="st-row ${active ? 'active' : ''}" role="button" tabindex="0" onclick="playTrackFrom('${listName}',${i})" onkeydown="if(event.key==='Enter')playTrackFrom('${listName}',${i})">
        <span class="logo">${art}</span>
        <span class="grow"><span class="nm truncate" style="display:block">${escapeHtml(t.title)}</span><span class="sub truncate" style="display:block">${escapeHtml(t.artist)}</span></span>
        <span class="side">${active ? `<span class="eq ${Player.state === 'playing' ? '' : 'paused'}"><i></i><i></i><i></i></span>` : `<span class="mono faint" style="font-size:11px">${t.duration ? fmtTime(t.duration) : ''}</span>`}
        ${listName === 'files' ? `<button class="fav" onclick="deleteFileTrack('${t.id}', event)" aria-label="Remove">${icon('trash', 'sm')}</button>` : ''}</span></div>`;
    }
    async function loadTracks() {
      const key = searchActive ? 'q:' + $('lib-search').value.trim() : 'f:' + trackFilter;
      if (tracksLoadedFor === key || tracksLoading) return;
      tracksLoading = true;
      $('lib-body').innerHTML = '<div class="empty"><span class="spinner"></span><div style="margin-top:8px">Loading tracks from Audius…</div></div>';
      try {
        let data;
        if (searchActive) data = await audiusFetch('/tracks/search?query=' + encodeURIComponent($('lib-search').value.trim()));
        else if (trackFilter === 'trending') data = await audiusFetch('/tracks/trending?time=week');
        else data = await audiusFetch('/tracks/trending?time=month&genre=' + encodeURIComponent(trackFilter));
        trackResults = (data || []).filter(t => t && t.is_streamable !== false).slice(0, 40).map(audiusToTrack);
        tracksLoadedFor = key;
      } catch (e) {
        trackResults = [];
        tracksLoadedFor = '';
        tracksLoading = false;
        if (libTab === 'tracks') $('lib-body').innerHTML = `<div class="empty">Couldn't reach Audius (${escapeHtml(e.message)}).<br><button class="btn sm" style="margin-top:10px" onclick="renderLib()">Try again</button></div>`;
        return;
      }
      tracksLoading = false;
      if (libTab === 'tracks') renderLib();
    }
    function renderLib() {
      const body = $('lib-body');
      if (!body) return;
      renderChips();
      const q = $('lib-search').value.trim().toLowerCase();
      if (libTab === 'radio') {
        if (searchActive) {
          currentStationList = searchResults;
          body.innerHTML = `<div class="group-label">Worldwide results</div>` + (searchResults.length ? searchResults.map(stationRowHtml).join('') : '<div class="empty">No stations found.</div>');
          return;
        }
        const favs = getFavs();
        let list = allStations();
        if (stationFilter === 'fav') list = favs.map(id => findStation(id)).filter(Boolean);
        else if (stationFilter !== 'all') list = list.filter(s => (s.genres || []).includes(stationFilter));
        currentStationList = list;
        let html = '';
        if (stationFilter === 'all') {
          const favList = favs.map(id => findStation(id)).filter(Boolean);
          if (favList.length) html += `<div class="group-label">Favourites</div>` + favList.map(stationRowHtml).join('');
          const xmasFirst = typeof seasonActive === 'function' && seasonActive();
          const isX = s => (s.genres || []).includes('xmas');
          if (xmasFirst) html += `<div class="group-label">🎄 Christmas radio</div>` + STATIONS.filter(s => isX(s) && !favs.includes(s.id)).map(stationRowHtml).join('');
          html += `<div class="group-label">UK & featured</div>` + STATIONS.filter(s => !favs.includes(s.id) && (!xmasFirst || !isX(s))).map(stationRowHtml).join('');
          const recent = store.json('nx_recent_custom', []).filter(s => !favs.includes(s.id));
          if (recent.length) html += `<div class="group-label">Recently found</div>` + recent.map(stationRowHtml).join('');
        } else html = list.length ? list.map(stationRowHtml).join('') : `<div class="empty">${stationFilter === 'fav' ? 'Tap the ♥ on any station to save it here.' : 'No stations in this group.'}</div>`;
        body.innerHTML = html;
      } else if (libTab === 'songs') {
        renderSongs();
      } else if (libTab === 'tracks') {
        const key = searchActive ? 'q:' + $('lib-search').value.trim() : 'f:' + trackFilter;
        if (tracksLoadedFor !== key) { loadTracks(); return; }
        body.innerHTML = trackResults.length ? `<div class="group-label">${searchActive ? 'Search results' : 'Free full tracks via Audius'}</div>` + trackResults.map((t, i) => trackRowHtml(t, i, 'tracks')).join('') : '<div class="empty">No tracks found.</div>';
      } else if (libTab === 'files') {
        const list = fileTracks.map((t, i) => ({ t, i })).filter(x => !q || (x.t.title + ' ' + x.t.artist).toLowerCase().includes(q));
        body.innerHTML = `<label class="drop-zone" id="drop-zone" style="display:block;margin:6px 2px 8px">${icon('upload', 'lg')}<div style="font-weight:700;margin-top:6px">Drop audio files here</div><div style="font-size:12px">or click to browse · MP3, M4A, WAV, OGG, FLAC · saved in this browser</div></label>` +
          (list.length ? list.map(x => trackRowHtml(x.t, x.i, 'files')).join('') : '<div class="empty">Your library is empty.</div>');
        $('drop-zone').onclick = () => $('file-input').click();
      } else {
        const h = store.json('nx_music_history', []).filter(e => !q || (e.title + ' ' + e.artist + ' ' + (e.station || '')).toLowerCase().includes(q));
        body.innerHTML = h.length ? h.map(e => {
          const art = e.artwork ? `<img src="${escapeHtml(e.artwork)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="ph" style="display:grid;place-items:center">${icon(e.type === 'station' ? 'radio' : 'music', 'sm')}</div>`;
          const click = e.stationId ? `onclick="playStation('${e.stationId}')" style="cursor:pointer"` : '';
          return `<div class="hist-row" ${click}>${art}<div class="grow"><div class="t truncate">${escapeHtml(e.title)}</div><div class="a truncate">${escapeHtml(e.artist || '')}${e.station ? ' · ' + escapeHtml(e.station) : ''}</div></div><time>${timeAgo(e.at)}</time></div>`;
        }).join('') : '<div class="empty">Songs and stations you play will show up here. Song titles are picked up from live radio where the station shares them.</div>';
      }
    }
    async function runLibSearch() {
      const q = $('lib-search').value.trim();
      if (libTab === 'files' || libTab === 'history') { renderLib(); return; }
      if (libTab === 'songs') { if (q) { songMode = 'search'; songArtist = q; } else if (songMode === 'search') songMode = 'chart'; renderLib(); return; }
      if (!q) { searchActive = false; renderLib(); return; }
      searchActive = true;
      if (libTab === 'tracks') { tracksLoadedFor = ''; renderLib(); return; }
      $('lib-body').innerHTML = '<div class="empty"><span class="spinner"></span><div style="margin-top:8px">Searching 50,000+ stations…</div></div>';
      renderChips();
      try {
        const rows = await rbQuery('/json/stations/search?' + new URLSearchParams({ name: q, limit: '40', hidebroken: 'true', order: 'clickcount', reverse: 'true' }));
        const seen = new Set();
        searchResults = rows.filter(r => { const k = normalizeStationName(r.name); if (seen.has(k)) return false; seen.add(k); return true; }).map(rbToStation);
      } catch (e) { searchResults = []; $('lib-body').innerHTML = `<div class="empty">The station directory is unreachable right now.</div>`; return; }
      renderLib();
    }

    function initMusic() {
      const fi = document.createElement('input');
      fi.type = 'file'; fi.accept = 'audio/*'; fi.multiple = true; fi.id = 'file-input'; fi.className = 'hidden';
      fi.onchange = () => { addFiles(fi.files); fi.value = ''; };
      document.body.appendChild(fi);
      const lib = $('music-lib');
      ['dragenter', 'dragover'].forEach(ev => lib.addEventListener(ev, e => { e.preventDefault(); $('drop-zone')?.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => lib.addEventListener(ev, e => { e.preventDefault(); $('drop-zone')?.classList.remove('over'); }));
      lib.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) { if (libTab !== 'files') setLibTab('files'); addFiles(e.dataTransfer.files); } });
      let searchDebounce;
      $('lib-search').addEventListener('input', () => {
        clearTimeout(searchDebounce);
        if (libTab === 'files' || libTab === 'history') { renderLib(); return; }
        if (!$('lib-search').value.trim() && searchActive) { searchActive = false; renderLib(); return; }
        searchDebounce = setTimeout(runLibSearch, 650);
      });
      const vol = $('np-volume');
      vol.addEventListener('input', () => Player.setVolume(vol.value / 100));
      const seek = $('np-seek');
      seek.addEventListener('pointerdown', () => seek.dragging = true);
      seek.addEventListener('input', () => { seek.style.setProperty('--val', (seek.value / 10) + '%'); });
      seek.addEventListener('change', () => {
        seek.dragging = false;
        const el = Player.el;
        if (el && isFinite(el.duration)) el.currentTime = seek.value / 1000 * el.duration;
      });
      document.addEventListener('click', e => { if (!e.target.closest('#sleep-menu') && !e.target.closest('#np-sleep-btn')) $('sleep-menu').classList.add('hidden'); });
      Player.setVolume(parseFloat(store.get('nx_volume', '0.8')));
      applyPalette();
      refreshFileTracks();
      requestAnimationFrame(drawMusicFrame);
      updateNowPlayingUI();
      // iOS/Safari: unlock both audio elements on the first gesture so later async play() calls are allowed.
      const unlock = () => {
        [audioRaw, audioFx].forEach(a => { if (!a.src) { try { a.muted = true; const p = a.play(); if (p && p.catch) p.catch(() => {}); a.pause(); a.muted = Player.muted; } catch (e) {} } });
        window.removeEventListener('pointerdown', unlock, true);
      };
      window.addEventListener('pointerdown', unlock, true);
    }
