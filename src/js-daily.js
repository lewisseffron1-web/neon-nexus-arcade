
    /* =========================================================
       8e. DAILY HUB: today's Radar, a daily flag, a daily mate puzzle and a streak calendar
    ========================================================= */
    // Day number in the player's own time zone, so the daily set changes at their midnight.
    function radarDay(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000) + 1; }
    function radarSeeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function todayKey(d = new Date()) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function dailyLog() { return store.json('nx_daily_log', {}); }
    function markDaily(kind, value) {
      const log = dailyLog(), k = todayKey();
      log[k] = { ...(log[k] || {}), [kind]: value };
      const keys = Object.keys(log).sort(); while (keys.length > 400) delete log[keys.shift()];
      store.setJson('nx_daily_log', log);
      if (currentTab === 'home') renderDailyHub();
    }
    function dailyStreak() {
      const log = dailyLog(); let streak = 0;
      const d = new Date();
      if (!log[todayKey(d)]) d.setDate(d.getDate() - 1); // today doesn't break the streak until it's over
      while (log[todayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
      return streak;
    }
    function bestDailyStreak() {
      const keys = Object.keys(dailyLog()).sort(); let best = 0, run = 0, prev = null;
      for (const k of keys) { const t = new Date(k + 'T12:00:00'); run = prev && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
      return best;
    }
    function playDailyFlag() { switchMainTab('world'); inTab('world', () => { setWorldMode('flags'); Flags.startDaily(); }); }
    function playDailyPuzzle() { switchMainTab('chess'); inTab('chess', () => { currentPuzzleIdx = dailyPuzzleIndex(); setChessMode('puzzle'); }); }
    function renderDailyHub() {
      const box = $('daily-hub'); if (!box) return;
      const today = dailyLog()[todayKey()] || {};
      const rs = store.json('nx_radar_daily', null);
      const radarDone = rs && rs.day === radarDay() && rs.done;
      const radarScore = radarDone ? (rs.results || []).reduce((a, r) => a + r.pts, 0) : null;
      const fd = store.json('nx_flag_daily', null), flagDone = fd && fd.day === radarDay() && fd.done;
      const puzzleDone = !!today.puzzle;
      const card = (cls, ico, title, status, done, btn, onclick) => `<div class="daily-card ${done ? 'done' : ''}"><div class="dc-ico ${cls}">${ico}</div><div class="grow" style="min-width:0"><div class="dc-title">${title}</div><div class="dc-status">${status}</div></div><button class="btn ${done ? '' : 'primary'} sm" onclick="${onclick}">${btn}</button></div>`;
      const cells = [];
      const log = dailyLog();
      const d = new Date(); d.setDate(d.getDate() - 34);
      for (let i = 0; i < 35; i++) {
        const k = todayKey(d), e = log[k] || {};
        const n = (e.radar != null ? 1 : 0) + (e.flag != null ? 1 : 0) + (e.puzzle ? 1 : 0);
        cells.push(`<span class="cal-cell l${n} ${k === todayKey() ? 'today' : ''}" title="${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${n}/3 done"></span>`);
        d.setDate(d.getDate() + 1);
      }
      const doneCount = (radarDone ? 1 : 0) + (flagDone ? 1 : 0) + (puzzleDone ? 1 : 0);
      box.innerHTML = `
        <div class="row between wrap" style="margin-bottom:14px">
          <div><div class="h2">Today’s challenges</div><div class="muted" style="font-size:12.5px">${doneCount}/3 done · new ones every day at midnight</div></div>
          <div class="row"><span class="badge accent">🔥 Streak <b class="mono">${dailyStreak()}</b></span><span class="badge">Best <b class="mono">${bestDailyStreak()}</b></span></div>
        </div>
        <div class="daily-grid">
          ${card('c1', icon('radar'), 'Off the Radar #' + radarDay(), radarDone ? `Scored <b>${radarScore}</b>/700` : '7 questions, rarest answers win', radarDone, radarDone ? 'See result' : 'Play', "switchMainTab('radar')")}
          ${card('c2', '🏳️', 'Daily flag', flagDone ? (fd.won ? `✓ ${escapeHtml(fd.name)} with ${fd.squares} square${fd.squares === 1 ? '' : 's'}` : `✗ It was ${escapeHtml(fd.name)}`) : 'One flag, six squares, one try', flagDone, flagDone ? 'View' : 'Play', 'playDailyFlag()')}
          ${card('c3', icon('crown'), 'Daily mate puzzle', puzzleDone ? '✓ Solved' : 'White to move and mate in one', puzzleDone, puzzleDone ? 'Again' : 'Solve', 'playDailyPuzzle()')}
        </div>
        <div class="cal-wrap"><span class="eyebrow">Last 5 weeks</span><div class="cal">${cells.join('')}</div><span class="cal-key">Less <i class="cal-cell l0"></i><i class="cal-cell l1"></i><i class="cal-cell l2"></i><i class="cal-cell l3"></i> More</span></div>`;
    }
