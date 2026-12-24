
    /* =========================================================
       0c. RADIO STATIONS: Home, the search and parties list these before the Music tab's code is in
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

    function getFavs() { return store.json('nx_fav_stations', []); }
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

    // the two players the music runs on
    const audioRaw = new Audio();          // radio streams (no Web Audio, so any stream plays)
    const audioFx = new Audio();           // tracks + files, routed through the analyser
    audioRaw.preload = 'none';
    audioFx.preload = 'auto';
    audioFx.crossOrigin = 'anonymous';
    // iOS/Safari: a tap has to touch both once, or they may not start later. The Music tab's code can arrive after the tap.
    function unlockAudio() {
      [audioRaw, audioFx].forEach(a => { if (!a.src) { try { const muted = a.muted; a.muted = true; const p = a.play(); if (p && p.catch) p.catch(() => {}); a.pause(); a.muted = muted; } catch (e) {} } });
    }
    ['pointerdown', 'click'].forEach(ev => window.addEventListener(ev, unlockAudio, { once: true, capture: true }));
