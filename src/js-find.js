
    /* =========================================================
       8n. FIND: one search box for everything (Ctrl K, or / when not typing), the shelves of
       games on Home, and which games are like which. The hand-picked lists are in js-games.js.
    ========================================================= */
    const findNorm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f'’!.]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const arcadeIcon = id => { const el = document.querySelector('#ag-btn-' + id + ' .gi'); return el ? el.outerHTML : icon('gamepad'); };
    function openArcade(id) { switchMainTab('arcade'); if (currentTab === 'arcade') switchArcadeGame(id); }
    function openCatalogueGame(id) { const g = GAME_BY_ID[id]; if (!g) return; switchMainTab('games'); if (currentTab === 'games') playGame(g); }

    const Find = {
      groups: [], list: [], at: 0, q: '', back: null, built: null,
      // everything you can look up. t: name, s: small line, k: other words that find it, i: picture, go: what it does, stay: keep the box open
      build() {
        const has = [Games.h5, partIn.party, partIn.sounds].join(); // what there was to list
        if (this.built && this.built.has === has) return this.built;
        const all = [], add = (g, id, t, i, s, k, go, stay) => { const n = findNorm(t); all.push({ g, id: g + ':' + id, t, i, s, n, w: [...n.split(' '), n.replace(/ /g, '')], k: findNorm(k + ' ' + s).split(' '), go, stay }); };
        const tab = (t, ico, k) => add('Go to', t, SECTION_NAMES[t], icon(ico), TAB_META[t][1], k, () => switchMainTab(t));
        tab('home', 'home', 'start quests challenges'); tab('party', 'users', 'friends multiplayer together');
        tab('chess', 'crown', 'board'); tab('arcade', 'gamepad', 'reflex'); tab('games', 'grid', 'browser all');
        tab('radar', 'radar', 'quiz daily rare'); tab('world', 'globe', 'map countries geography'); tab('music', 'radio', 'songs charts radio');
        tab('video', 'tv', 'youtube watch cinema player'); tab('tiktok', 'film', 'scroll feed short videos'); tab('sounds', 'pads', 'effects sfx noises'); tab('profile', 'trophy', 'account level xp achievements leaderboard friends stats');
        add('Go to', 'ai', 'AI', icon('bot'), 'Chat to an AI that works offline', 'chatbot assistant ask question homework help gpt', openAI);
        add('Go to', 'flags', 'Flag game', '🏳️', 'Guess the flag from its squares', 'world countries', () => { switchMainTab('world'); setWorldMode('flags'); });
        add('Go to', 'map', 'World map quiz', icon('globe'), 'Name every country', 'countries', () => { switchMainTab('world'); setWorldMode('map'); });
        add('Go to', 'puzzles', 'Chess puzzles', icon('puzzle'), 'Find the mate', 'tactics', () => { switchMainTab('chess'); setChessMode('puzzle'); });
        add('Go to', 'bot', 'Chess against a bot', icon('bot'), 'Six levels', 'computer cpu', () => { switchMainTab('chess'); setChessMode('bot'); });
        if (serverAvailable) for (const g of Party.games) { const c = PartyGames[g.id]; if (c) add('Party games', g.id, g.name, escapeHtml(c.icon || '🎉'), `${g.min} to ${g.max} players`, c.blurb + ' party multiplayer', () => this.partyGame(g)); }
        if (serverAvailable) for (const id of ['flags', 'radar']) add('Party games', 'duel-' + id, VERSUS_GAMES[id].name, VERSUS_GAMES[id].icon, 'Two players', VERSUS_GAMES[id].blurb + ' versus 1v1', () => Duel.open(id));
        const more = { four: '4 connect', cps: 'clicks per second clicking', reaction: 'reflex speed', typing: 'wpm keyboard words', ladder: 'words puzzle', pong: 'table tennis', aim: 'mouse shooting' };
        for (const id of ARCADE_GAMES) add('Arcade', id, ARCADE_NAMES[id] || id, arcadeIcon(id), 'Arcade game', more[id] || '', () => openArcade(id));
        for (const g of ALL_GAMES) add('Games', g.id, g.title, g.thumb ? `<img src="${escapeHtml(g.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : icon('play'), g.cat, g.groups.join(' ') + ' ' + g.desc, () => openCatalogueGame(g.id));
        for (const s of STATIONS) add('Radio', s.id, s.name, `<span class="logo">${stationLogoHtml(s)}</span>`, s.tag, (s.genres || []).join(' ') + ' radio station', () => { if (!(Player.current && Player.current.id === s.id && Player.state !== 'error' && Player.state !== 'paused')) playStation(s.id); showToast('Playing ' + s.name); });
        for (const s of SFX_LIST) add('Sounds', s.id, s.name, s.e, 'Plays now', 'sound effect', () => sfxPlay(s.id), true);
        for (const t of THEME_LIST) add('Themes', t.id, t.name, (sw => `<span class="find-sw">${sw.map(c => `<i style="background:${escapeHtml(c)}"></i>`).join('')}</span>`)(t.sw || Object.values(customTheme())), t.desc, 'theme look colours skin', () => { changeTheme(t.id); showToast('Theme: ' + t.name); if (t.id === 'custom') openThemes(); });
        const act = (id, t, i, s, k, go) => add('Actions', id, t, icon(i), s, k, go);
        if (serverAvailable) act('party', 'Start a party', 'users', 'Up to 8 friends on one link', 'create host invite play friends', () => Party.code ? switchMainTab('party') : Party.create());
        if (serverAvailable) act('join', 'Join a party', 'link', 'With a five-letter code', 'code friend', () => { switchMainTab('party'); const f = document.querySelector('#party-root .party-join input'); if (f) f.focus(); });
        act('random', 'Random game', 'dice', 'Pick something for me', 'surprise bored lucky', randomGame);
        act('themes', 'Change the theme', 'spark', 'See every look', 'colours skins appearance', openThemes);
        act('settings', 'Open settings', 'sliders', 'Sound, motion, chess and more', 'options preferences panic button', openSettings);
        act('mute', 'Turn sound effects on or off', 'vol', 'Clicks and beeps', 'mute unmute quiet silence volume', toggleMute);
        act('keys', 'Keyboard shortcuts', 'zap', 'Every key the site uses', 'hotkeys controls help', openShortcuts);
        return this.built = { has, all, by: new Map(all.map(x => [x.id, x])) };
      },
      partyGame(g) {
        switchMainTab('party');
        if (!Party.code) showToast(`Start a party, then choose ${g.name}`, 4000);
        else if (!Party.game) { Party.act('vote', { game: g.id }); showToast('Voted for ' + g.name); }
      },
      // how well one item fits what was typed; 0 = not at all. Every word has to match something.
      score(x, q, words, typos) {
        let sum = 0;
        for (const w of words) {
          let s = 0;
          for (const t of x.w) s = Math.max(s, t === w ? 10 : t.startsWith(w) ? 8 : w.length > 3 && w.endsWith('s') && t.startsWith(w.slice(0, -1)) ? 6 : w.length > 1 && t.includes(w) ? 5 : typos && w.length > 3 && this.near(w, t) ? 4 : 0);
          if (!s && !typos && w.length > 2) for (const t of x.k) if (t.startsWith(w)) { s = t === w ? 3 : 2; break; }
          if (!s) return 0;
          sum += s;
        }
        return sum / words.length + (x.n === q ? 20 : x.n.startsWith(q) ? 6 : (' ' + x.n).includes(' ' + q) ? 3 : 0) - x.n.length / 200;
      },
      near(w, t) { const max = w.length > 6 ? 2 : 1; return editDistance(w, t, max) <= max || (t.length > w.length && editDistance(w, t.slice(0, w.length), 1) <= 1); },
      search(raw) {
        const q = findNorm(raw), { all, by } = this.build();
        if (!q) {
          const recent = store.json('nx_find_recent', []).map(id => by.get(id)).filter(Boolean);
          return [recent.length && ['Recent', recent], ['Actions', all.filter(x => x.g === 'Actions')], ['Go to', all.filter(x => x.g === 'Go to')]].filter(Boolean);
        }
        const words = q.split(' ');
        const run = typos => { const hits = []; for (const x of all) { const s = this.score(x, q, words, typos); if (s) hits.push([s, x]); } return hits.sort((a, b) => b[0] - a[0]); };
        let hits = run(false); if (!hits.length) hits = run(true);
        const groups = new Map(); for (const [, x] of hits) groups.has(x.g) ? groups.get(x.g).push(x) : groups.set(x.g, [x]);
        const alone = groups.size === 1;
        return [...groups].map(([g, xs]) => [g, xs.slice(0, alone ? 40 : g === 'Games' ? 12 : 5), xs.length]);
      },
      render() {
        const box = $('find-list'), groups = this.search(this.q);
        this.list = groups.flatMap(g => g[1]); this.at = 0;
        let i = 0;
        box.innerHTML = groups.map(([g, xs, n], gi) => `<div role="group" aria-labelledby="find-g${gi}"><div class="find-h" id="find-g${gi}">${g}${n > xs.length ? ` <span>${n} found</span>` : ''}</div>${xs.map(x => `<div class="find-row" role="option" id="find-o${i}" data-i="${i++}" aria-selected="false"><span class="find-i" aria-hidden="true">${x.i}</span><span class="grow"><b>${escapeHtml(x.t)}</b><small>${escapeHtml(x.s)}</small></span>${g === 'Recent' ? `<span class="find-tag">${x.g}</span>` : ''}</div>`).join('')}</div>`).join('');
        const none = !this.list.length, slow = Games.h5 === 'loading' || Games.h5 === 'idle', failed = Games.h5 === 'failed';
        $('find-none').classList.toggle('hidden', !none && !failed);
        $('find-none').innerHTML = none
          ? `<b>Nothing found for “${escapeHtml(this.q.trim())}”</b><p>${slow ? 'Some games are still loading. Give it a second.' : 'Check the spelling, or try one shorter word.'}</p><div class="row wrap"><button class="btn primary" onclick="Find.clear()">Clear the search</button><button class="btn" onclick="Find.close();switchMainTab('games')">Browse all games</button><button class="btn" onclick="Find.close();randomGame()">Random game</button></div>`
          : failed ? '<p>Most of the games didn’t load, so they aren’t in this list.</p><button class="btn" onclick="retryH5();Find.render()">Try again</button>' : '';
        $('find-say').textContent = this.q.trim() ? (none ? 'Nothing found' : `${this.list.length} result${this.list.length === 1 ? '' : 's'}`) : '';
        box.scrollTop = 0; this.mark(0, true);
      },
      mark(i, still) {
        const old = $('find-o' + this.at); if (old) old.setAttribute('aria-selected', 'false');
        this.at = i; const el = $('find-o' + i), f = $('find-input');
        if (!el) { f.removeAttribute('aria-activedescendant'); return; }
        el.setAttribute('aria-selected', 'true'); f.setAttribute('aria-activedescendant', el.id);
        if (!still) el.scrollIntoView({ block: 'nearest' });
      },
      pick(i) {
        const x = this.list[i]; if (!x) return;
        rawSet('nx_find_recent', [x.id, ...store.json('nx_find_recent', []).filter(id => id !== x.id)].slice(0, 6));
        if (!x.stay) this.close();
        x.go();
      },
      clear() { this.q = $('find-input').value = ''; this.render(); $('find-input').focus(); },
      isOpen() { const m = $('find-modal'); return !!m && !m.classList.contains('hidden'); },
      open() {
        if (!$('find-modal')) this.make();
        if (snakeRunning) pauseSnake(); Pong.pause();
        this.back = document.activeElement; this.built = null; this.q = $('find-input').value = '';
        document.body.classList.remove('rail-open');
        $('find-modal').classList.remove('hidden'); this.render(); $('find-input').focus();
        loadH5Catalog();
        if (!tabReady('party')) need(...TAB_PARTS.party).then(onCatalogue, () => {}); // party games and sounds join the list
      },
      close() { if (!this.isOpen()) return; $('find-modal').classList.add('hidden'); document.activeElement.blur(); if (this.back && this.back.focus) this.back.focus({ preventScroll: true }); },
      make() {
        document.body.insertAdjacentHTML('beforeend', `<div id="find-modal" class="modal find-modal hidden" role="dialog" aria-modal="true" aria-label="Search everything"><div class="modal-card find-card">
          <div class="find-top"><label class="search grow">${icon('search')}<input id="find-input" class="field lg" type="text" role="combobox" aria-expanded="true" aria-controls="find-list" aria-autocomplete="list" aria-label="Search everything" placeholder="Games, radio, sounds, themes…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></label><button class="btn icon" onclick="Find.close()" aria-label="Close search">${icon('x')}</button></div>
          <div id="find-none" class="find-none hidden"></div><div id="find-list" class="find-list" role="listbox" aria-label="Results"></div><div id="find-say" class="find-say" role="status"></div>
          <div class="find-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div></div></div>`);
        const m = $('find-modal'), f = $('find-input'), row = e => e.target.closest && e.target.closest('.find-row');
        f.addEventListener('input', () => { this.q = f.value; this.render(); });
        $('find-list').addEventListener('mousedown', e => e.preventDefault()); // keep typing after a click
        $('find-list').addEventListener('click', e => { const r = row(e); if (r) this.pick(+r.dataset.i); });
        $('find-list').addEventListener('mousemove', e => { const r = row(e); if (r && +r.dataset.i !== this.at) this.mark(+r.dataset.i, true); });
        m.addEventListener('click', e => { if (e.target === m) this.close(); });
        m.addEventListener('keydown', e => {
          e.stopPropagation(); // the page behind has its own keys
          const n = this.list.length, step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); this.close(); }
          else if (step && n) { e.preventDefault(); this.mark((this.at + step + n) % n); }
          else if (e.key === 'Enter' && e.target === f && !e.isComposing) { e.preventDefault(); this.pick(this.at); }
          else if (e.key === 'Tab') {
            const b = [f, ...m.querySelectorAll('button')].filter(x => x.offsetParent), i = b.indexOf(document.activeElement);
            e.preventDefault(); (b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length] || f).focus();
          }
        });
      }
    };
    function openFind() { Find.open(); }

    /* ---------- keyboard shortcuts panel ---------- */
    function openShortcuts() {
      const k = s => s.split(' ').map(x => `<kbd>${escapeHtml(x === '_' ? 'Space' : x)}</kbd>`).join(' ');
      const sets = [
        ['', 'Anywhere', [['Ctrl K', 'Search everything'], ['/', 'Search everything'], ['?', 'Show these shortcuts'], ['Esc', 'Close a window'], ...(panic.enabled && panic.key ? [[panic.key === ' ' ? '_' : panic.key, 'Panic button']] : [])]],
        ['arcade', 'Arcade', [['← ↑ → ↓', 'Steer in Snake (or W A S D)'], ['_', 'Start a game, or pause Snake and Pong'], ['↑ ↓', 'Move in Pong (or W and S)'], ['P', 'Pause Pong and the newer games'], ['_', 'Shoot in Orbit Pins (or Enter)']]],
        ['music', 'Music', [['_', 'Play or pause'], ['← →', 'Last or next'], ['↑ ↓', 'Volume'], ['M', 'Mute']]],
        ['video', 'Video', [['_', 'Play or pause (or K)'], ['← →', 'Skip 5 seconds'], ['J L', 'Skip 10 seconds'], ['↑ ↓', 'Volume'], ['F', 'Full screen'], ['M', 'Mute'], ['T', 'Cinema mode'], ['N', 'Next in the queue']]],
        ['tiktok', 'TikTok', [['↑ ↓', 'Last or next TikTok']]],
        ['sounds', 'Soundboard', [['1 Q A', 'Play a pad (its key is on it)'], ['_', 'Stop everything (or Esc)']]],
        ['chess', 'Chess', [['Esc', 'Clear arrows and premoves'], ['← →', 'Step through a game review']]],
        ['world', 'World quiz', [['Enter', 'Accept a small typo']]]
      ].sort((a, b) => (b[0] === currentTab) - (a[0] === currentTab));
      Party.modal('Keyboard shortcuts', `<div class="keys">${sets.map(([, name, rows]) => `<section><h3 class="h3">${name}</h3><dl>${rows.map(([key, what]) => `<div><dt>${k(key)}</dt><dd>${what}</dd></div>`).join('')}</dl></section>`).join('')}</div>`);
      const b = document.querySelector('#party-modal button'); if (b) b.focus();
    }
    document.addEventListener('keydown', e => {
      const combo = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
      const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      if (!combo && (typing || e.ctrlKey || e.metaKey || e.altKey || !(e.key === '/' || e.key === '?'))) return;
      if (e.repeat || document.body.classList.contains('panic-cover') || !$('gate').classList.contains('hidden') || !$('maintenance-screen').classList.contains('hidden') || document.querySelector('.modal:not(.hidden)')) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === '?') openShortcuts(); else openFind();
    });

    /* ---------- which games are alike ---------- */
    const LOOSE_GROUPS = new Set(['Top picks', 'New', 'Open source', 'Made here', ...Object.keys(GAME_PICKS)]);
    const DULL_WORDS = new Set('the and for with game games classic deluxe world master edition mania rush super cooking'.split(' '));
    const titleWords = g => findNorm(g.title).split(' ').filter(w => w.length > 2 && !DULL_WORDS.has(w) && !/^\d+d?$/.test(w));
    function similarGames(g, n) {
      const words = new Set(titleWords(g)), groups = g.groups.filter(x => !LOOSE_GROUPS.has(x)), picks = pickGroups(g.id), mix = radarSeeded(radarDay() * 1009 + g.title.length * 31);
      return ALL_GAMES.map(x => {
        if (x.id === g.id || x.external) return null;
        const w = titleWords(x).filter(y => words.has(y)).length, c = groups.filter(y => x.groups.includes(y)).length;
        return w || c ? [w * 3 + c * 2 + picks.filter(p => x.groups.includes(p)).length * 2 + (x.groups.includes('Top picks') ? .5 : 0) + mix(), x] : null; // the mix changes each day, so it isn't always the same row
      }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
    }

    /* ---------- shelves on Home ---------- */
    // what was played last, games and arcade together: 'g:id' or 'a:id', newest first
    function notePlayed(key) { if (store.json('nx_recent_play', [])[0] !== key) store.setJson('nx_recent_play', [key, ...store.json('nx_recent_play', []).filter(x => x !== key)].slice(0, 16)); }
    function recentPlays() {
      const games = gameRecent().map(g => 'g:' + g.id), arcade = Object.entries(store.json('nx_playtime', {})).filter(([k, s]) => k.startsWith('arcade:') && s >= 60).sort((a, b) => b[1] - a[1]).map(([k]) => 'a:' + k.slice(7));
      // a game cleared from "Continue playing" goes from here too
      const noted = store.json('nx_recent_play', []).filter(k => typeof k === 'string' && (k[0] === 'a' || games.includes(k)));
      return [...new Set([...noted, ...games, ...arcade])].filter(k => k[0] === 'g' || ARCADE_GAMES.includes(k.slice(2))).slice(0, 12);
    }
    const shelfTile = k => k[0] === 'g' ? gameTileHtml(GAME_BY_ID[k.slice(2)], 'home').replace("openGame('home', ", 'openCatalogueGame(')
      : `<button class="game-tile" onclick="openArcade('${k.slice(2)}')"><span class="gt-img shelf-arc">${arcadeIcon(k.slice(2))}<span class="gt-play">${icon('play')}</span></span><span class="gt-meta"><span class="gt-title truncate">${ARCADE_NAMES[k.slice(2)]}</span><span class="gt-cat">Arcade</span></span></button>`;
    // today's dozen from a hand-picked list
    function pickOfTheDay(group, n) { const l = ALL_GAMES.filter(g => g.groups.includes(group)), at = radarDay() * 5 % Math.max(1, l.length); return [...l.slice(at), ...l.slice(0, at)].slice(0, n); }
    const FriendLikes = { ids: [], at: 0, who: '' };
    async function loadFriendLikes() {
      const me = Auth.get(), names = friends(), who = me ? me.name + '|' + names.join() : '';
      if (who === FriendLikes.who && Date.now() - FriendLikes.at < 600000) return;
      Object.assign(FriendLikes, { who, at: Date.now(), ids: [] });
      if (!me || !names.length || !serverAvailable) return;
      try { const j = await api('/api/likes/friends', { method: 'POST', body: { names } }); if (FriendLikes.who === who) { FriendLikes.ids = j.games; if (currentTab === 'home') renderShelves(); } } catch (e) {}
    }
    function renderShelves() {
      const box = $('home-shelves'); if (!box || Games.h5 === 'idle' || Games.h5 === 'loading') return;
      const recent = recentPlays(), last = gameRecent()[0], alike = last ? similarGames(last, 12) : [], ids = gs => gs.map(g => 'g:' + g.id);
      const shelves = [
        ['Jump back in', recent],
        ['Your friends like', ids(FriendLikes.ids.map(id => GAME_BY_ID[id]).filter(Boolean).slice(0, 12))],
        [last ? 'Because you played ' + last.title : '', alike.length > 3 ? ids(alike) : []],
        ['Five-minute games', ids(pickOfTheDay('Five-minute', 12)), 'Five-minute'],
        ['Take it easy', ids(pickOfTheDay('Chill', 12)), 'Chill']
      ].filter(s => s[1].length).slice(0, 3); // slim: the page below was here first
      const was = [...box.querySelectorAll('.games-strip')].map(s => s.scrollLeft);
      box.innerHTML = shelves.map(([name, keys, cat]) => `<section class="shelf"><div class="row between"><h3 class="h3">${escapeHtml(name)}</h3>${cat ? `<button class="btn ghost sm" onclick="switchMainTab('games');setGameCat('${cat}')" aria-label="See all ${cat.toLowerCase()} games">See all</button>` : ''}</div><div class="games-strip">${keys.map(shelfTile).join('')}</div></section>`).join('');
      box.querySelectorAll('.games-strip').forEach((s, i) => { s.scrollLeft = was[i] || 0; });
    }
    // js-games.js calls this once the big catalogue has loaded (or failed to), and so does the search once it has more to list
    function onCatalogue() { if (Find.isOpen()) { const at = Find.at; Find.render(); Find.mark(Math.min(at, Math.max(0, Find.list.length - 1)), true); } if (currentTab === 'home') renderShelves(); }
    {
      const base = renderHome;
      renderHome = function () { base(); renderShelves(); setTimeout(() => { loadH5Catalog(); loadFriendLikes(); }, 600); }; // after the page itself
      const list = renderFriends;
      renderFriends = function () { list(); const b = $('friends-list'); if (b && friends().length) b.insertAdjacentHTML('beforeend', '<small class="muted friends-note">When you’ve both added each other, your favourite games count towards the other’s “Your friends like” row. It never says who liked what.</small>'); };
    }
