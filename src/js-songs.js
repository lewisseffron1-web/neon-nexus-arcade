
    /* =========================================================
       7b. SONGS: charts + artist search (30s previews), full songs via YouTube's embedded player
    ========================================================= */
    const SONG_ARTISTS = ['Travis Scott', 'Drake', 'Kendrick Lamar', 'Central Cee', 'Taylor Swift', 'The Weeknd', 'Playboi Carti', 'SZA', 'Sabrina Carpenter', 'Billie Eilish', 'Future', 'Dave', 'Lil Baby', 'Juice WRLD', 'Eminem', 'Dua Lipa'];
    let fullSongsOn = store.get('nx_full_songs', '1') === '1';
    function setFullSongs(on) {
      fullSongsOn = on; store.set('nx_full_songs', on ? '1' : '0');
      if (!on && Player.current && Player.current.source === 'youtube') Player.stop();
      if (libTab === 'songs') renderLib();
    }
    let songMode = 'chart', songArtist = '', songResults = [], songArtistsFound = [], songLoadedFor = '', songLoading = false, songError = '';

    async function songApi(params) {
      if (serverAvailable) {
        try {
          const d = await fetchJson('/api/music?' + new URLSearchParams(params), 12000);
          if (d && d.ok) return d;
        } catch (e) { /* fall through to iTunes */ }
      }
      // No server (downloaded copy) or server error: the iTunes Search API allows browser requests.
      const term = params.q || params.name || 'top hits';
      const attr = params.mode === 'artist' ? '&attribute=artistTerm' : '';
      const d = await fetchJson('https://itunes.apple.com/search?media=music&entity=song&limit=50' + attr + '&term=' + encodeURIComponent(term), 12000);
      return { ok: true, tracks: (d.results || []).filter(r => r.previewUrl).map(r => ({
        id: 'it-' + r.trackId, title: r.trackName, artist: r.artistName, album: r.collectionName || '',
        cover: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb'), preview: r.previewUrl,
        duration: Math.round((r.trackTimeMillis || 0) / 1000), explicit: r.trackExplicitness === 'explicit'
      })) };
    }
    function toSongTrack(s) {
      return { kind: 'track', source: s.id.startsWith('it-') ? 'itunes' : 'deezer', id: s.id, title: s.title + (s.version ? ' ' + s.version : ''), artist: s.artist, album: s.album, artwork: s.cover, preview: s.preview, duration: 30, fullDuration: s.duration, explicit: s.explicit };
    }
    async function loadSongs() {
      const key = songMode + ':' + (songMode === 'chart' ? '' : songArtist);
      if (songLoadedFor === key || songLoading) return;
      songLoading = true; songError = '';
      $('lib-body').innerHTML = '<div class="empty"><span class="spinner"></span><div style="margin-top:8px">Loading songs…</div></div>';
      try {
        let tracks = [], artists = [];
        if (songMode === 'chart') tracks = (await songApi({ mode: 'chart' })).tracks;
        else if (songMode === 'artist') {
          let id = null;
          if (serverAvailable) {
            try { const a = await fetchJson('/api/music?' + new URLSearchParams({ mode: 'artists', q: songArtist }), 10000); artists = (a && a.artists) || []; } catch (e) {}
            const best = artists.find(a => a.name.toLowerCase() === songArtist.toLowerCase()) || artists[0];
            if (best) id = best.id;
          }
          tracks = id ? (await songApi({ mode: 'artist', id, name: songArtist })).tracks : (await songApi({ mode: 'artist', q: songArtist })).tracks;
          if (!id) tracks = tracks.filter(t => t.artist.toLowerCase().includes(songArtist.toLowerCase().split(' ')[0]));
        } else {
          const [res, a] = await Promise.all([
            songApi({ mode: 'search', q: songArtist }),
            serverAvailable ? fetchJson('/api/music?' + new URLSearchParams({ mode: 'artists', q: songArtist }), 10000).catch(() => null) : null
          ]);
          tracks = res.tracks; artists = (a && a.artists) || [];
        }
        songResults = (tracks || []).map(toSongTrack);
        songArtistsFound = artists.slice(0, 6);
        songLoadedFor = key;
      } catch (e) {
        songResults = []; songLoadedFor = ''; songError = e.message || 'unavailable';
      }
      songLoading = false;
      if (libTab === 'songs') renderLib();
    }
    function songRowHtml(t, i) {
      const active = Player.current && (Player.current.id === t.id || Player.current.id === 'yt:' + t.id);
      const isFull = active && Player.current.source === 'youtube';
      return `<div class="st-row ${active ? 'active' : ''}" role="button" tabindex="0" onclick="playSong(${i})" onkeydown="if(event.key==='Enter')playSong(${i})">
        <span class="logo"><img src="${escapeHtml(t.artwork)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>
        <span class="grow" style="min-width:0"><span class="nm truncate" style="display:block">${escapeHtml(t.title)}${t.explicit ? ' <span class="exp">E</span>' : ''}</span><span class="sub truncate" style="display:block">${escapeHtml(t.artist)}${t.album ? ' · ' + escapeHtml(t.album) : ''}</span></span>
        <span class="side">${active ? `<span class="eq ${Player.state === 'playing' ? '' : 'paused'}"><i></i><i></i><i></i></span>` : `<span class="mono faint" style="font-size:11px">${t.fullDuration ? fmtTime(t.fullDuration) : ''}</span>`}
 ${fullSongsOn ? `<button class="full-btn ${isFull ? 'on' : ''}" onclick="event.stopPropagation();playFullSong(${i})" title="Play the full song">${icon('play', 'sm')}Full</button>` : ''}</span></div>`;
    }
    function renderSongs() {
      const body = $('lib-body');
      const key = songMode + ':' + (songMode === 'chart' ? '' : songArtist);
      if (songLoadedFor !== key) { if (songError && !songLoading) { body.innerHTML = `<div class="empty">Couldn't load songs (${escapeHtml(songError)}).<br><button class="btn sm" style="margin-top:10px" onclick="songError='';renderLib()">Try again</button></div>`; return; } loadSongs(); return; }
      let html = '';
      if (songMode === 'search' && songArtistsFound.length) {
        html += `<div class="group-label">Artists</div><div class="artist-strip">` + songArtistsFound.map((a, i) => `<button class="artist-pill" onclick="openSongArtist(songArtistsFound[${i}].name)"><img src="${escapeHtml(a.picture)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="truncate">${escapeHtml(a.name)}</span></button>`).join('') + `</div>`;
      }
      const label = songMode === 'chart' ? 'Top chart right now' : songMode === 'artist' ? songArtist + ' · top songs' : 'Songs';
      html += `<div class="group-label">${escapeHtml(label)}</div><div class="songs-note">${icon('music', 'sm')}<span>${fullSongsOn ? 'Tap a song for a 30-second preview, or <b>Full</b> to play the whole song.' : 'Tap a song to play a 30-second preview.'}</span></div>`;
      html += songResults.length ? songResults.map(songRowHtml).join('') : '<div class="empty">No songs found.</div>';
      body.innerHTML = html;
    }
    function openSongArtist(name) {
      songMode = 'artist'; songArtist = name; $('lib-search').value = '';
      renderLib();
    }
    function playSong(i) {
      Player.playQueue(songResults, i);
    }
    function songChipsHtml() {
      return `<button class="chip ${songMode === 'chart' ? 'active' : ''}" onclick="songMode='chart';$('lib-search').value='';renderLib()">${icon('trophy', 'sm')}Top chart</button>` +
        SONG_ARTISTS.map(a => `<button class="chip ${songMode === 'artist' && songArtist === a ? 'active' : ''}" onclick="openSongArtist('${a}')">${escapeHtml(a)}</button>`).join('');
    }

    /* ---- full songs: find the official upload, then play it in YouTube's own embedded player ---- */
    function ensureYtApi() {
      if (window.YT && YT.Player) return Promise.resolve();
      return withTimeout(new Promise((resolve, reject) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) {} resolve(); };
        loadScriptOnce('https://www.youtube.com/iframe_api').catch(reject);
      }), 12000, 'YouTube is unavailable on this network');
    }
    function scoreVideo(v, t) {
      const title = (v.title || '').toLowerCase(), author = (v.author || '').toLowerCase();
      const artist = t.artist.toLowerCase().split(/,|&| feat| x /)[0].trim();
      const song = t.title.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').trim();
      let s = 0;
      if (author.includes(artist) || author.endsWith('- topic') || author.includes('vevo')) s += 4;
      if (title.includes(song)) s += 4;
      if (title.includes(artist)) s += 1;
      if (/official (audio|video|music video)|audio/.test(title)) s += 1;
      if (/live|cover|reaction|karaoke|instrumental|slowed|sped up|reverb|8d|lyrics?|nightcore|remix/.test(title) && !/(live|remix|instrumental)/.test(song)) s -= 4;
      if (t.fullDuration && v.seconds) { const d = Math.abs(v.seconds - t.fullDuration); s += d < 8 ? 3 : d < 25 ? 1 : d > 90 ? -3 : 0; }
      return s;
    }
    async function findYouTubeVideo(t) {
      const cacheKey = (t.artist + '|' + t.title).toLowerCase();
      const cache = store.json('nx_yt_ids', {});
      if (cache[cacheKey]) return cache[cacheKey];
      const q = `${t.artist} ${t.title} official audio`;
      const attempts = [];
      // Each lookup gets a no-op catch so one that fails early isn't reported as unhandled while we wait.
      attempts.push = function (p) { p.catch(() => {}); return Array.prototype.push.call(this, p); };
      if (serverAvailable) attempts.push(fetchJson('/api/music/video?' + new URLSearchParams({ q }), 9000).then(d => { if (!d || !d.ok || !d.videos?.length) throw new Error('none'); return d.videos; }));
      try {
        const inst = await withTimeout(getInstances(), 6000);
        inst.inv.slice(0, 4).forEach(base => attempts.push(fetchJson(`${base}/api/v1/search?type=video&q=${encodeURIComponent(q)}`, 8000).then(list => {
          const v = (list || []).filter(x => x.videoId).map(x => ({ id: x.videoId, title: x.title, author: x.author, seconds: x.lengthSeconds }));
          if (!v.length) throw new Error('none'); return v;
        })));
        inst.piped.slice(0, 4).forEach(base => attempts.push(fetchJson(`${base}/search?filter=videos&q=${encodeURIComponent(q)}`, 8000).then(d => {
          const v = ((d && d.items) || []).filter(x => x.url && x.url.includes('v=')).map(x => ({ id: x.url.split('v=')[1].slice(0, 11), title: x.title, author: x.uploaderName, seconds: x.duration }));
          if (!v.length) throw new Error('none'); return v;
        })));
      } catch (e) {}
      if (!attempts.length) throw new Error('No video search available');
      const videos = await Promise.any(attempts).catch(() => { throw new Error('Could not find the full song right now'); });
      const ranked = videos.slice(0, 12).map(v => ({ v, s: scoreVideo(v, t) })).sort((a, b) => b.s - a.s);
      const ids = ranked.filter(x => x.s > 0).map(x => x.v.id);
      if (!ids.length) ids.push(videos[0].id);
      cache[cacheKey] = ids.slice(0, 3);
      const keys = Object.keys(cache); if (keys.length > 300) delete cache[keys[0]];
      store.setJson('nx_yt_ids', cache);
      return cache[cacheKey];
    }

    // A tiny wrapper so the YouTube player looks like an <audio> element to the Player.
    const ytEl = {
      p: null, ready: false, _paused: true, pending: null, timer: null,
      get paused() { return this._paused; },
      get currentTime() { try { return this.p && this.ready ? this.p.getCurrentTime() || 0 : 0; } catch (e) { return 0; } },
      set currentTime(v) { try { this.p && this.p.seekTo(v, true); } catch (e) {} },
      get duration() { try { const d = this.p && this.ready ? this.p.getDuration() : 0; return d > 0 ? d : NaN; } catch (e) { return NaN; } },
      set volume(v) { try { this.p && this.ready && this.p.setVolume(Math.round(v * 100)); } catch (e) {} },
      set muted(m) { try { if (this.p && this.ready) m ? this.p.mute() : this.p.unMute(); } catch (e) {} },
      play() { try { this.p && this.p.playVideo(); } catch (e) {} return Promise.resolve(); },
      pause() { try { this.p && this.p.pauseVideo(); } catch (e) {} this._paused = true; },
      stop() {
        clearInterval(this.timer); this.timer = null;
        if (this.pending) { this.pending('cancel'); this.pending = null; }
        try { this.p && this.ready && this.p.stopVideo(); } catch (e) {}
        this._paused = true;
        $('np-yt-wrap')?.classList.add('hidden');
        $('np-art')?.classList.remove('hidden');
      },
      async load(videoId) {
        await ensureYtApi();
        $('np-art').classList.add('hidden');
        $('np-yt-wrap').classList.remove('hidden');
        return new Promise(resolve => {
          this.pending = resolve;
          const timeout = setTimeout(() => { if (this.pending === resolve) { this.pending = null; resolve(this.ready ? 'blocked' : false); } }, 12000);
          const done = r => { clearTimeout(timeout); if (this.pending === resolve) { this.pending = null; resolve(r); } };
          this._done = done;
          const startVideo = () => {
            this.p.setVolume(Math.round(Player.volume * 100));
            Player.muted ? this.p.mute() : this.p.unMute();
            this.p.loadVideoById(videoId);
          };
          if (this.p && this.ready) { startVideo(); return; }
          if (this.p) return; // still initialising; onReady will start it
          this.p = new YT.Player('np-yt', {
            width: '100%', height: '100%', videoId,
            playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0, origin: location.origin && location.origin !== 'null' ? location.origin : undefined },
            events: {
              onReady: () => { this.ready = true; this.p.setVolume(Math.round(Player.volume * 100)); Player.muted ? this.p.mute() : this.p.unMute(); this.p.playVideo(); },
              onStateChange: e => this.onState(e.data),
              onError: e => this.onError(e.data)
            }
          });
        });
      },
      onState(s) {
        if (s === 1) { // playing
          this._paused = false;
          if (this._done) { this._done(true); this._done = null; }
          if (Player.el === this && Player.state !== 'playing') Player.setState('playing', '');
          clearInterval(this.timer);
          this.timer = setInterval(() => { if (Player.el === this) updateProgress(); }, 500);
        } else if (s === 2) { // paused
          this._paused = true;
          if (Player.el === this && Player.state === 'playing') Player.setState('paused');
        } else if (s === 0) { // ended
          this._paused = true; clearInterval(this.timer);
          if (Player.el === this) Player.onEnded();
        }
      },
      onError() {
        if (this._done) { this._done(false); this._done = null; return; }
        if (Player.el === this) Player.fullSongFailed();
      }
    };

    async function playFullSong(i) {
      const s = songResults[i];
      if (!s || !fullSongsOn) return;
      Player.queue = songResults.map(x => ({ ...x, source: 'youtube', id: 'yt:' + x.id, base: x }));
      Player.qIndex = i;
      await Player.playTrack(Player.queue[i]);
    }
