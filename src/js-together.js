    /* =========================================================
       8m. TOGETHER: listen and watch with your party, and the QR code for invites.
       One person shares and is in charge. Their browser sends what it is playing; everyone who
       joins in follows. A follower never sends anything, so the two can't chase each other.
    ========================================================= */
    // a pasted link, as the video player's own kind of item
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
    // what someone shared, as the video player's own kind of item; null unless it is a plain web link
    function tgVideo(src) { return /^https?:\/\//i.test(src) ? parseVideoUrl(src) : null; }
    async function tgStation(id) {
      const st = findStation(id) || store.json('nx_recent_custom', []).find(s => s.id === id);
      if (st || !/^rb-[0-9a-f-]{36}$/i.test(id)) return st || null;
      try { await need('music'); return rbToStation((await rbQuery('/json/stations/byuuid/' + id.slice(3)))[0]); } catch (e) { return null; }
    }

    const Together = {
      m: null, at: 0, who: '', mine: false, // what the party is sharing, when we heard it, and who by
      source: '', sent: null,               // sharing: which of our players, and the last thing we sent
      as: '',                               // following: '' not answered, 'on' in step, 'left' on their own, 'no' not now
      key: '', item: null, met: false, off: 0, retry: 0, hold: 0,

      /* ---------- the person sharing ---------- */
      // what one of our players is doing. null: nothing on, undefined: still finding it, {own}: can't be shared
      now(source) {
        if (source === 'video') {
          const v = VideoPlayer, it = v.item;
          if (!it || !v.mode) return null;
          let pos = v.time().cur;
          // Vimeo, Dailymotion, TikTok and YouTube's own player don't tell us where they are, so count from when it opened
          if (v.mode === 'native') { if (this.native !== it) { this.native = it; this.nativeAt = Date.now(); } pos = (Date.now() - this.nativeAt) / 1000; }
          return { kind: 'video', src: it.url, title: it.title || (it.type === 'direct' ? $('vid-title').textContent : ''), pos, playing: this.videoOn() };
        }
        const c = Player.current, el = Player.el;
        if (!c) return null;
        if (c.kind === 'station') return { kind: 'radio', src: c.id, title: c.name, pos: 0, playing: this.radioOn() };
        if (c.source === 'file') return { own: true };
        if (!el || Player.state === 'loading') return undefined;
        // a song plays in the followers' video player, from the same YouTube video or audio link
        return { kind: 'video', src: c.source === 'youtube' ? 'https://www.youtube.com/watch?v=' + Player.ytIds[Player.ytTry - 1] : el.src, title: `♪ ${c.title}, ${c.artist}`, pos: el.currentTime, playing: !el.paused };
      },
      videoOn() {
        const v = VideoPlayer;
        if (v.mode === 'native') return true;
        if (v.mode === 'embed') return !!(v.yt && v.ytReady && [1, 3].includes(v.yt.getPlayerState())); // 3: buffering
        return !$('vid').paused;
      },
      radioOn() { return ['playing', 'loading'].includes(Player.state); },
      share(source) {
        const s = this.now(source);
        if (!s) { showToast(s === null ? 'Put something on first, then share it.' : 'That’s still loading. Try again in a moment.'); return false; }
        if (s.own || (s.kind === 'video' && !tgVideo(s.src))) { showToast('That’s a file on your own device, so your party can’t open it. Links and radio stations work.', 5000); return false; }
        this.source = source; this.as = '';
        if (source === 'video') this.normalSpeed();
        this.send(s);
        return true;
      },
      send(s) { this.sent = { ...s, at: Date.now() }; Party.act('media', s); },
      stop() { this.source = ''; Party.act('media', { stop: true }); },
      lead() {
        const s = this.now(this.source), l = this.sent, t = Date.now();
        if (s === undefined) return;
        if (!s || s.own) { this.stop(); showToast(s ? 'Stopped sharing. Files on your own device can’t be shared.' : 'You stopped sharing with your party.'); return; }
        const video = s.kind === 'video', jump = video && Math.abs(s.pos - l.pos - (l.playing ? (t - l.at) / 1000 : 0)) > 1;
        if (s.src !== l.src || s.title !== l.title || s.playing !== l.playing || jump || (video && t - l.at > 10000)) this.send(s);
      },

      /* ---------- everyone else ---------- */
      where() { return this.m.pos + (this.m.playing ? (this.m.age + Date.now() - this.at) / 1000 : 0); },
      join() {
        if (!this.m || this.mine) { showToast('They’ve stopped sharing.'); return; }
        const same = this.item && this.key === this.m.kind + this.m.src && (this.m.kind === 'radio' || VideoPlayer.item === this.item);
        this.as = 'on';
        if (this.m.kind === 'video') switchMainTab('video');
        if (same) { this.fresh(); this.normalSpeed(); } else this.open();
        this.tick();
      },
      fresh() { this.met = false; this.off = this.retry = this.hold = 0; },
      async open() {
        const m = this.m, key = this.key = m.kind + m.src, part = m.kind === 'video' ? 'video' : 'music';
        this.item = null; this.fresh();
        if (!partIn[part]) { // only wait if we have to: a browser lets a video start by itself right after a tap, not a while later
          let error = ''; try { await need(part); } catch (e) { error = e.message; }
          if (key !== this.key || this.as !== 'on' || this.item) return;
          if (error) { this.as = 'no'; showToast(error); this.render(); return; }
        }
        if (m.kind === 'video') {
          this.item = { ...tgVideo(m.src), title: m.title, author: '' };
          if (!m.title) delete this.item.title; // the player looks it up
          VideoPlayer.load(this.item);
          return;
        }
        const st = await tgStation(m.src);
        if (key !== this.key || this.as !== 'on') return;
        if (!st) { this.as = 'no'; showToast('That station can’t be found from here.'); this.render(); return; }
        if (this.videoOn() && VideoPlayer.mode) VideoPlayer.mode === 'native' ? VideoPlayer.teardown() : this.play(false);
        this.item = st;
      },
      play(on) {
        const v = VideoPlayer;
        if (v.mode === 'embed') { if (v.ytReady) on ? v.yt.playVideo() : v.yt.pauseVideo(); }
        else if (!on) $('vid').pause();
        else $('vid').play().catch(e => { if (e.name === 'NotAllowedError') v.showBigPlay(); });
      },
      drop() { this.as = 'left'; this.render(); },
      follow() {
        const m = this.m, t = Date.now(), video = m.kind === 'video';
        if (this.key !== m.kind + m.src) { showToast(`${this.who} put on ${this.what()}`); this.open(); return; }
        if (!this.item) return; // still looking the station up
        if (video && VideoPlayer.item !== this.item) return this.drop();
        if (video && VideoPlayer.mode === 'native') return;
        const have = video ? this.videoOn() : this.radioOn() && Player.current.id === this.item.id;
        const { cur, dur } = video ? VideoPlayer.time() : { cur: 0, dur: 0 };
        const ended = dur > 0 && cur > dur - 0.7;
        if (have === m.playing) { this.met = true; this.off = 0; }
        else if (this.met && !ended) { if (++this.off > 1) return this.drop(); } // it was right and then it wasn't: they pressed something
        else if (!this.met && t > this.retry) {
          this.retry = t + 2000;
          if (video) this.play(m.playing);
          else if (Player.current && Player.current.id === this.item.id) Player.toggle();
          else if (m.playing) Player.playStation(this.item);
        }
        // small differences are left alone, and a slow connection gets a few seconds to catch up
        const to = this.where();
        if (dur && Math.abs(to - cur) > 1.5 && to < dur - 1 && t > this.hold) {
          this.hold = t + 4000;
          this.seek(to);
          if (ended && m.playing) { this.met = false; this.retry = t + 2000; this.play(true); }
        }
      },

      /* ---------- both ---------- */
      onParty(p) {
        const m = (p && p.media) || null, was = this.m;
        if (m !== was) {
          const ok = m && (m.kind === 'video' ? tgVideo(m.src) : /^[\w-]{1,64}$/.test(m.src));
          const to = was && this.where(), playing = was && was.playing;
          this.m = ok ? m : null; this.at = Date.now();
          const mine = !!this.m && m.by === Party.id;
          if (this.mine && !mine) this.source = '';
          this.mine = mine;
          if (!this.m || !was || m.by !== was.by) {
            if (this.as === 'on') showToast(`${this.who} stopped sharing`);
            this.as = this.key = ''; this.item = null;
            if (this.m) this.who = (Party.member(m.by) || { name: 'Someone' }).name;
            if (this.m && !mine && currentTab !== 'party' && !Party.game && !store.json('nx_noinvites', []).includes(this.who)) { Party.ping(`${this.who} is ${this.verb()} ${this.what()}`, this.joinText(), () => this.join(), this.who); this.ping = document.body.lastElementChild; }
          } else {
            if (playing !== m.playing) { this.met = false; this.off = this.retry = 0; }
            if (Math.abs(to - this.where()) > 1) this.hold = 0; // they skipped, so go there now
          }
        }
        if (this.mine && !this.source) Party.act('media', { stop: true }); // we refreshed the page, so nothing is playing here
        this.render();
      },
      tick() {
        if (!Party.party) return;
        if (this.mine && this.source) this.lead(); else if (this.m && this.as === 'on') this.follow();
        this.render();
      },
      normalSpeed() { while (VideoPlayer.speedIdx) this.speed(); },
      videoShared() { return (this.mine && this.source === 'video') || (this.as === 'on' && !!this.item && VideoPlayer.item === this.item); },

      /* ---------- what's on screen ---------- */
      song() { return this.m.kind === 'radio' || this.m.title.startsWith('♪'); },
      verb() { return this.song() ? 'listening to' : 'watching'; },
      joinText() { return this.song() ? 'Listen together' : 'Watch together'; },
      what() {
        if (this.m.kind === 'radio') return (findStation(this.m.src) || { name: this.m.title || 'a radio station' }).name;
        return this.m.title || 'a video';
      },
      card(slot) {
        const m = this.m, b = (label, fn, cls = '') => `<button class="btn ${cls}" onclick="Together.${fn}">${label}</button>`;
        let title, note = '', btns;
        if (this.mine) {
          title = `You’re sharing ${this.what()}`;
          note = m.kind === 'radio' ? 'Your party can listen along.' : 'Play, pause and skip as usual. Your party follows.';
          btns = b('Stop sharing', 'stop()');
        } else {
          title = `${this.who} is ${this.verb()} ${this.what()}`;
          if (this.as === 'on') { note = m.kind === 'video' && VideoPlayer.mode === 'native' ? 'This video’s own player can’t be kept in step, so press play at the same time.' : `You’re in step with ${this.who}.`; btns = b('Leave', `answer('no')`); }
          else if (this.as === 'left') { note = 'You’re on your own now.'; btns = b('Rejoin', 'join()', 'primary') + b('Leave', `answer('no')`); }
          else if (this.as === 'no') btns = b('Join in', 'join()');
          else btns = b(this.joinText(), 'join()', 'primary') + b('Not now', `answer('no')`);
          if (m.kind === 'video' && !this.as) note = 'From ' + new URL(tgVideo(m.src).url).hostname.replace(/^www\./, '');
          if (slot && Party.isHost()) btns += b('Stop for everyone', 'stop()', 'ghost');
        }
        return `<div class="tg-card" role="group" aria-label="Listen or watch together">${icon(this.song() ? 'radio' : 'film')}<div class="grow"><b>${escapeHtml(title)}</b>${note ? `<small>${escapeHtml(note)}</small>` : ''}</div><div class="row wrap">${btns}</div></div>`;
      },
      answer(a) { this.as = a; this.render(); },
      put(id, html) {
        const el = $(id); if (!el || el.tgHtml === html) return;
        const focus = el.contains(document.activeElement);
        el.innerHTML = el.tgHtml = html;
        if (focus && el.querySelector('button')) el.querySelector('button').focus();
      },
      render() {
        const m = this.m, on = !!Party.party;
        if (this.ping && (!m || this.as)) { this.ping.remove(); this.ping = null; } // answered somewhere else, or over
        this.put('party-media', !on ? '' : m ? this.card(true) : `<button class="btn" onclick="Together.menu()">${icon('music')}Listen or watch together</button>`);
        for (const [source, kind, any] of [['video', 'video', VideoPlayer.item], ['music', 'radio', Player.current]]) {
          const here = m && (this.mine ? this.source === source : m.kind === kind);
          this.put('tg-' + source, !on ? '' : here ? this.card() : any && (!m || this.mine) ? `<button class="btn" onclick="Together.share('${source}')">${icon('users')}Share with party</button>` : '');
        }
      },
      menu() {
        const vid = this.now('video'), mus = this.now('music'), source = vid && (vid.playing || !mus) ? 'video' : 'music', s = source === 'video' ? vid : mus;
        const title = s && !s.own && (s.title || 'your video');
        Party.modal('Listen or watch together', `<div class="stack tg-menu">
          <button class="btn primary" ${s ? '' : 'disabled'} onclick="if(Together.share('${source}'))Party.closeModal()"><span class="truncate">${title ? 'Share ' + escapeHtml(title) : s ? 'Share what’s playing now' : 'Nothing is playing right now'}</span></button>
          <form class="stack-sm" onsubmit="event.preventDefault();Together.startStation(this.s.value)"><label for="tg-station">Pick a radio station</label><div class="row"><select id="tg-station" name="s" class="field">${allStations().map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}</select><button class="btn">Play</button></div></form>
          <form class="stack-sm" onsubmit="event.preventDefault();Together.startLink(this.u.value)"><label for="tg-link">Or paste a video link</label><div class="row"><input id="tg-link" name="u" class="field" placeholder="YouTube, TikTok, Vimeo or a video file" autocomplete="off" inputmode="url"><button class="btn">Play</button></div></form>
          <p class="muted">Friends choose whether to join in, and can leave whenever they like.</p></div>`);
      },
      startStation(id) { const st = findStation(id); if (!st) return; Party.closeModal(); withPart('music', () => { Player.playStation(st); this.share('music'); }); },
      startLink(url) {
        const it = parseVideoUrl(url);
        if (!it) { showToast('That does not look like a video link'); return; }
        Party.closeModal(); switchMainTab('video'); withPart('video', () => { VideoPlayer.load(it); this.share('video'); });
      }
    };

    // the video player's own buttons, keys and queue, while watching together
    onPart('video', () => {
      const { seekTo, cycleSpeed, onEnded } = VideoPlayer, v = VideoPlayer;
      Together.seek = seekTo.bind(v); Together.speed = cycleSpeed.bind(v);
      v.seekTo = s => { if (Together.as === 'on' && Together.videoShared()) Together.drop(); seekTo.call(v, s); };
      v.cycleSpeed = () => { if (Together.videoShared()) showToast('The speed stays at 1× while you’re watching together.'); else cycleSpeed.call(v); };
      v.onEnded = () => { if (Together.as === 'on' && Together.videoShared()) v.updateUI(); else onEnded.call(v); }; // the person sharing picks what's next
    });
    (() => {
      // a position update every few seconds shouldn't redraw the whole lobby
      const onParty = Party.onParty;
      Party.onParty = function (d) {
        if (this.party && JSON.stringify({ ...this.party, media: 0 }) === JSON.stringify({ ...d, media: 0 })) { this.party = d; this.tell(); } else onParty.call(this, d);
      };
      for (const [id, before] of [['tg-video', 'player-shell'], ['tg-music', 'np-progress']]) {
        if ($(id)) continue; // a saved copy of the page already has them
        const el = document.createElement('div'); el.id = id; el.className = 'tg-bar';
        $(before).before(el);
      }
      Party.listeners.push(p => Together.onParty(p));
      setInterval(() => Together.tick(), 250);
    })();

    /* ---------- QR codes: byte mode, error correction M, versions 1 to 10 (up to 213 bytes) ---------- */
    function qrMatrix(text) {
      const data = [...new TextEncoder().encode(text)];
      //           [error correction bytes per block, blocks, all bytes] for each version
      const V = [[], [10, 1, 26], [16, 1, 44], [26, 1, 70], [18, 2, 100], [24, 2, 134], [16, 4, 172], [18, 4, 196], [22, 4, 242], [22, 5, 292], [26, 5, 346]];
      const v = V.findIndex(([ec, n, all], i) => i && data.length + (i > 9 ? 3 : 2) <= all - ec * n);
      if (v < 0) return null;
      const [ec, blocks, all] = V[v], room = all - ec * blocks, size = 17 + 4 * v;

      // the message: mode, length, bytes, end mark, padding
      let bits = '0100' + data.length.toString(2).padStart(v > 9 ? 16 : 8, '0') + data.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
      const words = bits.match(/.{8}/g).map(b => parseInt(b, 2)); // always whole bytes: 4 + 8 or 16 + 8n + 4
      for (let i = 0; words.length < room; i++) words.push(i % 2 ? 17 : 236);

      // Reed-Solomon error correction for each block, then the blocks interleaved
      const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x = x * 2 ^ (x > 127 ? 0x11d : 0); }
      const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
      let gen = [1]; for (let i = 0; i < ec; i++) gen = [...gen, 0].map((c, j) => c ^ mul(gen[j - 1], exp[i]));
      const short = blocks - room % blocks, len = Math.floor(room / blocks), D = [], E = [];
      for (let b = 0, at = 0; b < blocks; b++) {
        const d = words.slice(at, at += len + (b >= short ? 1 : 0)), rem = [...d, ...Array(ec).fill(0)];
        for (let i = 0; i < d.length; i++) { const f = rem[i]; gen.forEach((g, j) => { rem[i + j] ^= mul(g, f); }); }
        D.push(d); E.push(rem.slice(d.length));
      }
      const mix = (bs, n) => Array.from({ length: n }, (_, i) => bs.map(b => b[i])).flat().filter(x => x !== undefined);
      bits = [...mix(D, len + 1), ...mix(E, ec)].map(b => b.toString(2).padStart(8, '0')).join('');

      // the fixed patterns; anything still undefined afterwards holds data
      const grid = Array.from({ length: size }, () => Array(size));
      const finder = (r, c) => { for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) if (grid[r + y] && c + x >= 0 && c + x < size) { const d = Math.max(Math.abs(y - 3), Math.abs(x - 3)); grid[r + y][c + x] = +(d !== 2 && d !== 4); } };
      finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
      const mid = v < 2 ? [] : v < 7 ? [6, size - 7] : [6, 2 * v + 8, size - 7];
      for (const r of mid) for (const c of mid) if (grid[r][c] === undefined) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) grid[r + y][c + x] = +(Math.max(Math.abs(y), Math.abs(x)) !== 1);
      for (let i = 8; i < size - 8; i++) grid[6][i] = grid[i][6] = +(i % 2 === 0);
      const check = (n, poly, len) => { let r = n << len; for (let i = 31 - Math.clz32(r); i >= len; i--) if (r >> i & 1) r ^= poly << i - len; return n << len | r; };
      if (v > 6) { const n = check(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = Math.floor(i / 3), b = size - 11 + i % 3; grid[a][b] = grid[b][a] = n >> i & 1; } }
      const format = (g, mask) => { // level M is 00
        const n = check(mask, 0x537, 10) ^ 0x5412;
        for (let i = 0; i < 15; i++) {
          const bit = n >> i & 1;
          g[i < 6 ? i : i < 8 ? i + 1 : size - 15 + i][8] = bit;
          g[8][i < 8 ? size - 1 - i : i < 9 ? 7 : 14 - i] = bit;
        }
        g[size - 8][8] = 1;
      };
      format(grid, 0); // keeps those squares free of data

      const path = []; // two columns at a time from the right, up then down, skipping the timing column
      for (let c = size - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < size; i++) for (const x of [c, c - 1]) { const r = up ? size - 1 - i : i; if (grid[r][x] === undefined) path.push([r, x]); } }
      const masks = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
      let best = null, low = Infinity;
      masks.forEach((f, m) => {
        const g = grid.map(r => [...r]);
        path.forEach(([r, c], i) => { g[r][c] = (bits[i] === '1' ? 1 : 0) ^ (f(r, c) ? 0 : 1); });
        format(g, m);
        // how hard it would be to scan: long runs, solid squares, things that look like a corner, and too dark or light
        let p = 0, dark = 0;
        for (const s of [...g, ...g.map((_, c) => g.map(r => r[c]))].map(r => r.join(''))) {
          for (const run of s.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
          p += 40 * (s.match(/(?=10111010000|00001011101)/g) || []).length;
        }
        for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) { dark += g[r][c]; if (r && c && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) p += 3; }
        p += 10 * Math.floor(Math.abs(dark / size / size - 0.5) * 20);
        if (p < low) { low = p; best = g; }
      });
      return best;
    }
    function qrSvg(text) {
      const g = qrMatrix(text); if (!g) return '';
      const n = g.length + 8;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code for the link"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${g.map((r, y) => r.map((d, x) => d ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
    }
