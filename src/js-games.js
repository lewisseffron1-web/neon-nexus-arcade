    /* =========================================================
       5c. GAMES: free, open-source browser games hosted on this site (oss/<game>/).
       Each runs in a sandboxed frame with no access to the site's logins or storage.
       Their saves are kept here, per game, through postMessage.
    ========================================================= */
    const OSS_GAMES = [
      { id: '2048', title: '2048', cat: 'Puzzle', entry: 'index.html', by: 'Gabriele Cirulli', lic: 'MIT', src: 'https://github.com/gabrielecirulli/2048', desc: 'Slide the numbered tiles and join matching ones to reach the 2048 tile.', how: 'Arrow keys or swipe to slide every tile.' },
      { id: 'hextris', title: 'Hextris', cat: 'Puzzle', entry: 'index.html', by: 'Logan Engstrom, Garrett Finucane, Noah Moroze and Michael Yang', lic: 'GPL-3.0', src: 'https://github.com/Hextris/hextris', desc: 'Spin the hexagon to stack falling blocks into groups of the same colour.', how: 'Left and right arrows (or tap the sides) to rotate.' },
      { id: 'clumsy-bird', title: 'Clumsy Bird', cat: 'Arcade', entry: 'index.html', by: 'Ellison Leão', lic: 'GPL-3.0', src: 'https://github.com/ellisonleao/clumsy-bird', desc: 'Flap through the gaps without hitting anything.', how: 'Click, tap or press Space to flap.' },
      { id: 'avabranch', title: 'Avabranch', cat: 'Arcade', entry: 'index.html', by: 'Zolmeister', lic: 'MIT', src: 'https://github.com/Zolmeister/avabranch', desc: 'Steer your growing line between the falling blocks, and branch to survive.', how: 'Enter to start, left/right arrows to steer, Space to branch.' },
      { id: 'pond', title: 'The Pond', cat: 'Arcade', entry: 'index.html', by: 'Zolmeister', lic: 'GPL-3.0', src: 'https://github.com/Zolmeister/pond', desc: 'A calm, relaxing game: swim around the pond, eat and grow.', how: 'Move with the mouse or your finger.' },
      { id: 'zop', title: 'Zop', cat: 'Puzzle', entry: 'index.html', by: 'Zolmeister', lic: 'MIT', src: 'https://github.com/Zolmeister/zop', desc: 'Connect dots of the same colour to clear them. Make a loop to clear them all.', how: 'Drag across neighbouring dots of one colour.' },
      { id: 'alien-invasion', title: 'Alien Invasion', cat: 'Arcade', entry: 'index.html', by: 'Pascal Rettig (Cykod)', lic: 'GPL / MIT', src: 'https://github.com/cykod/AlienInvasion', desc: 'Shoot down the waves of alien ships before they get you.', how: 'Arrow keys to move, Space to fire.' },
      { id: 'particle-clicker', title: 'Particle Clicker', cat: 'Clicker', entry: 'index.html', by: 'Igor Babuschkin, Kevin Dungs, Tadej Novak and Gabor Biro', lic: 'MIT', src: 'https://github.com/particle-clicker/particle-clicker', desc: 'Click the detector to collect data, hire researchers and discover real particle physics.', how: 'Click the detector, then spend data on research and upgrades.' },
      { id: 'astray', title: 'Astray', cat: '3D', entry: 'index.html', by: 'Rye Terrell', lic: 'Public domain (Unlicense)', src: 'https://github.com/wwwtyro/Astray', desc: 'Roll a ball out of a 3D maze. Each level gets bigger.', how: 'Arrow keys to roll. Hold I for help.' },
      { id: 'the-house', title: 'The House', cat: 'Adventure', entry: '', by: 'Artur Kot', lic: 'MIT', src: 'https://github.com/arturkot/the-house-game', desc: 'A spooky point-and-click puzzle: you’re in a strange house. Can you find the way out?', how: 'Click around each room to explore and use things.' },
      { id: 'coil', title: 'Coil', cat: 'Arcade', entry: 'index.html', by: 'Hakim El Hattab', lic: 'MIT', src: 'https://github.com/leereilly/Coil', desc: 'Wrap your trail around the enemies to destroy them before they hatch.', how: 'Move with the mouse. Circle enemies with your trail.' },
      { id: 'shape', title: 'Shape Experiment', cat: 'Puzzle', entry: 'index.html', by: 'Max Irwin', lic: 'MIT', src: 'https://github.com/binarymax/shape', desc: 'A reflex test: identify each shape as fast as you can.', how: 'Click Begin, then pick the matching shape.' },
      { id: 'save-the-forest', title: 'Save the Forest', cat: 'Arcade', entry: 'index.html', by: 'Varun Malhotra', lic: 'MIT', src: 'https://github.com/softvar/save-the-forest', desc: 'Fly your magical water tank over the forest and put out the fires.', how: 'The game shows its controls when it starts.' },
      { id: 'beatrix', title: 'Beatrix', cat: 'Puzzle', entry: 'index.html', by: 'Cong Xu', lic: 'MIT', src: 'https://github.com/cxong/Beatrix', desc: 'A music puzzle: arrange the drums to catch the beats and play the right rhythm.', how: 'The game shows its controls when it starts.' },
      { id: 'drunken-viking', title: 'Drunken Viking', cat: 'Puzzle', entry: 'index.html', by: 'Cong Xu', lic: 'MIT', src: 'https://github.com/cxong/DrunkenViking', desc: 'Retrace your viking’s drunken rampage in reverse time.', how: 'Arrow keys to move.' },
      { id: 'swap', title: 'Swap', cat: 'Puzzle', entry: 'index.html', by: 'Noah Moroze', lic: 'CC BY-SA 4.0', src: 'https://github.com/nmoroze/swap', desc: 'A tile puzzle where you switch which character you control to reach the goal. 25 levels.', how: 'The game shows its controls when it starts.' },
      { id: 'parity', title: 'Parity', cat: 'Puzzle', entry: 'index.html', by: 'Abe Fehr', lic: 'MIT', src: 'https://github.com/abejfehr/parity', desc: 'A numbers puzzle: make every number on the 3×3 board the same.', how: 'The game shows its controls when it starts.' },
      { id: 'sudoku', title: 'Sudoku', cat: 'Puzzle', entry: 'sudoku.html', by: 'Thomas Baruchel', lic: 'MIT', src: 'https://github.com/baruchel/sudoku-js', desc: 'Clean, classic sudoku with new puzzles every game.', how: 'Pick a square and type a number from 1 to 9.' },
      { id: 'orbium', title: 'Orbium', cat: 'Puzzle', entry: 'index.html', by: 'Björn Nilsson', lic: 'GPL-2.0', src: 'https://github.com/bni/orbium', desc: 'Spin the wheels to fill each one with marbles of a single colour.', how: 'The game shows its controls when it starts.' },
      { id: 'matching-pairs', title: 'Matching Pairs', cat: 'Puzzle', entry: 'index.html', by: 'Sandeep Nambiar', lic: 'MIT', src: 'https://github.com/gamedolphin/matching-pairs', desc: 'Flip the cards and find all the matching pairs.', how: 'Click two cards to turn them over.' },
      { id: 'follow-me', title: 'Follow Me!', cat: 'Puzzle', entry: 'index.html', by: 'gamedolphin', lic: 'MIT', src: 'https://github.com/gamedolphin/follow_me_JavaScript_simon_clone', desc: 'A memory game: watch the colour pattern, then repeat it.', how: 'Double-tap to start, then click the colours in order.' },
      { id: 'onslaught-arena', title: 'Onslaught! Arena', cat: 'Action', entry: 'index.html', by: 'Lost Decade Games', lic: 'GPL', src: 'https://github.com/lostdecade/onslaught_arena', desc: 'Fight off hordes of classic medieval monsters in a fast arcade arena.', how: 'The game shows its controls when it starts.' },
      { id: 'heal-em-all', title: 'Heal ’em All', cat: 'Action', entry: 'index.html', by: '@krzysu and @pawelmadeja', lic: 'GPL-3.0', src: 'https://github.com/krzysu/game-off-2013', desc: 'Explore an old graveyard and heal as many zombies as you can, without becoming one.', how: 'The game shows its controls when it starts.' }
    ].map(g => ({ ...g, url: '/oss/' + g.id + '/' + g.entry, thumb: '/oss/thumbs/' + g.id + '.jpg', w: 800, h: 600, tags: '' }));
    const OSS_BY_ID = Object.fromEntries(OSS_GAMES.map(g => [g.id, g]));
    const GAME_CATS = ['All', ...[...new Set(OSS_GAMES.map(g => g.cat))]];
    const Games = { cat: 'All', q: '', total: 0, list: [], current: null };
    // only keep games that still exist (older saves may list games from the old catalogue)
    const keepOss = list => list.map(g => OSS_BY_ID[g && g.id]).filter(Boolean);
    function gameRecent() { return keepOss(store.json('nx_games_recent', [])); }
    function gameFavs() { return keepOss(store.json('nx_games_favs', [])); }
    function gameIsFav(id) { return gameFavs().some(g => g.id === id); }

    function loadGames() {
      let list = OSS_GAMES;
      if (Games.cat !== 'All') list = list.filter(g => g.cat === Games.cat);
      if (Games.q) { const words = Games.q.toLowerCase().split(/\s+/); list = list.filter(g => { const h = (g.title + ' ' + g.cat + ' ' + g.desc + ' ' + g.by).toLowerCase(); return words.every(w => h.includes(w)); }); }
      Games.list = list; Games.total = list.length;
      renderGames();
    }
    function gameTileHtml(g, from) {
      return `<button class="game-tile" onclick="openGame('${from}', '${escapeHtml(g.id)}')" title="${escapeHtml(g.title)}">
        <span class="gt-img"><img src="${escapeHtml(g.thumb)}" alt="" loading="lazy" onerror="this.remove()"><span class="gt-play">${icon('play')}</span>${gameIsFav(g.id) ? '<span class="gt-fav">♥</span>' : ''}</span>
        <span class="gt-meta"><span class="gt-title truncate">${escapeHtml(g.title)}</span><span class="gt-cat">${escapeHtml(g.cat)}</span></span>
      </button>`;
    }
    const gameSources = {};
    function renderGames() {
      const box = $('games-browse'); if (!box) return;
      $('games-chips').innerHTML = GAME_CATS.map(c => `<button class="chip ${Games.cat === c ? 'active' : ''}" onclick="setGameCat('${c}')">${c === 'All' ? 'All games' : c}</button>`).join('');
      let html = '';
      if (Games.cat === 'All' && !Games.q) {
        const recent = gameRecent(), favs = gameFavs();
        gameSources.recent = recent; gameSources.favs = favs;
        if (recent.length) html += `<div class="row between games-row-head"><div class="h2">Continue playing</div><button class="btn ghost sm" onclick="store.setJson('nx_games_recent',[]);renderGames()">Clear</button></div><div class="games-strip">${recent.slice(0, 12).map(g => gameTileHtml(g, 'recent')).join('')}</div>`;
        if (favs.length) html += `<div class="row between games-row-head"><div class="h2">Your favourites</div></div><div class="games-strip">${favs.slice(0, 24).map(g => gameTileHtml(g, 'favs')).join('')}</div>`;
      }
      gameSources.list = Games.list;
      const heading = Games.q ? `Results for “${escapeHtml(Games.q)}”` : Games.cat === 'All' ? 'All games' : escapeHtml(Games.cat) + ' games';
      html += `<div class="row between games-row-head"><div class="h2">${heading}</div><span class="muted mono" style="font-size:12px">${Games.total} game${Games.total === 1 ? '' : 's'}</span></div>`;
      html += Games.list.length ? `<div class="games-grid">${Games.list.map(g => gameTileHtml(g, 'list')).join('')}</div>` : `<div class="empty">No games match that. Try another word.</div>`;
      html += `<div class="muted" style="font-size:12px;text-align:center;margin-top:18px">Every game here is free, open-source software, hosted on this site. Credits and licences are on each game’s page.</div>`;
      box.innerHTML = html;
    }
    function setGameCat(c) { Games.cat = c; loadGames(); }
    function openGame(from, id) {
      const g = (gameSources[from] || []).find(x => x.id === id) || OSS_BY_ID[id];
      if (g) playGame(g);
    }
    // per-game saves, kept in this browser (and synced with the account like other settings)
    const ossSaveKey = id => 'nx_oss_' + id;
    function ossSaved(id) { try { return JSON.parse(localStorage.getItem(ossSaveKey(id)) || '{}') || {}; } catch (e) { return {}; } }
    window.addEventListener('message', e => {
      const g = Games.current, f = $('gv-stage') && $('gv-stage').querySelector('iframe');
      if (!g || !f || e.source !== f.contentWindow || !e.data || e.data.nxOss !== g.id || typeof e.data.data !== 'object') return;
      try { const s = JSON.stringify(e.data.data); if (s.length < 60000) localStorage.setItem(ossSaveKey(g.id), s); } catch (err) {}
    });
    function playGame(g) {
      g = OSS_BY_ID[g.id] || g;
      Games.current = g;
      const recent = gameRecent().filter(x => x.id !== g.id); recent.unshift(g); store.setJson('nx_games_recent', recent.slice(0, 24).map(x => ({ id: x.id })));
      $('games-browse-wrap').classList.add('hidden');
      $('game-view').classList.remove('hidden');
      $('gv-title').textContent = g.title;
      $('gv-cat').textContent = g.cat;
      $('gv-desc').innerHTML = `${escapeHtml(g.desc)}<br><span class="muted" style="font-size:12px">Made by ${escapeHtml(g.by)} · ${escapeHtml(g.lic)} licence · <a href="${escapeHtml(g.src)}" target="_blank" rel="noopener noreferrer">source code</a></span>`;
      $('gv-how').textContent = g.how || 'Follow the instructions inside the game.';
      $('gv-how-wrap').classList.toggle('hidden', !g.how);
      updateGameFavBtn();
      const stage = $('gv-stage');
      stage.style.setProperty('--ar', g.w + ' / ' + g.h);
      stage.style.setProperty('--arn', (g.w / g.h).toFixed(4));
      stage.innerHTML = `<div class="gv-loading"><span class="spinner"></span><span>Loading ${escapeHtml(g.title)}…</span></div>`;
      const f = document.createElement('iframe');
      const saved = ossSaved(g.id);
      f.src = g.url + (Object.keys(saved).length ? '#nxs=' + encodeURIComponent(JSON.stringify(saved)) : '');
      f.title = g.title;
      f.allow = 'autoplay; fullscreen; gamepad';
      f.setAttribute('allowfullscreen', '');
      // no allow-same-origin: the game can't see this site's storage or logins
      f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
      f.setAttribute('referrerpolicy', 'no-referrer');
      f.onload = () => { stage.querySelector('.gv-loading')?.remove(); try { f.focus(); } catch (e) {} };
      stage.appendChild(f);
      const more = OSS_GAMES.filter(x => x.cat === g.cat && x.id !== g.id).slice(0, 8);
      gameSources.more = more;
      $('gv-more').innerHTML = more.length ? more.map(x => gameTileHtml(x, 'more')).join('') : '<div class="muted" style="font-size:12.5px">Browse the games for more.</div>';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    function closeGame() {
      Games.current = null;
      $('gv-stage').innerHTML = '';
      $('game-view').classList.add('hidden');
      $('games-browse-wrap').classList.remove('hidden');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      renderGames();
    }
    function reloadGame() { if (Games.current) playGame(Games.current); }
    function gameFullscreen() {
      const st = $('gv-stage');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (st.requestFullscreen) st.requestFullscreen().catch(() => showToast('Fullscreen is not available here'));
      else if (st.webkitRequestFullscreen) st.webkitRequestFullscreen();
    }
    function toggleGameFav() {
      const g = Games.current; if (!g) return;
      let favs = gameFavs();
      if (favs.some(x => x.id === g.id)) { favs = favs.filter(x => x.id !== g.id); showToast('Removed from favourites'); }
      else { favs.unshift(g); showToast('Added to favourites'); }
      store.setJson('nx_games_favs', favs.slice(0, 100).map(x => ({ id: x.id })));
      updateGameFavBtn();
    }
    function updateGameFavBtn() { const b = $('gv-fav'); if (b && Games.current) b.classList.toggle('on', gameIsFav(Games.current.id)); }
    function initGames() {
      let t;
      $('games-search').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { Games.q = e.target.value.trim(); loadGames(); }, 200); });
      $('games-search-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); Games.q = $('games-search').value.trim(); loadGames(); });
    }
    let gamesStarted = false;
    function onGamesTab() { if (!gamesStarted) { gamesStarted = true; loadGames(); } else if (!Games.current) renderGames(); }
