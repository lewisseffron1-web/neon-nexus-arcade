    /* =========================================================
       5c. GAMES: two sources.
       - Free, open-source browser games hosted on this site (oss/<game>/). Each runs in a
         sandboxed frame with no access to the site's logins or storage. Their saves are kept
         here, per game, through postMessage.
       - The html5games.com catalogue: free games Famobi offers for other sites to embed,
         played from play.famobi.com. The list is loaded from /games/html5games.json.
    ========================================================= */
    // hand-picked from the catalogue: a round takes a few minutes / nothing rushes you (test/find.test.js checks they all exist)
    const h5Ids = s => s.split(' ').map(x => 'h5-' + x);
    const GAME_PICKS = {
      'Five-minute': new Set(['hextris', 'clumsy-bird', 'alien-invasion', 'avabranch', 'follow-me', 'coil', ...h5Ids('slope 2cars knife-rain color-pin circle-rush timber-man penguin-skip stick-freak rise-up twisty-lines paper-plane-flight curve-ball-3d om-nom-run neon-swing stack-smash neon-tower city-dunk 3d-bowling 3d-darts hop-dont-stop fast-circles swooop dont-crash rabbit-punch piano-steps freaking-math tap-tap-dunk bubble-woods 3d-free-kick slime-road go-around ufo-run pizza-ninja-3')]),
      Chill: new Set(['pond', 'zop', '2048', 'sudoku', 'matching-pairs', ...h5Ids('mandala-coloring-book jigsaw-puzzle-deluxe jigsaw-puzzle-classic color-pixel-art-classic solitaire-classic mahjong-relax word-search-classic garden-bloom sudoku-classic happy-panda emoji-flow color-water-sort-3d 0h-h1 0h-n0 glow-lines mahjong-flowers solitaire-klondike spot-the-cat kids-color-book dominoes-classic mini-putt-garden tabby-island kids-tangram yatzy-classic onet-world butterfly-shimai hex-zen coffee-mahjong thread-fever')])
    };
    const pickGroups = id => Object.keys(GAME_PICKS).filter(k => GAME_PICKS[k].has(id));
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
    ].map(g => ({ ...g, url: '/oss/' + g.id + '/' + g.entry, thumb: '/oss/thumbs/' + g.id + '.jpg', w: 800, h: 600, tags: '', oss: true,
      groups: [{ Clicker: 'Arcade', '3D': 'Arcade', Adventure: 'Puzzle' }[g.cat] || g.cat, 'Open source', ...pickGroups(g.id)] }));
    // games made for this site (arena/ and nimbus/: Rust compiled to WebAssembly. undercut/ and nighttrain/: JavaScript. Served from /arena/, /nimbus/, /undercut/ and /nighttrain/)
    const OWN_GAMES = [
      { id: 'night-train', title: 'Night Train', cat: 'Action', groups: ['Action', 'Made here'], url: '/nighttrain/', thumb: '/nighttrain/thumb.jpg', w: 16, h: 9, fill: true, // fill: the whole screen on a phone
        tags: '', own: true, by: 'LS Arcade',
        desc: 'You’re the crew of the last train out, and the Dark is right behind it. Stoke the boiler, mend the holes, aim the lamp and fire the guns until morning. Alone with bot mates, or with up to 3 friends using a code.',
        how: 'A and D walk, W and S climb, Space or a click does whatever the words above your head say. Aim with the mouse. E lets go of a gun. Gamepads and phones work too.' },
      { id: 'undercut', title: 'Undercut', cat: 'Racing', groups: ['Racing', 'Made here'], url: '/undercut/', thumb: '/undercut/thumb.jpg', w: 16, h: 9, tags: '', own: true, by: 'LS Arcade',
        desc: 'Realistic 3D racing in F1-style and GT cars. Pick your tyres, watch for rain, and don’t crash: whatever you hit breaks. Race bots, or up to 8 friends on your Wi-Fi, alone or in teams.',
        how: 'Arrow keys or WASD to drive. 1 to 5 picks your next tyres, P pits, C changes the camera, R puts you back on the road. Gamepads and phones work too.' },
      { id: 'nimbus-nine', title: 'Nimbus Nine', cat: 'Sport', groups: ['Sport', 'Made here'], url: '/nimbus/', thumb: '/nimbus/thumb.jpg', w: 16, h: 9, tags: '', own: true, by: 'LS Arcade',
        desc: 'Golf on islands above the clouds: 27 holes over three courses, with wind, ponds, updrafts, and rings that give power-ups. Play alone or with up to 8 friends using a code.',
        how: 'Pull back from the ball and let go to swing. Drag anywhere else to look around and aim. Tap a club to change it, or press 1 to 9 and 0. Works on phones too.' },
      { id: 'block-arena', title: 'Block Arena', cat: 'Action', groups: ['Action', 'Made here'], url: '/arena/', thumb: '/arena/thumb.jpg', w: 16, h: 9, tags: '', own: true, by: 'LS Arcade',
        desc: 'Blocky mace PvP in a grassy arena. Smash from the sky with the mace, throw Ender Pearls and Wind Charges, pop Totems of Undying, and fight bots or a practice dummy.',
        how: 'Click the game to lock the mouse. WASD to move, Space to jump, Ctrl to sprint, left click to hit, right click to use, E for the inventory, Esc for the menu. Computer only.' }
    ];
    const EXTERNAL_GAMES = [
      { id: 'eaglercraft', title: 'Eaglercraft 1.12.2', cat: 'Adventure', groups: ['Adventure'],
        url: 'https://eaglercraft.ir/play/1.12.2?touch=false&userscript=', thumb: '',
        w: 16, h: 9, by: 'Eaglercraft.ir', external: true,
        desc: 'Open the Eaglercraft 1.12.2 browser game from Eaglercraft.ir.',
        how: 'Use the controls shown by the game. If the embed does not load, open the original page.' }
    ];
    const OSS_BY_ID = Object.fromEntries([...OWN_GAMES, ...EXTERNAL_GAMES, ...OSS_GAMES].map(g => [g.id, g]));
    let ALL_GAMES = [...OWN_GAMES, ...EXTERNAL_GAMES, ...OSS_GAMES];
    let GAME_BY_ID = { ...OSS_BY_ID };
    let GAME_CATS = ['All', 'Made here', ...Object.keys(GAME_PICKS), 'Open source'];
    const GAMES_PAGE = 60;
    const Games = { cat: 'All', q: '', total: 0, list: [], current: null, shown: GAMES_PAGE, h5: 'idle' };
    const H5_PLAY = 'https://play.famobi.com/', H5_THUMB = 'https://img.cdn.famobi.com/portal/html5games/images/tmp/180/';
    function loadH5Catalog() {
      if (Games.h5 === 'loading' || Games.h5 === 'ready') return;
      Games.h5 = 'loading';
      fetch('/games/html5games.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => {
        const groups = j.groups || [];
        const h5 = (j.games || []).filter(a => Array.isArray(a) && /^[a-z0-9-]+$/.test(a[1] || '')).map(([title, slug, thumb, idx, desc]) => {
          const gs = (idx || []).map(i => groups[i]).filter(Boolean);
          return { id: 'h5-' + slug, title: String(title), cat: gs.find(x => x !== 'Top picks' && x !== 'New') || gs[0] || 'Arcade', groups: [...gs, ...pickGroups('h5-' + slug)],
            url: H5_PLAY + slug + '/A1000-10', thumb: thumb ? H5_THUMB + encodeURIComponent(thumb) : '', desc: String(desc || ''), by: 'Famobi', w: 16, h: 9, tags: '', h5: true };
        });
        ALL_GAMES = [...OWN_GAMES, ...EXTERNAL_GAMES, ...h5, ...OSS_GAMES];
        GAME_BY_ID = Object.fromEntries(ALL_GAMES.map(g => [g.id, g]));
        GAME_CATS = ['All', 'Made here', ...Object.keys(GAME_PICKS), ...groups.filter(c => ALL_GAMES.some(g => g.groups.includes(c))), ...(groups.includes('Open source') ? [] : ['Open source'])];
        Games.h5 = 'ready';
      }).catch(() => { Games.h5 = 'failed'; }).finally(() => { if (gamesStarted && !Games.current) loadGames(); onCatalogue(); });
    }
    function retryH5() { Games.h5 = 'idle'; loadH5Catalog(); renderGames(); }
    // only keep games that still exist (older saves may list games from the old catalogue)
    const keepGames = list => list.map(g => GAME_BY_ID[g && g.id]).filter(Boolean);
    function gameRecent() { return keepGames(store.json('nx_games_recent', [])); }
    function gameFavs() { return keepGames(store.json('nx_games_favs', [])); }
    function gameIsFav(id) { return store.json('nx_games_favs', []).some(g => g && g.id === id); }
    // saved id lists: until the catalogue has loaded, keep ids we don't know yet
    function gameIdList(key) { const raw = store.json(key, []).filter(x => x && typeof x.id === 'string'); return Games.h5 === 'ready' ? raw.filter(x => GAME_BY_ID[x.id]) : raw; }

    function loadGames() {
      let list = ALL_GAMES;
      if (Games.cat !== 'All') list = list.filter(g => g.groups.includes(Games.cat));
      if (Games.q) { const words = Games.q.toLowerCase().split(/\s+/); list = list.filter(g => { const h = (g.title + ' ' + g.groups.join(' ') + ' ' + g.desc + ' ' + g.by).toLowerCase(); return words.every(w => h.includes(w)); }); }
      Games.list = list; Games.total = list.length; Games.shown = GAMES_PAGE;
      renderGames();
    }
    function moreGames() { Games.shown += GAMES_PAGE * 2; renderGames(); }
    function gameTileHtml(g, from) {
      return `<button class="game-tile" onclick="openGame('${from}', '${escapeHtml(g.id)}')" title="${escapeHtml(g.title)}">
        <span class="gt-img">${g.thumb ? `<img src="${escapeHtml(g.h5 && proxyThumbsOn() ? viaProxy(g.thumb) : g.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="gt-play">${icon('play')}</span>${gameIsFav(g.id) ? '<span class="gt-fav">♥</span>' : ''}</span>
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
        html += `<button class="arena-feature" onclick="openGame('list', 'night-train')"><img src="/nighttrain/thumb.jpg" alt="" onerror="this.remove()"><span class="af-text"><span class="af-tag">New · made here</span><span class="af-title">Night Train</span><span class="af-desc">Keep the last train ahead of the Dark until morning. Stoke, mend, aim and shoot, alone with bot mates or with up to 3 friends. Phones and computers.</span><span class="btn primary sm">${icon('play')} Play</span></span></button>`;
        html += `<button class="arena-feature" onclick="openGame('list', 'undercut')"><img src="/undercut/thumb.jpg" alt="" onerror="this.remove()"><span class="af-text"><span class="af-tag">Made here</span><span class="af-title">Undercut</span><span class="af-desc">3D racing where tyres, rain and crashes decide who wins. Race your friends on the same Wi-Fi, 2v2 or everyone for themselves, with bots filling the grid.</span><span class="btn primary sm">${icon('play')} Play</span></span></button>`;
        html += `<button class="arena-feature" onclick="openGame('list', 'block-arena')"><img src="/arena/thumb.jpg" alt="" onerror="this.remove()"><span class="af-text"><span class="af-tag">Made here</span><span class="af-title">Block Arena</span><span class="af-desc">Blocky mace PvP: smash from the sky, Ender Pearls, Wind Charges and Totems of Undying. Fight bots or the practice dummy.</span><span class="btn primary sm">${icon('play')} Play</span></span></button>`;
        html += `<button class="arena-feature" onclick="openGame('list', 'nimbus-nine')"><img src="/nimbus/thumb.jpg" alt="" onerror="this.remove()"><span class="af-text"><span class="af-tag">Made here</span><span class="af-title">Nimbus Nine</span><span class="af-desc">Golf on islands above the clouds. Pull back, let go, and fly through rings for power-ups. 27 holes, alone or with up to 8 friends. Phones and computers.</span><span class="btn primary sm">${icon('play')} Play</span></span></button>`;
        if (recent.length) html += `<div class="row between games-row-head"><div class="h2">Continue playing</div><button class="btn ghost sm" onclick="store.setJson('nx_games_recent',[]);renderGames()">Clear</button></div><div class="games-strip">${recent.slice(0, 12).map(g => gameTileHtml(g, 'recent')).join('')}</div>`;
        if (favs.length) html += `<div class="row between games-row-head"><div class="h2">Your favourites</div></div><div class="games-strip">${favs.slice(0, 24).map(g => gameTileHtml(g, 'favs')).join('')}</div>`;
      }
      gameSources.list = Games.list;
      const heading = Games.q ? `Results for “${escapeHtml(Games.q)}”` : Games.cat === 'All' ? 'All games' : escapeHtml(Games.cat) + ' games';
      html += `<div class="row between games-row-head"><div class="h2">${heading}</div><span class="muted mono" style="font-size:12px">${Games.total} game${Games.total === 1 ? '' : 's'}</span></div>`;
      if (Games.h5 === 'loading' || Games.h5 === 'idle') html += `<div class="muted" style="font-size:12.5px;margin:0 2px 12px"><span class="spinner" style="width:14px;height:14px;vertical-align:-2px"></span> Loading 660 more games…</div>`;
      if (Games.h5 === 'failed') html += `<div class="row" style="gap:10px;margin:0 2px 12px"><span class="muted" style="font-size:12.5px">The html5games.com games didn’t load.</span><button class="btn sm" onclick="retryH5()">Try again</button></div>`;
      html += Games.list.length ? `<div class="games-grid">${Games.list.slice(0, Games.shown).map(g => gameTileHtml(g, 'list')).join('')}</div>` : `<div class="empty">No games match that. Try another word.</div>`;
      if (Games.list.length > Games.shown) html += `<div style="text-align:center;margin-top:16px"><button class="btn" onclick="moreGames()">Show more games <span class="muted mono" style="font-size:12px">(${Games.list.length - Games.shown} left)</span></button></div>`;
      html += `<div class="muted" style="font-size:12px;text-align:center;margin-top:18px">Free games from <a href="https://html5games.com" target="_blank" rel="noopener noreferrer">html5games.com</a> (by Famobi, with their ads), plus free, open-source games hosted on this site. Credits are on each game’s page.</div>`;
      box.innerHTML = html;
    }
    function setGameCat(c) { Games.cat = c; loadGames(); }
    function openGame(from, id) {
      const g = (gameSources[from] || []).find(x => x.id === id) || GAME_BY_ID[id];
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
      g = GAME_BY_ID[g.id] || g;
      Games.current = g;
      const recent = gameIdList('nx_games_recent').filter(x => x.id !== g.id); recent.unshift({ id: g.id }); store.setJson('nx_games_recent', recent.slice(0, 24).map(x => ({ id: x.id })));
      $('games-browse-wrap').classList.add('hidden');
      $('game-view').classList.remove('hidden'); $('game-view').classList.toggle('fill', !!g.fill);
      $('gv-title').textContent = g.title;
      $('gv-cat').textContent = g.cat;
      $('gv-desc').innerHTML = g.own
        ? `${escapeHtml(g.desc)}<br><span class="muted" style="font-size:12px">Made for this site. It runs in your browser.</span>`
        : g.external
        ? `${escapeHtml(g.desc)}<br><a href="${escapeHtml(g.url)}" target="_blank" rel="noopener noreferrer">Open original game page ↗</a>`
        : g.oss
        ? `${escapeHtml(g.desc)}<br><span class="muted" style="font-size:12px">Made by ${escapeHtml(g.by)} · ${escapeHtml(g.lic)} licence · <a href="${escapeHtml(g.src)}" target="_blank" rel="noopener noreferrer">source code</a></span>`
        : `${escapeHtml(g.desc || 'A free browser game.')}<br><span class="muted" style="font-size:12px">Free game from <a href="https://html5games.com" target="_blank" rel="noopener noreferrer">html5games.com</a>, run by Famobi. Any ads inside the game come from them.</span>`;
      $('gv-how').textContent = g.how || 'Follow the instructions inside the game.';
      $('gv-how-wrap').classList.toggle('hidden', !g.how);
      updateGameFavBtn();
      const stage = $('gv-stage');
      stage.style.setProperty('--ar', g.w + ' / ' + g.h);
      stage.style.setProperty('--arn', (g.w / g.h).toFixed(4));
      stage.innerHTML = `<div class="gv-loading"><span class="spinner"></span><span>Loading ${escapeHtml(g.title)}…</span></div>`;
      const f = document.createElement('iframe');
      f.title = g.title;
      f.allow = 'autoplay; fullscreen; gamepad';
      f.setAttribute('allowfullscreen', '');
      if (g.own) {
        // our own game, served from this site: it keeps its settings in this browser
        f.src = g.url;
      } else if (g.oss) {
        const saved = ossSaved(g.id);
        f.src = g.url + (Object.keys(saved).length ? '#nxs=' + encodeURIComponent(JSON.stringify(saved)) : '');
        // no allow-same-origin: the game can't see this site's storage or logins
        f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
        f.setAttribute('referrerpolicy', 'no-referrer');
      } else {
        // a game on Famobi's site, through the arcade's Cloudflare proxy when it's on (or straight from Famobi):
        // it keeps its own saves there, and can't steer this page away
        const direct = !proxyOn() || Games.direct === g.id;
        f.src = direct ? g.url : viaProxy(g.url);
        if (!direct) $('gv-desc').insertAdjacentHTML('beforeend', `<br><span class="muted" style="font-size:12px">Loading through LS Arcade's Cloudflare proxy. Not working? <a href="#" onclick="event.preventDefault();playGameDirect()">Play direct from Famobi</a></span>`);
        f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms');
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      }
      f.onload = () => { stage.querySelector('.gv-loading')?.remove(); try { f.focus(); } catch (e) {} };
      stage.appendChild(f);
      const more = similarGames(g, 8);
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
    // some games refuse to run through the proxy: play this one straight from Famobi for the rest of this visit
    function playGameDirect() { if (Games.current) { Games.direct = Games.current.id; playGame(Games.current); } }
    function gameFullscreen() {
      const st = $('gv-stage');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (st.requestFullscreen) st.requestFullscreen().catch(() => showToast('Fullscreen is not available here'));
      else if (st.webkitRequestFullscreen) st.webkitRequestFullscreen();
    }
    function toggleGameFav() {
      const g = Games.current; if (!g) return;
      let favs = gameIdList('nx_games_favs');
      if (favs.some(x => x.id === g.id)) { favs = favs.filter(x => x.id !== g.id); showToast('Removed from favourites'); }
      else { favs.unshift({ id: g.id }); showToast('Added to favourites'); }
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
    function onGamesTab() { loadH5Catalog(); if (!gamesStarted) { gamesStarted = true; loadGames(); } else if (!Games.current) renderGames(); }
