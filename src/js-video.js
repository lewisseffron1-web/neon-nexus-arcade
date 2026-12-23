
    /* =========================================================
       8. NEXUS PLAYER — custom video player for pasted links
    ========================================================= */
    function parseVideoUrl(raw) {
      const s = String(raw || '').trim();
      if (!s) return null;
      if (/^[\w-]{11}$/.test(s)) return { type: 'youtube', id: s, url: 'https://www.youtube.com/watch?v=' + s };
      if (/\s/.test(s)) return null;
      let u;
      try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
      const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
      let id = null, start = 0;
      if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
      else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
        if (u.searchParams.get('v')) id = u.searchParams.get('v');
        else { const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{11})/); if (m) id = m[2]; }
      }
      const t = u.searchParams.get('t') || u.searchParams.get('start');
      if (t) { const m = String(t).match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?/); if (m) start = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }
      if (id && /^[\w-]{11}$/.test(id)) return { type: 'youtube', id, start, url: 'https://www.youtube.com/watch?v=' + id };
      if (host === 'vimeo.com' || host === 'player.vimeo.com') { const m = u.pathname.match(/(?:^|\/)(\d{5,12})(?:\/|$)/); if (m) return { type: 'vimeo', id: m[1], url: 'https://vimeo.com/' + m[1] }; }
      const short = (host === 'vm.tiktok.com' || host === 'vt.tiktok.com') ? u.pathname.match(/^\/([\w-]{5,30})\/?$/) : host === 'tiktok.com' && u.pathname.match(/^\/t\/([\w-]{5,30})\/?$/);
      if (short) return { type: 'tiktok', id: short[1], short: true, title: 'TikTok video', url: 'https://vm.tiktok.com/' + short[1] + '/' };
      if (host === 'tiktok.com') { const m = u.pathname.match(/^(?:\/(@[\w.-]*)\/(?:video|photo)|\/player\/v1|\/embed(?:\/v2)?|\/v)\/(\d{15,22})(?:\.html)?\/?$/); if (m) return { type: 'tiktok', id: m[2], title: 'TikTok video', author: m[1] || '', url: `https://www.tiktok.com/${m[1] || '@'}/video/${m[2]}` }; }
      if (host === 'dailymotion.com' || host === 'dai.ly') { const m = u.pathname.match(/(?:\/video\/|^\/)([a-z0-9]{5,12})/i); if (m) return { type: 'dailymotion', id: m[1], url: 'https://www.dailymotion.com/video/' + m[1] }; }
      if (/\.(mp4|webm|ogv|ogg|mov|m4v|m3u8|mp3|m4a|wav)(\?|#|$)/i.test(u.pathname + u.search) || /\.m3u8/i.test(u.href)) return { type: 'direct', url: u.href, id: 'd-' + u.href };
      return { type: 'direct', url: u.href, id: 'd-' + u.href, guess: true };
    }

    const tiktokPlayer = id => `https://www.tiktok.com/player/v1/${id}?autoplay=1&description=1&music_info=1`;
    // The video's number. Links from the phone app are short, so TikTok is asked which video they mean; it only
    // answers through the proxy, because it doesn't let other sites' pages ask. '' when it can't be found.
    async function tiktokId(item) {
      if (!item.short) return item.id;
      const d = await fetchJson(viaProxy('https://www.tiktok.com/oembed?url=' + encodeURIComponent(item.url)), 8000).catch(() => null);
      return d && /^\d{15,22}$/.test(d.embed_product_id) ? d.embed_product_id : '';
    }

    const VideoPlayer = {
      engine: 'auto', item: null, mode: null, // mode: 'direct' | 'embed'
      hls: null, yt: null, ytReady: false, ytTimer: null, idleTimer: null, token: 0,
      speedSteps: [1, 1.25, 1.5, 1.75, 2, 0.5, 0.75], speedIdx: 0, loop: false, ambientRaf: null,
      queue: store.json('nx_vqueue', []), history: store.json('nx_vhistory', []),

      setEngine(e) {
        this.engine = e;
        document.querySelectorAll('#engine-seg button').forEach(b => b.classList.toggle('active', b.dataset.engine === e));
        store.set('nx_vengine', e);
        if (this.item) this.load(this.item);
      },
      status(msg, spinner) { $('vstatus').innerHTML = msg ? (spinner ? '<span class="spinner" style="width:14px;height:14px"></span>' : '') + escapeHtml(msg) : ''; },
      loadFromInput() {
        this.ytMethod = 0;
        const raw = $('video-url').value;
        const item = parseVideoUrl(raw);
        if (!item) { showToast('That does not look like a video link'); $('video-url').classList.add('shake'); setTimeout(() => $('video-url').classList.remove('shake'), 400); return; }
        this.load(item);
      },
      queueFromInput() {
        const item = parseVideoUrl($('video-url').value);
        if (!item) { showToast('Paste a link first'); return; }
        this.addToQueue(item);
        $('video-url').value = '';
      },
      addToQueue(item) {
        this.queue.push({ ...item, title: item.title || '', author: item.author || '' });
        store.setJson('nx_vqueue', this.queue.slice(0, 50));
        fetchVideoMeta(item).then(m => { const q = this.queue.find(x => x.id === item.id); if (q && m) { Object.assign(q, m); store.setJson('nx_vqueue', this.queue); renderVideoLists(); } });
        renderVideoLists();
        showToast('Added to Up next');
        if (!this.item) this.playNextInQueue();
      },
      playNextInQueue() {
        const next = this.queue.shift();
        store.setJson('nx_vqueue', this.queue);
        renderVideoLists();
        if (next) this.load(next);
      },

      teardown() {
        this.token++;
        const v = $('vid');
        if (this.hls) { try { this.hls.destroy(); } catch (e) {} this.hls = null; }
        try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
        if (this.yt) { try { this.yt.destroy(); } catch (e) {} this.yt = null; this.ytReady = false; }
        clearInterval(this.ytTimer);
        $('yt-host').classList.add('hidden');
        $('yt-host').innerHTML = '<div id="yt-frame"></div>';
        $('player').classList.remove('native');
        cancelAnimationFrame(this.ambientRaf);
        this.mode = null;
      },
      async load(item) {
        this.teardown();
        const token = this.token;
        this.item = item;
        $('player').classList.toggle('tall', item.type === 'tiktok');
        this.speedIdx = 0; $('vspeed').textContent = '1×';
        $('video-url').value = item.url;
        $('vcenter').innerHTML = '<span class="spinner" style="width:34px;height:34px;border-width:3px"></span>';
        $('vcenter').classList.remove('hidden');
        $('vengine').textContent = '…';
        const thumb = item.type === 'youtube' ? viaProxy(`https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`) : '';
        $('vposter').style.backgroundImage = thumb ? `url(${thumb})` : 'none';
        $('vposter').classList.toggle('hidden', !thumb);
        $('ambient-img').style.backgroundImage = thumb ? `url(${thumb})` : 'none';
        $('vid-title').textContent = item.title || (item.type === 'youtube' ? 'Loading…' : decodeURIComponent(item.url.split('/').pop().split('?')[0] || 'Video'));
        $('vid-author').textContent = item.author || (item.type === 'youtube' ? 'YouTube' : new URL(item.url).hostname);
        fetchVideoMeta(item).then(m => {
          if (!m || this.item !== item) return;
          Object.assign(item, m);
          $('vid-title').textContent = m.title; $('vid-author').textContent = m.author;
          this.saveHistory(item);
        });
        if (Player.state === 'playing') { Player.toggle(); showToast('Paused the music so you can watch'); }
        if (item.type === 'direct') { this.playDirect(item.url, token, 'Direct file'); this.saveHistory(item); return; }
        if (item.type === 'vimeo') { this.saveHistory(item); this.playNative(`https://player.vimeo.com/video/${item.id}?autoplay=1&dnt=1`, 'Vimeo player'); return; }
        if (item.type === 'dailymotion') { this.saveHistory(item); this.playNative(`https://www.dailymotion.com/embed/video/${item.id}?autoplay=1`, 'Dailymotion player'); return; }
        if (item.type === 'tiktok') { this.saveHistory(item); this.playTikTok(item, token); return; }
        this.saveHistory(item);
        this.status('Loading YouTube’s player…', true);
        this.playEmbed(item, token);
      },

      loadTikTok() {
        const item = parseVideoUrl($('tiktok-url').value);
        if (!item || item.type !== 'tiktok') { showToast('Paste a link to one TikTok video'); return; }
        $('tiktok-url').value = '';
        this.load(item);
        $('player').scrollIntoView({ block: 'center' });
      },
      async playTikTok(item, token) {
        this.mode = 'native';
        this.status('Finding that TikTok…', true);
        const id = await tiktokId(item);
        if (token !== this.token) return;
        this.status('');
        if (id) { this.playNative(tiktokPlayer(id), 'TikTok player'); return; }
        $('vcenter').innerHTML = '<div class="h2">Can’t open this short link</div><div class="muted" style="font-size:13px">Open it in a browser, then copy the full tiktok.com address from there.</div>';
      },

      // A direct file or stream in the site's own <video>.
      async playDirect(url, token, label) {
        this.mode = 'direct';
        const v = $('vid');
        v.classList.remove('hidden');
        $('vengine').textContent = label;
        this.status('');
        const cant = () => {
          if (token !== this.token) return;
          $('vcenter').innerHTML = '<div class="h2">Can’t play this one</div><div class="muted" style="font-size:13px">The link may not be a video, or its site doesn’t allow it here.</div>';
          $('vcenter').classList.remove('hidden');
        };
        v.onerror = cant;
        v.onplaying = () => $('vcenter').classList.add('hidden');
        if (/\.m3u8/i.test(url) && !v.canPlayType('application/vnd.apple.mpegurl')) {
          await loadScriptOnce('https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js').catch(() => loadScriptOnce('https://unpkg.com/hls.js@1/dist/hls.min.js')).catch(() => {});
          if (token !== this.token) return;
          if (!window.Hls || !Hls.isSupported()) { cant(); return; }
          this.hls = new Hls();
          this.hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) cant(); });
          this.hls.loadSource(url);
          this.hls.attachMedia(v);
        } else v.src = url;
        this.startAmbient();
        v.play().catch(e => { if (token === this.token && e.name === 'NotAllowedError') this.showBigPlay(); });
      },

      nativeYouTubeUrl(item, plainDomain) { return `https://www.${plainDomain ? 'youtube' : 'youtube-nocookie'}.com/embed/${item.id}?autoplay=1&rel=0&playsinline=1${item.start ? '&start=' + item.start : ''}`; },
      // Every way this site can show a YouTube video, tried in order by "Try another way".
      ytMethod: 0,
      tryAnotherWay() {
        const item = this.item;
        if (!item || item.type !== 'youtube') { showToast('Paste a YouTube link first'); return; }
        this.ytMethod = (this.ytMethod + 1) % 4;
        const m = this.ytMethod;
        if (m === 0) { showToast('Method 1 of 4: LS player'); this.load(item); return; }
        if (m === 3) { showToast('Method 4 of 4: opening on YouTube'); window.open('https://www.youtube.com/watch?v=' + item.id + (item.start ? '&t=' + item.start : ''), '_blank', 'noopener'); return; }
        this.teardown();
        this.playNative(this.nativeYouTubeUrl(item, m === 2), m === 2 ? 'YouTube player (standard)' : 'YouTube player (privacy)');
        showToast(`Method ${m + 1} of 4: ${m === 2 ? 'YouTube’s standard player' : 'YouTube’s privacy player'}`);
      },
      // Plays inside the site using the video site's own player and controls (YouTube, Vimeo, Dailymotion, TikTok).
      playNative(src, label) {
        if (this.yt) { try { this.yt.destroy(); } catch (e) {} this.yt = null; this.ytReady = false; }
        clearInterval(this.ytTimer);
        this.mode = 'native';
        $('vid').classList.add('hidden');
        $('vposter').classList.add('hidden');
        $('vcenter').classList.add('hidden');
        $('player').classList.add('native');
        const host = $('yt-host');
        host.classList.remove('hidden');
        host.innerHTML = '';
        const f = document.createElement('iframe');
        f.src = src; f.title = label;
        f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        f.setAttribute('allowfullscreen', '');
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        host.appendChild(f);
        $('vengine').textContent = label;
        this.status('');
      },
      useNativePlayer() { this.tryAnotherWay(); },
      async playEmbed(item, token) {
        this.mode = 'embed';
        $('vid').classList.add('hidden');
        try {
          if (!window.YT || !YT.Player) {
            const ready = new Promise(res => { const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev && prev(); res(); }; });
            await loadScriptOnce('https://www.youtube.com/iframe_api');
            await withTimeout(ready, 10000, 'The YouTube engine did not load');
          }
        } catch (e) {
          if (token !== this.token) return;
          // backup: YouTube's own standard player (its own controls), from its privacy domain
          this.ytMethod = 1;
          this.playNative(this.nativeYouTubeUrl(item), 'YouTube’s own player');
          this.status('Using YouTube’s own player. Not loading? Press “Try another way”.');
          return;
        }
        if (token !== this.token) return;
        $('yt-host').classList.remove('hidden');
        setTimeout(() => {
          if (token !== this.token || this.ytReady || this.mode !== 'embed') return;
          this.ytMethod = 1;
          this.playNative(this.nativeYouTubeUrl(item), 'YouTube’s own player');
          this.status('Switched to YouTube’s own player. Not loading? Press “Try another way”.');
        }, 10000);
        this.yt = new YT.Player('yt-frame', {
          videoId: item.id,
          playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, playsinline: 1, fs: 0, autoplay: 1, start: item.start || 0, origin: location.origin && location.origin !== 'null' ? location.origin : undefined },
          events: {
            onReady: e => {
              if (token !== this.token) return;
              this.ytReady = true;
              $('vengine').textContent = 'Embedded';
              e.target.setVolume(+$('vvol').value);
              e.target.playVideo();
              $('vcenter').classList.add('hidden');
              this.status('');
              const d = e.target.getVideoData && e.target.getVideoData();
              if (d && d.title && !item.title) { item.title = d.title; item.author = d.author; $('vid-title').textContent = d.title; $('vid-author').textContent = d.author; }
              clearInterval(this.ytTimer);
              this.ytTimer = setInterval(() => this.updateUI(), 250);
            },
            onStateChange: e => {
              if (e.data === 1) $('vposter').classList.add('hidden');
              if (e.data === 0) { if (this.loop) { this.yt.seekTo(0); this.yt.playVideo(); } else this.onEnded(); }
              this.updateUI();
            },
            onError: e => {
              const why = { 2: 'Invalid video ID.', 5: 'This video cannot play in HTML5.', 100: 'The video was removed or is private.', 101: 'The owner does not allow embedding.', 150: 'The owner does not allow embedding.' }[e.data] || 'Playback error.';
              $('vcenter').innerHTML = `<div class="h2">Can't play this one</div><div class="muted" style="font-size:13px">${why}</div>`;
              $('vcenter').classList.remove('hidden');
            }
          }
        });
      },

      showBigPlay() {
        $('vcenter').innerHTML = `<button class="big-play" onclick="VideoPlayer.toggle()" aria-label="Play">${icon('play')}</button>`;
        $('vcenter').classList.remove('hidden');
      },
      isPaused() {
        if (this.mode === 'embed') return !this.yt || !this.ytReady || this.yt.getPlayerState() !== 1;
        return $('vid').paused;
      },
      toggle() {
        if (!this.mode) { if (this.queue.length) this.playNextInQueue(); else $('video-url').focus(); return; }
        const paused = this.isPaused();
        if (this.mode === 'embed' && this.ytReady) paused ? this.yt.playVideo() : this.yt.pauseVideo();
        else if (this.mode === 'direct') { const v = $('vid'); paused ? v.play() : v.pause(); }
        $('vcenter').classList.add('hidden');
        const f = document.createElement('div'); f.className = 'flash'; f.innerHTML = icon(paused ? 'play' : 'pause', 'lg');
        $('player').appendChild(f); setTimeout(() => f.remove(), 520);
        if (paused && Player.state === 'playing') Player.toggle();
        setTimeout(() => this.updateUI(), 60);
      },
      time() {
        if (this.mode === 'embed' && this.ytReady) return { cur: this.yt.getCurrentTime() || 0, dur: this.yt.getDuration() || 0, buf: (this.yt.getVideoLoadedFraction() || 0) };
        const v = $('vid');
        const dur = isFinite(v.duration) ? v.duration : 0;
        let buf = 0;
        try { if (v.buffered.length && dur) buf = v.buffered.end(v.buffered.length - 1) / dur; } catch (e) {}
        return { cur: v.currentTime || 0, dur, buf };
      },
      seekTo(s) {
        if (this.mode === 'embed' && this.ytReady) this.yt.seekTo(s, true);
        else if (this.mode === 'direct') $('vid').currentTime = s;
        this.updateUI();
      },
      seekBy(d) { const t = this.time(); this.seekTo(Math.max(0, Math.min(t.dur || 1e9, t.cur + d))); },
      setVolume(v) {
        const s = $('vvol'); s.value = v; s.style.setProperty('--val', v + '%');
        $('vid').volume = v / 100;
        if (this.yt && this.ytReady) this.yt.setVolume(v);
        store.set('nx_vvol', v);
        this.updateMuteIcon();
      },
      toggleMute() {
        if (this.mode === 'embed' && this.ytReady) { this.yt.isMuted() ? this.yt.unMute() : this.yt.mute(); }
        else { const v = $('vid'); v.muted = !v.muted; }
        setTimeout(() => this.updateMuteIcon(), 50);
      },
      updateMuteIcon() {
        const muted = this.mode === 'embed' && this.ytReady ? this.yt.isMuted() : $('vid').muted;
        $('vmute').innerHTML = icon(muted || +$('vvol').value === 0 ? 'volx' : 'vol');
      },
      cycleSpeed() {
        this.speedIdx = (this.speedIdx + 1) % this.speedSteps.length;
        const r = this.speedSteps[this.speedIdx];
        if (this.mode === 'embed' && this.ytReady) this.yt.setPlaybackRate(r); else $('vid').playbackRate = r;
        $('vspeed').textContent = r + '×';
      },
      toggleLoop() {
        this.loop = !this.loop;
        $('vid').loop = this.loop;
        $('vloop').style.color = this.loop ? 'var(--accent)' : '';
        showToast('Loop ' + (this.loop ? 'on' : 'off'));
      },
      async pip() {
        if (this.mode !== 'direct') { showToast('Picture-in-picture works with direct streams'); return; }
        try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await $('vid').requestPictureInPicture(); }
        catch (e) { showToast('Picture-in-picture is not available here'); }
      },
      fullscreen() {
        const p = $('player');
        if (document.fullscreenElement) document.exitFullscreen();
        else if (p.requestFullscreen) p.requestFullscreen().catch(() => {});
        else if ($('vid').webkitEnterFullscreen && this.mode === 'direct') $('vid').webkitEnterFullscreen();
      },
      copyLink() { if (this.item) copyText(this.item.url, 'Link copied'); else showToast('Nothing is playing'); },
      onEnded() {
        if (this.queue.length) { showToast('Playing the next video'); this.playNextInQueue(); }
        else this.updateUI();
      },
      saveHistory(item) {
        this.history = [{ ...item, at: Date.now() }, ...this.history.filter(h => h.id !== item.id)].slice(0, 40);
        store.setJson('nx_vhistory', this.history);
        renderVideoLists();
      },
      updateUI() {
        const t = this.time();
        const frac = t.dur ? t.cur / t.dur : 0;
        $('vfill').style.width = (frac * 100) + '%';
        $('vknob').style.left = (frac * 100) + '%';
        $('vbuf').style.width = (Math.min(1, t.buf) * 100) + '%';
        $('vtime').textContent = fmtTime(t.cur) + ' / ' + fmtTime(t.dur);
        $('vplay').innerHTML = icon(this.isPaused() ? 'play' : 'pause');
      },
      startAmbient() {
        const c = $('ambient-canvas'), v = $('vid');
        $('ambient-img').classList.add('hidden');
        c.classList.remove('hidden');
        c.width = 32; c.height = 18;
        const ctx = c.getContext('2d');
        let last = 0;
        const loop = now => {
          this.ambientRaf = requestAnimationFrame(loop);
          if (now - last < 120 || v.paused || currentTab !== 'video') return;
          last = now;
          try { ctx.drawImage(v, 0, 0, 32, 18); } catch (e) {}
        };
        this.ambientRaf = requestAnimationFrame(loop);
      },
      bumpIdle() {
        const p = $('player');
        p.classList.remove('idle');
        clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout(() => { if (!this.isPaused()) p.classList.add('idle'); }, 2600);
      }
    };

    async function fetchVideoMeta(item) {
      if (item.type !== 'youtube') return null;
      if (item.title) return { title: item.title, author: item.author };
      const tries = [
        // through the proxy first (YouTube sees Cloudflare), then the direct services
        ...(proxyOn() ? [() => fetchJson(viaProxy('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(item.url)), 6000).then(d => d && d.title ? { title: d.title, author: d.author_name || '' } : null)] : []),
        () => fetchJson('https://noembed.com/embed?url=' + encodeURIComponent(item.url), 6000).then(d => d && d.title ? { title: d.title, author: d.author_name || '' } : null),
        () => fetchJson('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(item.url), 6000).then(d => d && d.title ? { title: d.title, author: d.author_name || '' } : null)
      ];
      for (const f of tries) { try { const r = await f(); if (r) return r; } catch (e) {} }
      return null;
    }
    function videoRowHtml(it, i, kind) {
      const th = it.type === 'youtube' ? `<img src="${escapeHtml(viaProxy(`https://i.ytimg.com/vi/${it.id}/mqdefault.jpg`))}" alt="" loading="lazy">` : `<div style="display:grid;place-items:center;height:100%">${icon('film')}</div>`;
      const active = VideoPlayer.item && VideoPlayer.item.id === it.id;
      return `<div class="q-row ${active ? 'active' : ''}" role="button" tabindex="0" onclick="${kind === 'queue' ? `VideoPlayer.playQueued(${i})` : `VideoPlayer.load(VideoPlayer.history[${i}])`}">
        <div class="th">${th}</div>
        <div class="grow"><div class="t">${escapeHtml(it.title || it.url)}</div><div class="a">${escapeHtml(it.author || '')}${kind === 'history' && it.at ? ' · ' + timeAgo(it.at) : ''}</div></div>
        <button class="x" onclick="event.stopPropagation();VideoPlayer.remove('${kind}',${i})" aria-label="Remove">${icon('x', 'sm')}</button></div>`;
    }
    VideoPlayer.playQueued = function (i) { const it = this.queue.splice(i, 1)[0]; store.setJson('nx_vqueue', this.queue); renderVideoLists(); if (it) this.load(it); };
    VideoPlayer.remove = function (kind, i) {
      if (kind === 'queue') { this.queue.splice(i, 1); store.setJson('nx_vqueue', this.queue); }
      else { this.history.splice(i, 1); store.setJson('nx_vhistory', this.history); }
      renderVideoLists();
    };
    function renderVideoLists() {
      $('vqueue-count').textContent = VideoPlayer.queue.length;
      $('vqueue').innerHTML = VideoPlayer.queue.length ? VideoPlayer.queue.map((it, i) => videoRowHtml(it, i, 'queue')).join('')
        : '<div class="empty">Nothing queued. Paste a link and press <b>+</b> to line up videos. They play one after another.</div>';
      $('vhistory').innerHTML = VideoPlayer.history.length ? VideoPlayer.history.map((it, i) => videoRowHtml(it, i, 'history')).join('') + `<button class="btn sm ghost" onclick="VideoPlayer.history=[];store.setJson('nx_vhistory',[]);renderVideoLists()">${icon('trash', 'sm')}Clear watched</button>`
        : '<div class="empty">Videos you watch will appear here.</div>';
    }
    function setVideoTab(t) {
      $('vtab-queue').classList.toggle('active', t === 'queue');
      $('vtab-history').classList.toggle('active', t === 'history');
      $('vqueue').classList.toggle('hidden', t !== 'queue');
      $('vhistory').classList.toggle('hidden', t !== 'history');
    }
    async function pasteVideoUrl() {
      try { const t = await navigator.clipboard.readText(); if (t) { $('video-url').value = t.trim(); VideoPlayer.loadFromInput(); } }
      catch (e) { showToast('Clipboard access was blocked. Paste with Ctrl+V instead.'); $('video-url').focus(); }
    }
    function toggleCinema(force) {
      const on = typeof force === 'boolean' ? force : !document.body.classList.contains('cinema');
      document.body.classList.toggle('cinema', on);
    }
    function initVideo() {
      const v = $('vid');
      ['timeupdate', 'progress', 'play', 'pause', 'durationchange', 'volumechange'].forEach(ev => v.addEventListener(ev, () => VideoPlayer.updateUI()));
      v.addEventListener('ended', () => { if (!VideoPlayer.loop) VideoPlayer.onEnded(); });
      const bar = $('vbar');
      const fracAt = e => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
      let scrubbing = false;
      bar.addEventListener('pointerdown', e => { scrubbing = true; bar.setPointerCapture(e.pointerId); const t = VideoPlayer.time(); VideoPlayer.seekTo(fracAt(e) * t.dur); });
      bar.addEventListener('pointermove', e => {
        const t = VideoPlayer.time(), f = fracAt(e);
        $('vtip').textContent = fmtTime(f * t.dur); $('vtip').style.left = (f * 100) + '%';
        if (scrubbing) VideoPlayer.seekTo(f * t.dur);
      });
      bar.addEventListener('pointerup', () => { scrubbing = false; });
      $('vvol').addEventListener('input', e => VideoPlayer.setVolume(+e.target.value));
      VideoPlayer.setVolume(+store.get('nx_vvol', '100'));
      const p = $('player');
      p.addEventListener('pointermove', () => VideoPlayer.bumpIdle());
      $('click-catcher').addEventListener('click', () => VideoPlayer.toggle());
      $('click-catcher').addEventListener('dblclick', () => VideoPlayer.fullscreen());
      $('video-url').addEventListener('paste', () => setTimeout(() => { if (parseVideoUrl($('video-url').value)?.type === 'youtube') VideoPlayer.loadFromInput(); }, 30));
      VideoPlayer.setEngine('embed');
      renderVideoLists();
    }
