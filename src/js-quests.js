
    /* =========================================================
       8o. DAILY QUESTS: three small things to do each day, the same for everyone.
       nx_quests holds today's progress { day, p: { questId: number or list } }.
       nx_quest_log holds what was finished { '2026-12-23': 7 }: one bit per quest, 7 = all three.
       XP is worked out from the log, never stored, so syncing two devices can't count it twice.
    ========================================================= */
    // id, words, how many, picture, where it takes you. A list as progress counts different things.
    const QUESTS = [
      [ // quick ones
        ['flags', 'Get 5 flags right', 5, '🏳️', () => { switchMainTab('world'); setWorldMode('flags'); }],
        ['ladder', 'Solve a word ladder', 1, '🪜', () => openArcade('ladder')],
        ['typing', 'Type 15 words right in one typing test', 15, '⌨️', () => openArcade('typing')],
        ['reaction', 'Finish a reaction test', 1, '⚡', () => openArcade('reaction')],
        ['puzzles', 'Solve 2 chess puzzles', 2, '🧩', () => { switchMainTab('chess'); setChessMode('puzzle'); }],
        ['world', 'Name 30 countries in one map quiz', 30, '🌍', () => { switchMainTab('world'); setWorldMode('map'); }],
        ['sounds', 'Play 5 different sounds on the soundboard', 5, '🔔', () => switchMainTab('sounds')]
      ], [ // a bit of skill
        ['snake', 'Score 100 in Neon Snake', 100, '🐍', () => openArcade('snake')],
        ['four', 'Win a game of Four in a Row', 1, '🔴', () => openArcade('four')],
        ['orbit', 'Clear 3 Orbit Pins levels', 3, '🎯', () => openArcade('orbit')],
        ['aim', 'Hit 20 targets in one Aim Trainer round', 20, '🏹', () => openArcade('aim')],
        ['pong', 'Beat the computer at Pong', 1, '🏓', () => openArcade('pong')],
        ['chess', 'Beat any chess bot', 1, '♟️', () => { switchMainTab('chess'); setChessMode('bot'); }]
      ], [ // have a look around
        ['different', 'Play 3 different games', 3, '🎮', () => switchMainTab('games')],
        ['new', 'Play a game you’ve never tried', 1, '✨', () => switchMainTab('games')],
        ['party', 'Play a party game with friends', 1, '🎉', () => switchMainTab('party')],
        ['chill', 'Play a chill game', 1, '🍃', () => { switchMainTab('games'); setGameCat('Chill'); }],
        ['quick', 'Play a five-minute game', 1, '⏱️', () => { switchMainTab('games'); setGameCat('Five-minute'); }]
      ]
    ];
    const QUEST_XP = 20, QUEST_BONUS = 30, GAME_COUNTS_AFTER = 20000; // a catalogue game counts once it has been open this long
    // one from each list. The step grows by one each time round, so a quest isn't always on the same weekday
    const questsFor = day => QUESTS.map(l => { const [id, text, need, e, go] = l[(day + Math.floor(day / l.length)) % l.length]; return { id, text, need, e, go }; });
    const questLog = () => store.json('nx_quest_log', {});
    const questSize = v => Array.isArray(v) ? v.length : +v || 0;
    function questProgress() { const q = store.json('nx_quests', null); return q && q.day === radarDay() && q.p ? q.p : {}; }
    function questXp() { let xp = 0; const log = questLog(); for (const k in log) { const m = log[k]; xp += ((m & 1) + (m >> 1 & 1) + (m >> 2 & 1)) * QUEST_XP + (m === 7 ? QUEST_BONUS : 0); } return xp; }
    // days in a row with all three done: up to today (which only counts once it's finished), and the best ever
    function questStreaks() {
      const log = questLog(), days = Object.keys(log).filter(k => log[k] === 7).sort(), t = k => Math.round(Date.parse(k + 'T12:00:00Z') / 86400000);
      let best = 0, run = 0, prev = -9;
      for (const k of days) { run = t(k) - prev === 1 ? run + 1 : 1; prev = t(k); best = Math.max(best, run); }
      return { best, now: t(todayKey()) - prev <= 1 ? run : 0 };
    }
    // what happened: a number to add, { most: n } for a best in one go, or { one: 'x' } for one of several different things
    function questEvent(id, what = 1) {
      const quest = questsFor(radarDay()).find(q => q.id === id); if (!quest) return;
      const p = questProgress(), had = p[id];
      if (questSize(had) >= quest.need) return;
      const now = what.one ? [...new Set([...(had || []), what.one])] : what.most !== undefined ? Math.max(had || 0, what.most) : (had || 0) + what;
      if (questSize(now) === questSize(had)) return;
      store.setJson('nx_quests', { day: radarDay(), p: { ...p, [id]: now } });
      questCheck();
    }
    // write down anything newly finished
    function questCheck() {
      const p = questProgress(), log = questLog(), k = todayKey(), before = log[k] || 0, quests = questsFor(radarDay());
      let mask = before; quests.forEach((q, i) => { if (questSize(p[q.id]) >= q.need) mask |= 1 << i; });
      if (mask !== before) {
        log[k] = mask;
        const keys = Object.keys(log).sort(); while (keys.length > 1000) delete log[keys.shift()]; // shortcut: XP from quests older than 1,000 quest days is lost, keep a total if anyone gets there
        store.setJson('nx_quest_log', log);
        const fresh = quests.filter((q, i) => (mask & ~before) >> i & 1);
        if (mask === 7) { showToast(`All three quests done! +${fresh.length * QUEST_XP + QUEST_BONUS} XP. Streak: ${questStreaks().now}`, 4500); [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => playTone(f, 'sine', .14), i * 100)); questConfetti(); }
        else fresh.forEach(q => { showToast(`Quest done: ${q.text}. +${QUEST_XP} XP`, 4000); playTone(880, 'triangle', .18); });
      }
      renderQuests();
    }
    function questConfetti() {
      if (document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const el = document.createElement('div'); el.className = 'quest-confetti'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${PLAYER_COLORS[i % 8]};animation-delay:${(Math.random() * .4).toFixed(2)}s"></i>`).join('');
      document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
    }
    // two saves meeting (called by mergeValue in js-profile.js); undefined for keys that aren't ours
    function mergeQuests(k, local, remote) {
      if (!['nx_quest_log', 'nx_quests', 'nx_tried'].includes(k)) return;
      let L, R; try { L = JSON.parse(local); R = JSON.parse(remote); } catch (e) { return local; }
      if (!L || !R) return L ? local : remote;
      const o = { ...R };
      if (k === 'nx_tried') return JSON.stringify([...new Set([...L, ...R])]);
      if (k === 'nx_quest_log') { for (const d in L) o[d] = L[d] | R[d]; return JSON.stringify(o); }
      if (L.day !== R.day) return L.day > R.day ? local : remote;
      const p = { ...R.p }; for (const id in L.p) p[id] = Array.isArray(L.p[id]) ? [...new Set([...L.p[id], ...(R.p[id] || [])])] : Math.max(L.p[id], R.p[id] || 0);
      return JSON.stringify({ day: L.day, p });
    }

    /* ---------- the panel, on Home and on the Profile page ---------- */
    function goQuest(i) { questsFor(radarDay())[i].go(); }
    function renderQuests() {
      const homes = [$('home-quests'), $('profile-quests')].filter(Boolean); if (!homes.length) return;
      const p = questProgress(), mask = questLog()[todayKey()] || 0, s = questStreaks(), quests = questsFor(radarDay()), n = quests.filter((q, i) => mask >> i & 1).length;
      const html = `<div class="quests ${n === 3 ? 'all' : ''}"><div class="quests-head"><h3 class="h3">Daily quests</h3><small class="muted">${n === 3 ? 'All done. New ones at midnight' : `${QUEST_XP} XP each, ${QUEST_BONUS} more for all three`}</small>${s.now ? `<span class="badge" title="Days in a row with all three done. Best: ${s.best}">🔥 ${s.now} day${s.now === 1 ? '' : 's'}</span>` : ''}</div>
        <div class="quests-row">${quests.map((q, i) => { const done = mask >> i & 1, at = Math.min(q.need, questSize(p[q.id])); return `<button class="quest ${done ? 'done' : ''}" onclick="goQuest(${i})" aria-label="${escapeHtml(q.text)}. ${done ? 'Done' : `${at} of ${q.need}`}"><span class="quest-e" aria-hidden="true">${done ? '✓' : q.e}</span><span class="grow"><b>${q.text}</b><span class="quest-bar"><i style="width:${done ? 100 : at / q.need * 100}%"></i></span></span><small class="mono">${done ? 'Done' : at + '/' + q.need}</small></button>`; }).join('')}</div></div>`;
      homes.forEach(h => { if (h.dataset.html !== html) { h.innerHTML = h.dataset.html = html; } });
    }

    /* ---------- hearing about what people play ---------- */
    {
      const after = (o, name, fn) => { const base = o[name]; o[name] = function (...a) { const r = base.apply(this, a); try { fn.apply(this, a); } catch (e) { console.error(e); } return r; }; };
      const played = id => { notePlayed('a:' + id); questEvent('different', { one: 'a:' + id }); };
      // the arcade: a game counts once it is started, not when its page is opened
      onPart('arcade', () => {
        after(window, 'startSnakeGame', () => played('snake'));
        after(window, 'stepSnake', () => { if (snakeScore) questEvent('snake', { most: snakeScore }); });
        after(window, 'startAimTrainer', () => played('aim'));
        after(window, 'endAimTrainer', () => questEvent('aim', { most: aimHits }));
        after(window, 'handleCpsClick', () => { if (cpsClicks === 1) played('cps'); });
        after(window, 'handleReactionClick', () => { if (rxState === 'waiting' && !rxScores.length) played('reaction'); if (rxState === 'idle' && rxScores.length === 5) questEvent('reaction'); });
        after(Orbit, 'start', () => played('orbit'));
        after(Orbit, 'win', () => questEvent('orbit'));
        after(Typing, 'finish', function () { const right = this.results.filter(Boolean).length; if (right) played('typing'); questEvent('typing', { most: right }); });
        after(Ladder, 'submit', function () { if (this.steps.length > 1) played('ladder'); if (this.won) questEvent('ladder'); });
        after(Pong, 'start', function () { if (this.state === 'play') played('pong'); });
        after(Four, 'move', function () {
          const me = this.mode === 'bot' ? 1 : this.mode === 'net' && this.net ? this.net.seat + 1 : 0; // two people on one screen: nobody in particular won
          if (me) played('four');
          if (me && this.over && this.winLine && this.turn === me) questEvent('four');
        });
        for (const id in ARCADE_NEW) if (ARCADE_NEW[id].start) after(ARCADE_NEW[id], 'start', () => played(id));
      });
      onPart('world', () => {
        after(Flags, 'finish', won => { if (won) questEvent('flags'); });
        after(window, 'acceptCountry', () => questEvent('world', { most: guessedCountryIds.size }));
      });
      onPart('sounds', () => after(window, 'sfxPlay', id => { if (currentTab === 'sounds') questEvent('sounds', { one: id }); }));
      store.listeners.push(k => { const id = { gm_pong_wins: 'pong', gm_chess_wins: 'chess', gm_puzzles_solved: 'puzzles', nx_party_played: 'party' }[k]; if (id) questEvent(id); });

      // games from the Games section: all we can know is that one has been open for a while
      let wait = 0;
      after(window, 'playGame', g => {
        notePlayed('g:' + g.id); clearTimeout(wait);
        const firstTime = !store.json('nx_tried', []).includes(g.id);
        wait = setTimeout(() => {
          if (!Games.current || Games.current.id !== g.id) return;
          questEvent('different', { one: 'g:' + g.id });
          if (firstTime) questEvent('new');
          if (GAME_PICKS.Chill.has(g.id)) questEvent('chill');
          if (GAME_PICKS['Five-minute'].has(g.id)) questEvent('quick');
          const tried = store.json('nx_tried', []); if (!tried.includes(g.id)) store.setJson('nx_tried', [...tried, g.id].slice(-900));
        }, GAME_COUNTS_AFTER);
      });
      // start the list with what we know was played before there was one
      if (!store.get('nx_tried')) { const old = [...new Set([...store.json('nx_games_recent', []), ...store.json('nx_games_favs', [])].map(g => g && g.id).filter(Boolean))]; if (old.length) rawSet('nx_tried', old); }

      after(window, 'renderHome', renderQuests);
      after(window, 'renderProfile', () => {
        if (!$('profile-quests')) $('profile-level-card').insertAdjacentHTML('afterend', '<div id="profile-quests"></div>');
        renderQuests();
      });
      const pull = pullAndMerge; // another device may have done part of a quest
      pullAndMerge = async () => { await pull(); questCheck(); };
      let day = todayKey(); setInterval(() => { if (todayKey() !== day) { day = todayKey(); renderQuests(); } }, 30000);
    }
