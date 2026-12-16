
    /* =========================================================
       5c. GAMES CATALOGUE: thousands of HTML5 games licensed for embedding (GameMonetize publisher feed)
    ========================================================= */
    const GAME_CATS = ['All', 'Puzzle', 'Hypercasual', 'Arcade', 'Adventure', 'Racing', 'Shooting', 'Sports', 'Girls', 'Clicker', 'Action', 'Stickman', '3D', 'Multiplayer', 'Boys', 'Cooking', 'Soccer'];
    const Games = { cat: 'All', q: '', page: 1, per: 48, total: 0, list: [], loading: false, error: '', current: null, local: null, reqId: 0 };
    function gameRecent() { return store.json('nx_games_recent', []); }
    function gameFavs() { return store.json('nx_games_favs', []); }
    function gameIsFav(id) { return gameFavs().some(g => g.id === id); }

    // Same shaping as the server, for when the page runs without it (the downloaded copy).
    function slimFeedGame(g) {
      const dec = s => { const t = document.createElement('textarea'); t.innerHTML = String(s || ''); return t.value.replace(/[#*_`]{1,6}\s?/g, '').replace(/\s+/g, ' ').trim(); };
      if (!/^https:\/\/html5\.gamemonetize\.(co|com)\//.test(g.url || '')) return null;
      return { id: String(g.id), title: dec(g.title), cat: dec(g.category) || 'Other', tags: dec(g.tags), desc: dec(g.description).slice(0, 400), how: dec(g.instructions).slice(0, 300), url: g.url, thumb: /^https:\/\//.test(g.thumb || '') ? g.thumb : '', w: parseInt(g.width, 10) || 800, h: parseInt(g.height, 10) || 600 };
    }
    async function gamesFetch(params) {
      if (serverAvailable) {
        try {
          const d = await fetchJson('/api/games?' + new URLSearchParams(params), 25000);
          if (d && d.ok) return d;
        } catch (e) { /* fall back to the public feed */ }
      }
      if (!Games.local) {
        const raw = await fetchJson('https://gamemonetize.com/feed.php?format=0&page=1', 30000);
        Games.local = (raw || []).map(slimFeedGame).filter(Boolean);
      }
      let list = Games.local;
      if (params.cat && params.cat !== 'All') list = list.filter(g => g.cat === params.cat);
      if (params.q) { const words = params.q.toLowerCase().split(/\s+/); list = list.filter(g => { const h = (g.title + ' ' + g.tags + ' ' + g.cat).toLowerCase(); return words.every(w => h.includes(w)); }); }
      const page = params.page || 1, per = params.per || 48;
      return { ok: true, total: list.length, games: list.slice((page - 1) * per, page * per) };
    }
    async function loadGames(reset = true) {
      const id = ++Games.reqId;
      if (reset) { Games.page = 1; Games.list = []; }
      Games.loading = true; Games.error = '';
      renderGames();
      try {
        const d = await gamesFetch({ cat: Games.cat, q: Games.q, page: Games.page, per: Games.per });
        if (id !== Games.reqId) return;
        Games.total = d.total; Games.list = Games.list.concat(d.games || []);
      } catch (e) {
        if (id !== Games.reqId) return;
        Games.error = e.message || 'unavailable';
      }
      Games.loading = false;
      renderGames();
    }
    function gamesMore() { Games.page++; loadGames(false); }
    function gameTileHtml(g, from) {
      return `<button class="game-tile" onclick="openGame('${from}', '${escapeHtml(g.id)}')" title="${escapeHtml(g.title)}">
        <span class="gt-img">${g.thumb ? `<img src="${escapeHtml(g.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span class="gt-play">${icon('play')}</span>${gameIsFav(g.id) ? '<span class="gt-fav">♥</span>' : ''}</span>
        <span class="gt-meta"><span class="gt-title truncate">${escapeHtml(g.title)}</span><span class="gt-cat">${escapeHtml(g.cat)}</span></span>
      </button>`;
    }
    const gameSources = {};
    function renderGames() {
      const box = $('games-browse'); if (!box) return;
      $('games-chips').innerHTML = GAME_CATS.map(c => `<button class="chip ${Games.cat === c ? 'active' : ''}" onclick="setGameCat('${c}')">${c === 'All' ? 'All games' : c}</button>`).join('');
      let html = '';
      const browsingHome = Games.cat === 'All' && !Games.q;
      if (browsingHome) {
        const recent = gameRecent(), favs = gameFavs();
        gameSources.recent = recent; gameSources.favs = favs;
        if (recent.length) html += `<div class="row between games-row-head"><div class="h2">Continue playing</div><button class="btn ghost sm" onclick="store.setJson('nx_games_recent',[]);renderGames()">Clear</button></div><div class="games-strip">${recent.slice(0, 12).map(g => gameTileHtml(g, 'recent')).join('')}</div>`;
        if (favs.length) html += `<div class="row between games-row-head"><div class="h2">Your favourites</div></div><div class="games-strip">${favs.slice(0, 24).map(g => gameTileHtml(g, 'favs')).join('')}</div>`;
      }
      gameSources.list = Games.list;
      const heading = Games.q ? `Results for “${escapeHtml(Games.q)}”` : Games.cat === 'All' ? 'All games' : escapeHtml(Games.cat) + ' games';
      html += `<div class="row between games-row-head"><div class="h2">${heading}</div><span class="muted mono" style="font-size:12px">${Games.total ? Games.total.toLocaleString() + ' games' : ''}</span></div>`;
      if (Games.error && !Games.list.length) html += `<div class="empty">Couldn't load the game catalogue (${escapeHtml(Games.error)}).<br><button class="btn sm" style="margin-top:10px" onclick="loadGames()">Try again</button></div>`;
      else if (!Games.list.length && Games.loading) html += `<div class="games-grid">${Array.from({ length: 12 }, () => '<div class="game-tile skeleton"><span class="gt-img"></span><span class="gt-meta"><span class="sk-line"></span></span></div>').join('')}</div>`;
      else if (!Games.list.length) html += `<div class="empty">No games match that. Try another word.</div>`;
      else {
        html += `<div class="games-grid">${Games.list.map(g => gameTileHtml(g, 'list')).join('')}</div>`;
        if (Games.list.length < Games.total) html += `<div class="row" style="justify-content:center;margin-top:18px"><button class="btn" onclick="gamesMore()" ${Games.loading ? 'disabled' : ''}>${Games.loading ? '<span class="spinner" style="width:14px;height:14px"></span>Loading…' : 'Load more games'}</button></div>`;
      }
      box.innerHTML = html;
    }
    function setGameCat(c) { Games.cat = c; loadGames(); }
    function openGame(from, id) {
      const g = (gameSources[from] || []).find(x => x.id === id);
      if (g) playGame(g);
    }
    function playGame(g) {
      Games.current = g;
      const recent = gameRecent().filter(x => x.id !== g.id); recent.unshift(g); store.setJson('nx_games_recent', recent.slice(0, 24));
      $('games-browse-wrap').classList.add('hidden');
      $('game-view').classList.remove('hidden');
      $('gv-title').textContent = g.title;
      $('gv-cat').textContent = g.cat;
      $('gv-desc').textContent = g.desc || 'No description.';
      $('gv-how').textContent = g.how || 'Follow the instructions inside the game.';
      $('gv-how-wrap').classList.toggle('hidden', !g.how);
      updateGameFavBtn();
      const stage = $('gv-stage');
      stage.style.setProperty('--ar', (g.w || 800) + ' / ' + (g.h || 600));
      stage.style.setProperty('--arn', ((g.w || 800) / (g.h || 600)).toFixed(4));
      stage.innerHTML = `<div class="gv-loading"><span class="spinner"></span><span>Loading ${escapeHtml(g.title)}…</span></div>`;
      const f = document.createElement('iframe');
      f.src = g.url;
      f.title = g.title;
      f.allow = 'autoplay; fullscreen; gamepad; accelerometer; gyroscope';
      f.setAttribute('allowfullscreen', '');
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms');
      f.setAttribute('referrerpolicy', 'origin');
      f.onload = () => { stage.querySelector('.gv-loading')?.remove(); try { f.focus(); } catch (e) {} };
      stage.appendChild(f);
      // more like this
      const more = Games.list.filter(x => x.cat === g.cat && x.id !== g.id).slice(0, 8);
      gameSources.more = more;
      $('gv-more').innerHTML = more.length ? more.map(x => gameTileHtml(x, 'more')).join('') : '<div class="muted" style="font-size:12.5px">Browse the catalogue for more.</div>';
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
      store.setJson('nx_games_favs', favs.slice(0, 100));
      updateGameFavBtn();
    }
    function updateGameFavBtn() { const b = $('gv-fav'); if (b && Games.current) b.classList.toggle('on', gameIsFav(Games.current.id)); }
    function initGames() {
      let t;
      $('games-search').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { Games.q = e.target.value.trim(); loadGames(); }, 350); });
      $('games-search-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); Games.q = $('games-search').value.trim(); loadGames(); });
    }
    let gamesStarted = false;
    function onGamesTab() { if (!gamesStarted) { gamesStarted = true; loadGames(); } else if (!Games.current) renderGames(); }
