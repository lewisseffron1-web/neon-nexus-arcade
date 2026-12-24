
    /* =========================================================
       8h. EXTRAS: continue where you left off, random game, time played, friends
    ========================================================= */
    const SECTION_NAMES = { home: 'Home', party: 'Party', chess: 'Chess', arcade: 'Arcade', games: 'Games', radar: 'Off the Radar', world: 'World quiz', music: 'Music', video: 'Video', tiktok: 'TikTok', sounds: 'Soundboard', profile: 'Profile' };
    const ARCADE_NAMES = { snake: 'Neon Snake', orbit: 'Orbit Pins', typing: 'Typing Test', ladder: 'Word Ladder', four: 'Four in a Row', pong: 'Pong', aim: 'Aim Trainer', cps: 'CPS Test', reaction: 'Reaction Test', bricks: 'Brick Breaker', mines: 'Mine Sweep', stack: 'Stack' };
    const ARCADE_GAMES = ['snake', 'aim', 'cps', 'reaction', 'orbit', 'typing', 'ladder', 'four', 'pong', 'bricks', 'mines', 'stack']; // in the order of their cards
    function rawSet(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) {} } // no sync trigger
    function rememberSpot() {
      if (['home', 'profile', 'party'].includes(currentTab) || !tabReady(currentTab)) return;
      const spot = { tab: currentTab, at: Date.now() };
      if (currentTab === 'arcade') spot.sub = currentArcadeGame;
      if (currentTab === 'world') spot.sub = worldMode;
      if (currentTab === 'chess') spot.sub = chessMode;
      rawSet('nx_last_spot', spot);
    }
    function spotLabel(s) {
      if (!s) return '';
      if (s.tab === 'arcade') return ARCADE_NAMES[s.sub] || 'Arcade';
      if (s.tab === 'world') return s.sub === 'flags' ? 'Flag game' : 'World map quiz';
      if (s.tab === 'chess') return s.sub === 'puzzle' ? 'Chess puzzles' : s.sub === 'bot' ? 'Chess vs bot' : 'Chess';
      return SECTION_NAMES[s.tab] || s.tab;
    }
    function continueLast() {
      const s = store.json('nx_last_spot', null); if (!s) return;
      switchMainTab(s.tab);
      if (s.tab === 'arcade' && s.sub) switchArcadeGame(s.sub);
      if (s.tab === 'world' && s.sub) setWorldMode(s.sub);
      if (s.tab === 'chess' && s.sub && s.sub !== chessMode && s.sub !== 'lan') setChessMode(s.sub);
    }
    function renderContinue() {
      const s = store.json('nx_last_spot', null), b = $('continue-btn');
      if (!b) return;
      b.classList.toggle('hidden', !s);
      if (s) b.innerHTML = `${icon('play')}Continue: ${escapeHtml(spotLabel(s))}`;
    }
    function randomGame() {
      const picks = [
        () => { switchMainTab('arcade'); switchArcadeGame(ARCADE_GAMES[Math.floor(Math.random() * ARCADE_GAMES.length)]); },
        () => { switchMainTab('world'); setWorldMode(Math.random() < 0.5 ? 'flags' : 'map'); },
        () => { switchMainTab('radar'); },
        () => { switchMainTab('chess'); setChessMode(Math.random() < 0.5 ? 'bot' : 'puzzle'); },
        () => {
          switchMainTab('games');
          const tryPlay = (n = 0) => { if (Games.list.length && (Games.h5 === 'ready' || Games.h5 === 'failed' || n >= 12)) playGame(Games.list[Math.floor(Math.random() * Games.list.length)]); else if (n < 20) setTimeout(() => tryPlay(n + 1), 400); };
          tryPlay();
        }
      ];
      playTone(660, 'triangle', 0.08);
      picks[Math.floor(Math.random() * picks.length)]();
      showToast('🎲 Random pick!');
    }
    // time played per section (counted while the page is visible)
    let ptLast = Date.now();
    function tickPlaytime() {
      const now = Date.now(), dt = Math.min(30, (now - ptLast) / 1000); ptLast = now;
      if (document.hidden) return;
      const pt = store.json('nx_playtime', {});
      const key = currentTab === 'arcade' ? 'arcade:' + currentArcadeGame : currentTab === 'world' ? 'world:' + worldMode : currentTab;
      pt[key] = Math.round((pt[key] || 0) + dt);
      rawSet('nx_playtime', pt);
    }
    function playtimeLabel(k) {
      const [tab, sub] = k.split(':');
      if (tab === 'arcade') return ARCADE_NAMES[sub] || 'Arcade';
      if (tab === 'world') return sub === 'flags' ? 'Flag game' : 'World map quiz';
      return SECTION_NAMES[tab] || tab;
    }
    function fmtDuration(s) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : m ? `${m}m` : `${Math.round(s)}s`; }
    function renderPlaytime() {
      const box = $('profile-time'); if (!box) return;
      const pt = store.json('nx_playtime', {});
      const rows = Object.entries(pt).filter(([k]) => k !== 'home' && k !== 'profile').sort((a, b) => b[1] - a[1]);
      const total = Object.values(pt).reduce((a, b) => a + b, 0);
      if (!rows.length) { box.innerHTML = '<div class="muted" style="font-size:12.5px">Play something and your time will show up here.</div>'; return; }
      const max = rows[0][1];
      box.innerHTML = `<div class="row between" style="margin-bottom:8px"><span class="muted" style="font-size:12.5px">Total time on LS Arcade</span><b class="mono">${fmtDuration(total)}</b></div>` +
        rows.slice(0, 6).map(([k, v], i) => `<div class="pt-row"><span>${i === 0 ? '⭐ ' : ''}${escapeHtml(playtimeLabel(k))}</span><div class="pt-bar"><div style="width:${Math.max(4, v / max * 100)}%"></div></div><span class="mono">${fmtDuration(v)}</span></div>`).join('');
    }
    /* friends: follow people by username and compare on the leaderboards */
    function friends() { return store.json('nx_friends', []); }
    async function addFriend() {
      const inp = $('friend-input'); const name = inp.value.trim().replace(/\s+/g, ' ');
      if (!name) return;
      const me = Auth.get();
      if (me && me.name.toLowerCase() === name.toLowerCase()) { showToast("That's you!"); return; }
      if (friends().some(f => f.toLowerCase() === name.toLowerCase())) { showToast('Already on your list'); return; }
      try {
        const j = await api('/api/account/exists?name=' + encodeURIComponent(name));
        store.setJson('nx_friends', [...friends(), j.name].slice(0, 50));
        inp.value = ''; showToast(`Added ${j.name}`); renderFriends(); loadLeaderboard();
      } catch (e) { showToast(e.message); }
    }
    function removeFriend(name) { store.setJson('nx_friends', friends().filter(f => f !== name)); renderFriends(); loadLeaderboard(); }
    function renderFriends() {
      const box = $('friends-list'); if (!box) return;
      const fs = friends();
      box.innerHTML = fs.length ? fs.map((f, i) => `<span class="chip friend-chip">👤 ${escapeHtml(f)}<button onclick="removeFriend(friends()[${i}])" aria-label="Remove">×</button></span>`).join('') : '<span class="muted" style="font-size:12.5px">Add friends by their username to see them on a Friends leaderboard.</span>';
    }
    // its own page, in a new tab so music and parties carry on. It needs headers the main page can't have (embeds would break).
    function openAI() { if (serverAvailable) window.open('/ai/', '_blank'); else showToast('The AI only works on the website, not in the saved copy.'); }
    function initExtras() {
      setInterval(tickPlaytime, 10000);
      document.addEventListener('visibilitychange', () => { ptLast = Date.now(); });
      renderContinue();
    }
