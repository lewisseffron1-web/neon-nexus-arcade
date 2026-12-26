
    /* =========================================================
       8f. PROFILE: accounts, cloud save, leaderboards, XP and achievements
    ========================================================= */
    const Auth = {
      get() { return store.json('nx_auth', null); },
      set(a) { try { a ? localStorage.setItem('nx_auth', JSON.stringify(a)) : localStorage.removeItem('nx_auth'); localStorage.removeItem('nx_sync_base'); } catch (e) {} if (typeof onAuthChange === 'function') onAuthChange(); },
      device() { let d = store.get('nx_device', ''); if (!/^[a-f0-9]{16,32}$/.test(d)) { d = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('nx_device', d); } catch (e) {} } return d; }
    };
    async function api(path, opts = {}) {
      if (!serverAvailable) throw new Error('Accounts need the online version of the site.');
      const a = Auth.get();
      const headers = { 'Content-Type': 'application/json', ...(a ? { Authorization: 'Bearer ' + a.token } : {}) };
      const r = await fetch(path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
      let j = null; try { j = await r.json(); } catch (e) {}
      if (r.status === 401 && a && !path.startsWith('/api/account/')) { Auth.set(null); renderProfile(); }
      if (!r.ok || !j || !j.ok) throw Object.assign(new Error((j && j.error) || 'Server error (' + r.status + ')'), { status: r.status });
      return j;
    }

    /* ---------- cloud save ---------- */
    const SYNC_SKIP = new Set(['nx_auth', 'nx_device', 'nx_sync_at', 'nx_yt_ids', 'nx_music_history', 'nx_vqueue', 'nx_vhistory', 'nx_recent_custom', 'nx_sync_base', 'nx_find_recent']);
    const LISTS = ['nx_friends', 'nx_games_favs', 'nx_games_recent', 'nx_recent_play']; // lists people also take things off
    const PREFS = new Set(['gm_theme', 'nx_custom_theme', 'nx_avatar', 'nx_color', 'gm_board_theme', 'nx_season']);
    const LOWER_IS_BETTER = new Set(['gm_world_besttime', 'gm_rx_best', 'gm_mines_easy', 'gm_mines_medium', 'gm_mines_hard']); // times
    function syncableKeys() {
      const out = {};
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(gm_|nx_)/.test(k) && !SYNC_SKIP.has(k)) { const v = localStorage.getItem(k); if (v != null && v.length <= 20000) out[k] = v; } } } catch (e) {}
      return out;
    }
    // both lists together, minus anything taken off either one since the last sync (so an ex-friend stays gone)
    function mergeList(k, local, remote) {
      try {
        const L = JSON.parse(local), R = JSON.parse(remote), key = x => JSON.stringify(x), inL = new Set(L.map(key)), inR = new Set(R.map(key));
        const base = new Set((JSON.parse(store.json('nx_sync_base', {})[k] || '[]')).map(key));
        return JSON.stringify([...L, ...R.filter(x => !inL.has(key(x)))].filter(x => !base.has(key(x)) || (inL.has(key(x)) && inR.has(key(x)))));
      } catch (e) { return local; }
    }
    function mergeValue(k, local, remote) {
      if (local == null) return remote;
      if (remote == null) return local;
      if (LISTS.includes(k)) return mergeList(k, local, remote);
      const quests = mergeQuests(k, local, remote); if (quests !== undefined) return quests;
      if (PREFS.has(k)) return local; // a choice, not a score: this device's own setting wins
      const a = Number(local), b = Number(remote);
      if (local.trim() !== '' && remote.trim() !== '' && isFinite(a) && isFinite(b)) return String(LOWER_IS_BETTER.has(k) ? (a > 0 && b > 0 ? Math.min(a, b) : Math.max(a, b)) : Math.max(a, b));
      if (k === 'nx_daily_log') { try { return JSON.stringify({ ...JSON.parse(remote), ...JSON.parse(local) }); } catch (e) {} }
      if (k === 'gm_world_splits') { try { const L = JSON.parse(local), R = JSON.parse(remote), o = { ...R }; for (const n in L) o[n] = R[n] ? Math.min(R[n], L[n]) : L[n]; return JSON.stringify(o); } catch (e) {} }
      if (k === 'gm_flag_stats' || k === 'nx_radar_stats' || k === 'gm_ladder_stats') { try { const L = JSON.parse(local), R = JSON.parse(remote), o = { ...R }; for (const n in L) o[n] = typeof L[n] === 'number' && typeof R[n] === 'number' && n !== 'streak' && n !== 'lastDay' ? Math.max(L[n], R[n]) : (L.lastDay || 0) >= (R.lastDay || 0) ? L[n] : R[n]; return JSON.stringify(o); } catch (e) {} }
      return local.length >= remote.length ? local : remote;
    }
    let syncTimer = null, syncing = false, suppressSync = false;
    async function pullAndMerge() {
      const j = await api('/api/save');
      if (!j.save || !j.save.data) return;
      const local = syncableKeys(), remote = j.save.data;
      suppressSync = true;
      try { for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) { const v = mergeValue(k, local[k], remote[k]); if (v != null && v !== local[k]) localStorage.setItem(k, v); } } catch (e) {}
      suppressSync = false;
    }
    async function pushSave() {
      const data = syncableKeys();
      await api('/api/save', { method: 'PUT', body: { data } });
      try { localStorage.setItem('nx_sync_base', JSON.stringify(Object.fromEntries(LISTS.filter(k => data[k]).map(k => [k, data[k]])))); } catch (e) {}
      try { localStorage.setItem('nx_sync_at', String(Date.now())); } catch (e) {}
    }
    async function syncNow(manual) {
      if (!Auth.get() || syncing) return;
      syncing = true;
      try {
        await pullAndMerge();
        await pushSave();
        await submitScores();
        refreshArcadeBests(); if (currentTab === 'home') renderHome();
        if (manual) showToast('Progress synced ✓');
      } catch (e) { if (manual) showToast('Sync failed: ' + e.message); }
      syncing = false;
      if (currentTab === 'profile') renderProfile();
    }
    function scheduleSync() { if (!Auth.get() || suppressSync) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(false), 8000); }

    /* ---------- XP and achievements (worked out from your saved stats) ---------- */
    function statsSnapshot() {
      const flag = store.json('gm_flag_stats', {}), radar = store.json('nx_radar_stats', {}), wins = store.json('gm_chess_wins', {}), lad = store.json('gm_ladder_stats', {});
      const log = dailyLog();
      let dailyXp = 0, dailyDays = 0;
      for (const k in log) { const e = log[k]; dailyDays++; if (e.radar != null) dailyXp += 20 + Math.round(e.radar / 10); if (e.flag != null) dailyXp += 15 + (e.flag ? (7 - e.flag) * 5 : 0); if (e.puzzle) dailyXp += 25; }
      const typing = Math.max(+store.get('gm_type_best_15', '0'), +store.get('gm_type_best_30', '0'), +store.get('gm_type_best_60', '0'));
      const s = {
        dailyDays, streakBest: bestDailyStreak(), streak: dailyStreak(),
        radarBest: Math.max(radar.best || 0, radar.bestUnlimited || 0), radarPlayed: radar.played || 0,
        world: +store.get('gm_world_best', '0'), worldTime: parseFloat(store.get('gm_world_besttime', '0')) || 0,
        flagCorrect: flag.correct || 0, flagBest: flag.best || 0, flagOne: flag.one || 0,
        puzzles: +store.get('gm_puzzles_solved', '0'), wins, winsTotal: Object.values(wins).reduce((a, b) => a + b, 0),
        topBot: Math.max(0, ...Object.keys(wins).map(Number)),
        orbit: Math.max(0, (+store.get('gm_orbit_level', '1')) - 1), snake: +store.get('gm_snake_best', '0'), typing,
        ladderSolved: lad.solved || 0, ladderPar: lad.par || 0, pongWins: +store.get('gm_pong_wins', '0'),
        partyPlayed: +store.get('nx_party_played', '0') || 0, partyWins: +store.get('nx_party_wins', '0') || 0, questStreak: questStreaks().best
      };
      s.xp = dailyXp + s.radarPlayed * 10 + s.world * 2 + (s.world >= 195 ? 300 : 0) + s.flagCorrect * 8 + s.flagOne * 20 + s.puzzles * 15 +
        Object.entries(wins).reduce((a, [l, n]) => a + n * 25 * l, 0) + s.orbit * 12 + s.snake * 2 + s.typing * 2 + s.ladderSolved * 20 + s.ladderPar * 15 + s.pongWins * 15 + questXp();
      return s;
    }
    function levelFor(xp) { const lvl = Math.floor((Math.sqrt(1 + 8 * xp / 100) - 1) / 2) + 1; const base = 100 * (lvl - 1) * lvl / 2, next = 100 * lvl * (lvl + 1) / 2; return { lvl, into: xp - base, need: next - base }; }
    const ACHIEVEMENTS = [
      { id: 'first', e: '🌱', name: 'First steps', desc: 'Finish any daily challenge', ok: s => s.dailyDays >= 1 },
      { id: 'streak3', e: '🔥', name: 'On fire', desc: '3-day daily streak', ok: s => s.streakBest >= 3 },
      { id: 'streak7', e: '📅', name: 'Week warrior', desc: '7-day daily streak', ok: s => s.streakBest >= 7 },
      { id: 'streak30', e: '🗓️', name: 'Unstoppable', desc: '30-day daily streak', ok: s => s.streakBest >= 30 },
      { id: 'radar500', e: '📡', name: 'Long range', desc: 'Score 500+ in Off the Radar', ok: s => s.radarBest >= 500 },
      { id: 'radar600', e: '👻', name: 'Ghost signal', desc: 'Score 600+ in Off the Radar', ok: s => s.radarBest >= 600 },
      { id: 'world100', e: '🧭', name: 'Explorer', desc: 'Name 100 countries in one run', ok: s => s.world >= 100 },
      { id: 'world195', e: '🌍', name: 'Globetrotter', desc: 'Name all 195 countries', ok: s => s.world >= 195 },
      { id: 'worldfast', e: '⏱️', name: 'Speedrunner', desc: 'All 195 in under 15 minutes', ok: s => s.worldTime > 0 && s.worldTime < 900 },
      { id: 'flag1', e: '🔍', name: 'Eagle eye', desc: 'Guess a flag from one square', ok: s => s.flagOne >= 1 },
      { id: 'flag10', e: '🏳️', name: 'Flag spotter', desc: 'Flag streak of 10', ok: s => s.flagBest >= 10 },
      { id: 'flag25', e: '🏆', name: 'Vexillologist', desc: 'Flag streak of 25', ok: s => s.flagBest >= 25 },
      { id: 'puzzle10', e: '🧩', name: 'Puzzle solver', desc: 'Solve 10 chess puzzles', ok: s => s.puzzles >= 10 },
      { id: 'puzzle40', e: '🧠', name: 'Tactician', desc: 'Solve 40 chess puzzles', ok: s => s.puzzles >= 40 },
      { id: 'bot3', e: '♟️', name: 'Bot beater', desc: 'Beat the level 3 bot or harder', ok: s => s.topBot >= 3 },
      { id: 'bot5', e: '🛡️', name: 'Wall breaker', desc: 'Beat the Iron Defender', ok: s => s.topBot >= 5 },
      { id: 'bot6', e: '👑', name: 'Giant slayer', desc: 'Beat the Grandmaster Engine', ok: s => s.topBot >= 6 },
      { id: 'orbit10', e: '🎯', name: 'Steady hand', desc: 'Reach Orbit Pins level 10', ok: s => s.orbit >= 10 },
      { id: 'orbit25', e: '🪐', name: 'Orbit master', desc: 'Reach Orbit Pins level 25', ok: s => s.orbit >= 25 },
      { id: 'snake25', e: '🐍', name: 'Long snake', desc: 'Score 25 in Neon Snake', ok: s => s.snake >= 25 },
      { id: 'type60', e: '⌨️', name: 'Fast fingers', desc: 'Type 60 WPM', ok: s => s.typing >= 60 },
      { id: 'type90', e: '⚡', name: 'Keyboard warrior', desc: 'Type 90 WPM', ok: s => s.typing >= 90 },
      { id: 'ladderpar', e: '🪜', name: 'Perfect ladder', desc: 'Solve a word ladder at par', ok: s => s.ladderPar >= 1 },
      { id: 'pong', e: '🏓', name: 'Paddle champ', desc: 'Beat the CPU at Pong', ok: s => s.pongWins >= 1 },
      { id: 'party1', e: '🎉', name: 'Party starter', desc: 'Play your first party game', ok: s => s.partyPlayed >= 1 },
      { id: 'party10', e: '🥳', name: 'Life of the party', desc: 'Win 10 party games', ok: s => s.partyWins >= 10 },
      { id: 'quest1', e: '📜', name: 'All sorted', desc: 'Finish all three daily quests', ok: s => s.questStreak >= 1 },
      { id: 'quest7', e: '🏅', name: 'Quest week', desc: 'All three quests, 7 days in a row', ok: s => s.questStreak >= 7 }
    ];
    let achTimer = null;
    function checkAchievements(quiet) {
      const s = statsSnapshot(), seen = new Set(store.json('nx_ach_seen', []));
      const fresh = ACHIEVEMENTS.filter(a => a.ok(s) && !seen.has(a.id));
      if (!fresh.length) return;
      fresh.forEach(a => seen.add(a.id));
      try { localStorage.setItem('nx_ach_seen', JSON.stringify([...seen])); } catch (e) {}
      if (!quiet) fresh.slice(0, 3).forEach((a, i) => setTimeout(() => { showToast(`${a.e} Achievement unlocked: ${a.name}`, 3500); playTone(988, 'sine', 0.15); }, i * 1200));
    }
    store.listeners.push(k => {
      if (k === 'nx_auth' || k === 'nx_sync_at') return;
      scheduleSync();
      clearTimeout(achTimer); achTimer = setTimeout(() => checkAchievements(false), 1200);
    });

    /* ---------- leaderboards ---------- */
    let lbFriends = false;
    const LB_BOARDS = [['radar', '📡 Today’s Radar'], ['golf', '⛳ Today’s golf'], ['xp', '⭐ XP'], ['partywins', '🎉 Party wins'], ['orbit', '🎯 Orbit Pins'], ['snake', '🐍 Snake'], ['bricks', '🧱 Brick Breaker'], ['stack', '🏗️ Stack'], ['flagstreak', '🏳️ Flag streak'], ['typing', '⌨️ Typing'], ['worldtime', '🌍 World run'], ['arenasmash', '⚒️ Arena smash'], ['arenafast', '⚔️ Arena vs Hard bot']];
    const LB_DAILY = ['radar', 'golf'];
    let lbBoard = 'radar';
    async function submitScores() {
      if (!Auth.get()) return;
      const s = statsSnapshot();
      const subs = [['xp', s.xp], ['orbit', s.orbit], ['snake', s.snake], ['flagstreak', s.flagBest], ['typing', s.typing], ['bricks', +store.get('gm_bricks_best', '0')], ['stack', +store.get('gm_stack_best', '0')]];
      if (s.worldTime >= 120) subs.push(['worldtime', Math.round(s.worldTime)]);
      const rd = store.json('nx_radar_daily', null);
      if (rd && rd.done && rd.day === radarDay()) subs.push(['radar', (rd.results || []).reduce((a, r) => a + r.pts, 0), radarDay()]);
      const golf = store.json('nimbus_daily', null), golfDay = golf ? golf.day - 20453 : 0; // the golf page counts days from 1970
      if (golfDay === radarDay()) subs.push(['golf', golf.best, golfDay]);
      for (const [board, value, day] of subs) if (value > 0 || board === 'radar') { try { await api('/api/score', { method: 'POST', body: { board, value, day } }); } catch (e) {} }
    }
    async function loadLeaderboard(board) {
      lbBoard = board || lbBoard;
      const box = $('lb-body'); if (!box) return;
      $('lb-chips').innerHTML = `<button class="chip ${lbFriends ? 'active' : ''}" onclick="lbFriends=!lbFriends;loadLeaderboard()">👥 Friends only</button>` + LB_BOARDS.map(([k, l]) => `<button class="chip ${k === lbBoard ? 'active' : ''}" onclick="loadLeaderboard('${k}')">${l}</button>`).join('');
      if (!serverAvailable) { box.innerHTML = '<div class="empty">Leaderboards need the online version of the site.</div>'; return; }
      box.innerHTML = '<div class="empty"><span class="spinner"></span></div>';
      try {
        const fl = friends();
        const j = await api('/api/leaderboard?board=' + lbBoard + (LB_DAILY.includes(lbBoard) ? '&day=' + radarDay() : '') + (lbFriends && fl.length ? '&names=' + encodeURIComponent(fl.join(',')) : ''));
        const fmt = v => lbBoard === 'worldtime' ? fmtClock(v) : lbBoard === 'typing' ? v + ' WPM' : lbBoard === 'xp' ? v.toLocaleString() + ' XP' : lbBoard === 'golf' ? v + ' strokes' : v;
        if (lbFriends) {
          const me = Auth.get();
          const rows = (j.friends || []).concat(j.me ? [j.me] : []).filter(r => r).sort((a, b) => a.rank - b.rank);
          box.innerHTML = rows.length ? rows.map(r => `<div class="lb-row ${me && r.name === me.name ? 'me' : ''}"><span class="lb-rank">#${r.rank}</span><span class="lb-name">${escapeHtml(r.name)}</span><b class="mono">${fmt(r.value)}</b></div>`).join('') : `<div class="empty">${fl.length ? 'None of your friends have a score here yet.' : 'Add friends below to compare scores.'}</div>`;
          return;
        }
        const me = Auth.get();
        const rows = j.top.map(r => `<div class="lb-row ${me && r.name === me.name ? 'me' : ''}"><span class="lb-rank ${r.rank <= 3 ? 'top' + r.rank : ''}">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span><span class="lb-name">${escapeHtml(r.name)}</span><b class="mono">${fmt(r.value)}</b></div>`).join('');
        const mine = j.me && j.me.rank > 25 ? `<div class="lb-row me"><span class="lb-rank">${j.me.rank}</span><span class="lb-name">${escapeHtml(j.me.name)} (you)</span><b class="mono">${fmt(j.me.value)}</b></div>` : '';
        box.innerHTML = (rows || `<div class="empty">No scores yet${LB_DAILY.includes(lbBoard) ? ' for today' : ''}. Be the first!</div>`) + mine +
          `<div class="muted" style="font-size:11.5px;text-align:center;margin-top:8px">${j.players} player${j.players === 1 ? '' : 's'}${me ? '' : ' · sign in to add your scores'}</div>`;
      } catch (e) { box.innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`; }
    }

    /* ---------- profile picture ---------- */
    const picUrl = id => '/api/account/pic/' + id;
    const myPic = () => (Auth.get() || {}).pic || '';
    function setMyPic(pic) { const a = Auth.get(); if (!a) return; store.setJson('nx_auth', { ...a, pic }); renderProfile(); Party.render(); }
    // any picture from the device -> a small square JPEG. Redrawing it also drops hidden details like where it was taken.
    async function shrinkPic(file) {
      const url = URL.createObjectURL(file), img = new Image();
      try {
        img.src = url; await img.decode();
        const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'), g = c.getContext('2d');
        if (!s) throw new Error();
        c.width = c.height = 192; g.fillStyle = '#fff'; g.fillRect(0, 0, 192, 192);
        g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 192, 192);
        return c.toDataURL('image/jpeg', 0.8).split(',')[1];
      } catch (e) { throw new Error('That picture can’t be opened here. Try a JPG or PNG.'); }
      finally { URL.revokeObjectURL(url); }
    }
    async function savePic(data) { try { setMyPic((await api('/api/account/pic', { method: 'POST', body: { data } })).pic); showToast(data ? 'Picture saved' : 'Picture removed'); } catch (e) { showToast(e.message, 5000); } }
    async function pickPic(input) { const f = input.files[0]; input.value = ''; if (f) try { await savePic(await shrinkPic(f)); } catch (e) { showToast(e.message, 5000); } }
    const picButtons = () => `<label class="btn pic-btn">${myPic() ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/*" onchange="pickPic(this)"></label>${myPic() ? '<button class="btn ghost" onclick="savePic(null)">Remove picture</button>' : ''}`;
    // the one chosen while signing up: sent once the account exists
    let authPic = '';
    const authPicHtml = () => authPic ? `<img src="data:image/jpeg;base64,${authPic}" alt="">` : icon('plus');
    async function pickAuthPic(input) { const f = input.files[0]; input.value = ''; if (!f) return; try { authPic = await shrinkPic(f); $('auth-pic-face').innerHTML = authPicHtml(); $('auth-msg').textContent = ''; } catch (e) { $('auth-msg').textContent = e.message; } }

    /* ---------- profile UI ---------- */
    let authMode = 'login';
    function renderProfile() {
      const a = Auth.get(), s = statsSnapshot(), L = levelFor(s.xp);
      const seen = new Set(store.json('nx_ach_seen', []));
      const unlocked = ACHIEVEMENTS.filter(x => x.ok(s));
      $('profile-level').innerHTML = `<div class="lvl-badge">${L.lvl}</div><div class="grow"><div class="row between"><b>Level ${L.lvl}</b><span class="mono muted" style="font-size:12px">${s.xp.toLocaleString()} XP</span></div><div class="xp-bar"><div style="width:${Math.round(L.into / L.need * 100)}%"></div></div><div class="muted" style="font-size:11.5px">${L.need - L.into} XP to level ${L.lvl + 1} · ${unlocked.length}/${ACHIEVEMENTS.length} achievements</div></div>`;
      const acc = $('profile-account');
      if (!serverAvailable) acc.innerHTML = '<div class="muted">Accounts work on the online version of the site. Your progress is saved in this browser.</div>';
      else if (a) {
        const at = +store.get('nx_sync_at', '0');
        acc.innerHTML = `<div class="row between wrap"><div class="row"><div class="avatar">${a.pic ? `<img src="${picUrl(a.pic)}" alt="">` : escapeHtml(a.name[0].toUpperCase())}</div><div><div class="h2">${escapeHtml(a.name)}</div><div class="muted" style="font-size:12px">${at ? 'Synced ' + timeAgo(at) + (timeAgo(at) === 'now' ? '' : ' ago') : 'Not synced yet'}</div></div></div>
          <div class="row wrap">${picButtons()}<button class="btn" onclick="syncNow(true)"><svg class="ico"><use href="#i-refresh"/></svg>Sync now</button><button class="btn ghost" onclick="signOut()">Sign out</button></div></div>
          <div class="muted" style="font-size:12px;margin-top:10px">Your scores, streaks, favourites and settings sync to any device you sign in on.</div>`;
      } else {
        const su = authMode === 'signup';
        const formHtml = `<div class="seg" style="margin-bottom:12px"><button class="${!su ? 'active' : ''}" onclick="authMode='login';renderProfile()">Sign in</button><button class="${su ? 'active' : ''}" onclick="authMode='signup';renderProfile()">Create account</button></div>
          <form class="stack-sm" onsubmit="event.preventDefault(); doAuth()" autocomplete="on">
            <input id="auth-user" class="field" placeholder="Username${su ? ' (spaces are fine, e.g. Lewis S)' : ''}" autocomplete="username" maxlength="16" spellcheck="false" autocapitalize="off">
            <input id="auth-pass" class="field" type="password" placeholder="Password${su ? ' (8+ characters)' : ''}" autocomplete="${su ? 'new-password' : 'current-password'}" maxlength="72">
            ${su ? `<input id="auth-pass2" class="field" type="password" placeholder="Type the password again" autocomplete="new-password" maxlength="72">
            <label class="auth-pic"><span class="avatar" id="auth-pic-face">${authPicHtml()}</span><span>Profile picture (optional)<small class="muted">People in your parties can see it.</small></span><input type="file" accept="image/*" onchange="pickAuthPic(this)"></label>
            <div class="auth-q"><span id="auth-q-text">Loading a question…</span><input id="auth-q-answer" class="field" inputmode="numeric" placeholder="Answer" maxlength="4" autocomplete="off"></div>
            <input id="auth-website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" placeholder="Leave this empty">` : ''}
            <button class="btn primary" type="submit">${su ? 'Create account' : 'Sign in'}</button>
            <div class="muted" style="font-size:11.5px">No email needed. Don't use a password you use anywhere else. It's stored scrambled (hashed), and nobody can see it.</div>
            <div id="auth-msg" style="font-size:12.5px;color:var(--bad)"></div>
          </form>`;
        const gate = $('gate'), inGate = gate && !gate.classList.contains('hidden');
        if (inGate) { $('gate-form').innerHTML = formHtml; acc.innerHTML = '<div class="muted">Log in using the box in the middle of the screen.</div>'; }
        else { $('gate-form').innerHTML = ''; acc.innerHTML = inShowroom() ? '<div class="muted">You\u2019re in the showroom. <button class="link-btn" onclick="openGate()">Log in or create an account</button> to play.</div>' : formHtml; }
        if (su) loadAuthChallenge();
      }
      $('profile-ach').innerHTML = ACHIEVEMENTS.map(x => { const ok = x.ok(s); return `<div class="ach ${ok ? 'on' : ''}" title="${escapeHtml(x.desc)}"><span class="ach-e">${ok ? x.e : '🔒'}</span><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.desc)}</small></div>`; }).join('');
      $('profile-stats').innerHTML = [['Daily streak', s.streak + ' (best ' + s.streakBest + ')'], ['Off the Radar best', s.radarBest], ['Countries named', s.world + '/195'], ['Flag streak best', s.flagBest], ['Puzzles solved', s.puzzles], ['Bot wins', s.winsTotal], ['Orbit Pins level', s.orbit], ['Typing best', s.typing + ' WPM']].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v" style="font-size:17px">${v}</div></div>`).join('');
    }
    let authChallenge = null;
    async function loadAuthChallenge() {
      try { const j = await api('/api/account/challenge'); authChallenge = j.id; const el = $('auth-q-text'); if (el) el.textContent = j.question; }
      catch (e) { const el = $('auth-q-text'); if (el) el.textContent = e.message; }
    }
    async function doAuth() {
      const u = $('auth-user').value.trim().replace(/\s+/g, ' '), p = $('auth-pass').value;
      const msg = $('auth-msg'); msg.textContent = '';
      const su = authMode === 'signup';
      if (su) {
        if (p !== $('auth-pass2').value) { msg.textContent = "The two passwords don't match."; return; }
        if (!$('auth-q-answer').value.trim()) { msg.textContent = 'Answer the question first.'; return; }
      }
      try {
        const body = { username: u, password: p };
        if (su) Object.assign(body, { challenge: { id: authChallenge, answer: $('auth-q-answer').value.trim() }, website: $('auth-website').value });
        const j = await api('/api/account/' + (su ? 'signup' : 'login'), { method: 'POST', body });
        Auth.set({ token: j.token, name: j.name, pic: j.pic });
        showToast(authMode === 'signup' ? `Welcome, ${j.name}! 🎉` : `Signed in as ${j.name}`);
        renderProfile();
        if (su && authPic) { await savePic(authPic); authPic = ''; }
        await syncNow(false);
        loadLeaderboard();
      } catch (e) { msg.textContent = e.message; if (su) { $('auth-q-answer').value = ''; loadAuthChallenge(); } }
    }
    async function signOut() {
      try { await api('/api/account/logout', { method: 'POST' }); } catch (e) {}
      authMode = 'login'; Auth.set(null); showToast('Signed out. Your progress stays in this browser.'); renderProfile(); loadLeaderboard();
    }
    function onProfileTab() { renderProfile(); renderPlaytime(); renderFriends(); loadLeaderboard(); if (Auth.get()) syncNow(false); }
    function initProfile() {
      checkAchievements(true);
      if (Auth.get() && serverAvailable) { setTimeout(() => syncNow(false), 2500); api('/api/account/me').then(j => { if (j.pic !== myPic()) setMyPic(j.pic); }).catch(() => {}); }
    }
