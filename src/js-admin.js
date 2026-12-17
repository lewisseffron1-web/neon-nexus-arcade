
    /* =========================================================
       8j. ADMIN: owner dashboard, spectating, moderation. Plus the site-wide banner,
       maintenance screen and the "being watched" badge everyone sees.
    ========================================================= */
    const AdminAuth = {
      get() { try { const a = JSON.parse(sessionStorage.getItem('nx_admin') || 'null'); return a && a.exp > Date.now() ? a.token : null; } catch (e) { return null; } },
      set(token) { try { token ? sessionStorage.setItem('nx_admin', JSON.stringify({ token, exp: Date.now() + 12 * 3600 * 1000 })) : sessionStorage.removeItem('nx_admin'); } catch (e) {} applyAdminUi(); }
    };
    async function adminApi(path, body) {
      const r = await fetch('/api/admin/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Admin-Token': AdminAuth.get() || '' }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => null);
      if (r.status === 401 && path !== 'login') { AdminAuth.set(null); throw new Error('Admin session ended. Sign in again.'); }
      if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'Error ' + r.status);
      return j;
    }
    function applyAdminUi() {
      const on = !!AdminAuth.get();
      document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !on));
      if (!on && currentTab === 'admin') switchMainTab('home');
    }
    function openAdminLogin() {
      if (!serverAvailable) { showToast('Admin only works on the online site.'); return; }
      if (AdminAuth.get()) { closeSettings(); switchMainTab('admin'); return; }
      closeSettings();
      $('admin-login-modal').classList.remove('hidden');
      setTimeout(() => $('admin-user').focus(), 30);
    }
    async function doAdminLogin() {
      const msg = $('admin-login-msg'); msg.textContent = '';
      try {
        const j = await adminApi('login', { username: $('admin-user').value, password: $('admin-pass').value });
        AdminAuth.set(j.token); $('admin-pass').value = '';
        $('admin-login-modal').classList.add('hidden');
        switchMainTab('admin'); showToast('Signed in as admin 🛡️');
      } catch (e) { msg.textContent = e.message; }
    }
    async function adminSignOut() { try { await adminApi('logout', {}); } catch (e) {} AdminAuth.set(null); showToast('Signed out of admin'); }

    /* ---------- dashboard ---------- */
    let adminTimer = null, adminData = null;
    function onAdminTab() { loadAdmin(); clearInterval(adminTimer); adminTimer = setInterval(() => { if (currentTab === 'admin' && !document.hidden) loadAdmin(true); else clearInterval(adminTimer); }, 10000); }
    const ago = t => t ? timeAgo(t) + (timeAgo(t) === 'now' ? '' : ' ago') : '—';
    async function loadAdmin(quiet) {
      try { adminData = await adminApi('overview'); }
      catch (e) { if (!quiet) $('admin-body').innerHTML = `<div class="panel pad empty">${escapeHtml(e.message)}</div>`; return; }
      const d = adminData, s = d.server;
      const up = Math.floor(s.uptime / 1000);
      const maxV = Math.max(1, ...d.stats.map(x => x.visitors));
      $('admin-body').innerHTML = `
        <div class="admin-grid">
          <div class="panel pad stack">
            <div class="row between"><div class="h2">🛡️ Server</div><button class="btn ghost sm" onclick="adminSignOut()">Sign out of admin</button></div>
            <div class="grid-2">
              <div class="stat"><div class="k">Online now</div><div class="v">${d.people.length}</div></div>
              <div class="stat"><div class="k">Accounts</div><div class="v">${d.accounts}</div></div>
              <div class="stat"><div class="k">Live games</div><div class="v">${d.rooms.length}</div></div>
              <div class="stat"><div class="k">Up for</div><div class="v" style="font-size:17px">${fmtDuration(up)}</div></div>
            </div>
            <div class="muted" style="font-size:12px">Storage: <b>${s.storage === 'redis' ? 'Upstash (permanent)' : 'file (wiped on redeploy)'}</b> · memory ${s.memoryMb} MB · Node ${escapeHtml(s.node)} · full songs ${s.ytKey ? 'on' : 'off (no YT_API_KEY)'}</div>
            <div class="row wrap">
              <button class="btn" onclick="adminRedeploy()" ${s.deployHook ? '' : 'title="Add RENDER_DEPLOY_HOOK in Render first"'}>🚀 Redeploy</button>
              <button class="btn" onclick="adminRestart()">🔄 Restart server</button>
              <button class="btn ${d.status.maintenance ? 'primary' : ''}" onclick="adminMaintenance(${!d.status.maintenance})">🚧 Maintenance ${d.status.maintenance ? 'ON (turn off)' : 'off'}</button>
            </div>
            <div class="eyebrow" style="margin-top:6px">Announcement banner</div>
            <div class="row wrap"><input id="admin-announce" class="field" maxlength="200" placeholder="Message shown at the top for everyone" value="${escapeHtml(d.status.announceUntil > Date.now() ? d.status.announce : '')}" style="flex:1;min-width:200px">
              <select id="admin-announce-min" class="field" style="width:auto"><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="360">6 hours</option><option value="1440">1 day</option><option value="10080">1 week</option></select>
              <button class="btn primary" onclick="adminAnnounce()">Send</button><button class="btn ghost" onclick="$('admin-announce').value='';adminAnnounce()">Clear</button></div>
          </div>
          <div class="panel pad stack">
            <div class="h2">📈 Last 7 days</div>
            <div class="admin-chart">${d.stats.map(x => `<div class="ac-col" title="${x.day}: ${x.visitors} visitors, ${x.signups} sign-ups, ${x.games} online games"><div class="ac-bar" style="height:${Math.max(3, x.visitors / maxV * 100)}%"><span>${x.visitors}</span></div><small>${new Date(x.day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</small></div>`).join('')}</div>
            <div class="muted" style="font-size:12px">Bars are visitors per day. Today: ${d.stats[6].signups} sign-ups · ${d.stats[6].games} online games.</div>
          </div>
        </div>
        <div class="panel pad stack">
          <div class="h2">🟢 Online now <span class="muted" style="font-size:13px">(${d.people.length})</span></div>
          <div class="admin-table">${d.people.length ? `<div class="at-row head"><span>Name</span><span>Doing</span><span>Network</span><span>IP (partly hidden)</span><span></span></div>` + d.people.map((p, i) => `<div class="at-row"><span><b>${escapeHtml(p.name)}</b>${p.account ? ' <span class="badge" style="height:18px">account</span>' : ''}</span><span class="muted">${escapeHtml(p.doing || '')}</span><span class="mono">${escapeHtml(p.net)}</span><span class="mono">${escapeHtml(p.ip)}</span><span class="row" style="gap:4px;justify-content:flex-end"><button class="btn sm" onclick="adminBanPrompt('net', adminData.people[${i}].net)">Ban network</button>${p.account ? `<button class="btn sm" onclick="adminLookup(adminData.people[${i}].name)">Account</button>` : ''}</span></div>`).join('') : '<div class="empty">Nobody online right now.</div>'}</div>
        </div>
        <div class="panel pad stack">
          <div class="h2">🎮 Live online games <span class="muted" style="font-size:13px">(${d.rooms.length})</span></div>
          <div class="admin-table">${d.rooms.length ? d.rooms.map((r, i) => `<div class="at-row rooms"><span><b>${escapeHtml(r.game)}</b> <span class="mono muted">${r.code}</span></span><span>${r.players.map(escapeHtml).join(' vs ') || '<span class="muted">waiting</span>'}</span><span class="muted">${r.watching ? '👁 ' + r.watching + ' watching · ' : ''}started ${ago(r.since)}</span><span class="row" style="gap:4px;justify-content:flex-end"><button class="btn sm primary" onclick="adminWatch(adminData.rooms[${i}])">👁 Watch</button><button class="btn sm" onclick="adminKick(adminData.rooms[${i}])">Close</button></span></div>`).join('') : '<div class="empty">No online games right now.</div>'}</div>
        </div>
        <div class="admin-grid">
          <div class="panel pad stack">
            <div class="h2">👤 Accounts <span class="muted" style="font-size:13px">(${d.accounts})</span></div>
            <form class="row" onsubmit="event.preventDefault(); adminLookup($('admin-find').value)"><input id="admin-find" class="field" placeholder="Find an account by username" style="flex:1"><button class="btn">Find</button></form>
            <div id="admin-user-card"></div>
            <div class="eyebrow">Newest</div>
            <div class="admin-recent">${d.recent.map((u, i) => `<button class="chip" onclick="adminLookup(adminData.recent[${i}].name)">${escapeHtml(u.name)} <span class="muted">· ${ago(u.at)}</span></button>`).join('') || '<span class="muted">No accounts yet.</span>'}</div>
          </div>
          <div class="panel pad stack">
            <div class="h2">⛔ Bans <span class="muted" style="font-size:13px">(${d.bans.length})</span></div>
            <div class="row wrap"><input id="admin-ban-value" class="field" placeholder="Username or NET-XXXXXX" style="flex:1;min-width:160px"><button class="btn" onclick="const v=$('admin-ban-value').value.trim(); adminBanPrompt(/^NET-/i.test(v) ? 'net' : 'user', v)">Ban</button></div>
            <div class="admin-table">${d.bans.length ? d.bans.map((b, i) => `<div class="at-row bans"><span><b class="mono">${escapeHtml(b.value)}</b> <span class="muted">${b.kind === 'net' ? 'network' : 'account'}</span></span><span class="muted">${escapeHtml(b.reason || 'No reason given')}</span><span class="muted">${b.until ? 'until ' + new Date(b.until).toLocaleString() : 'permanent'}</span><span style="text-align:right"><button class="btn sm" onclick="adminUnban(adminData.bans[${i}])">Unban</button></span></div>`).join('') : '<div class="empty">No bans.</div>'}</div>
            <div class="eyebrow" style="margin-top:6px">Admin activity</div>
            <div class="admin-log">${d.log.map(l => `<div><span class="muted mono">${new Date(l.at).toLocaleTimeString()}</span> ${escapeHtml(l.what)}</div>`).join('') || '<span class="muted">Nothing yet.</span>'}</div>
          </div>
        </div>`;
      if (lastLookup) adminLookup(lastLookup, true);
    }
    let lastLookup = '';
    async function adminLookup(name, quiet) {
      name = String(name || '').trim(); if (!name) return;
      lastLookup = name;
      const card = $('admin-user-card'); if (!card) return;
      try {
        const u = await adminApi('user?name=' + encodeURIComponent(name));
        const sm = u.summary;
        card.innerHTML = `<div class="admin-user"><div class="row between"><div><div class="h2">${escapeHtml(u.name)}</div><div class="muted" style="font-size:12px">Joined ${new Date(u.created).toLocaleDateString()} · last synced ${ago(u.lastSave)} · ${u.keys} saved items${u.banned ? ' · <b style="color:var(--bad)">banned</b>' : ''}</div></div><button class="btn ghost sm" onclick="lastLookup='';$('admin-user-card').innerHTML=''">✕</button></div>
          <div class="muted" style="font-size:12.5px;margin:6px 0">Snake ${sm.snake ?? '—'} · Orbit level ${sm.orbit ?? '—'} · World ${sm.world ?? '—'}/195 · Puzzles ${sm.puzzles ?? '—'} · Typing ${sm.typing30 ?? '—'} WPM</div>
          <div class="row wrap"><button class="btn sm" onclick="adminResetPw('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Reset password</button>
          ${u.banned ? `<button class="btn sm" onclick="adminUnban({kind:'user', value:'${escapeHtml(u.name.toLowerCase()).replace(/'/g, '&#39;')}'})">Unban</button>` : `<button class="btn sm" onclick="adminBanPrompt('user', '${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Ban</button>`}
          <select id="admin-lb-board" class="field" style="width:auto;height:32px;font-size:12.5px">${LB_BOARDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn sm" onclick="adminLbRemove('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Remove from board</button>
          <button class="btn sm" style="color:var(--bad)" onclick="adminDelete('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Delete account</button></div></div>`;
      } catch (e) { if (!quiet) card.innerHTML = `<div class="muted" style="font-size:12.5px">${escapeHtml(e.message)}</div>`; }
    }
    const adminDo = async (path, body, okMsg) => { try { const j = await adminApi(path, body); if (okMsg) showToast(okMsg); loadAdmin(true); return j; } catch (e) { showToast(e.message); return null; } };
    function adminBanPrompt(kind, value) {
      if (!value) { showToast('Type a username or network ID first'); return; }
      const reason = prompt(`Ban ${kind === 'net' ? 'network' : 'account'} ${value}?\nReason (optional):`, '');
      if (reason === null) return;
      const hours = prompt('How many hours? Leave empty for a permanent ban.', '');
      if (hours === null) return;
      adminDo('ban', { kind, value, reason, hours: Number(hours) || 0 }, 'Banned ' + value);
    }
    function adminUnban(b) { adminDo('unban', { kind: b.kind, value: b.value }, 'Unbanned ' + b.value); }
    async function adminResetPw(name) {
      if (!confirm(`Give ${name} a new temporary password?`)) return;
      const j = await adminDo('reset-password', { name });
      if (j) { prompt(`New password for ${name}. Send it to them privately:`, j.password); }
    }
    function adminDelete(name) { if (confirm(`Delete the account ${name} and all its saved progress? This can't be undone.`)) { lastLookup = ''; adminDo('delete-user', { name }, 'Deleted ' + name); } }
    function adminLbRemove(name) { const board = $('admin-lb-board').value; adminDo('lb-remove', { board, name, day: radarDay() }, `Removed ${name} from that leaderboard`); }
    function adminKick(r) { if (confirm(`Close ${r.game} room ${r.code}? The players will be disconnected.`)) adminDo('kick', { kind: r.kind, code: r.code }, 'Game closed'); }
    function adminAnnounce() { const text = $('admin-announce').value.trim(); adminDo('announce', { text, minutes: +$('admin-announce-min').value }, text ? 'Announcement sent' : 'Announcement cleared'); }
    function adminMaintenance(on) {
      let message = '';
      if (on) { message = prompt('Turn on maintenance mode? Everyone except you will see a "back soon" screen.\nMessage (optional):', 'Back soon! We’re making some updates.'); if (message === null) return; }
      adminDo('maintenance', { on, message }, on ? 'Maintenance mode is ON' : 'Maintenance mode is off');
    }
    async function adminRedeploy() { if (!confirm('Redeploy the site now? It will be offline for a minute or two.')) return; const j = await adminDo('redeploy', {}); if (j) showToast(j.ok ? '🚀 Redeploy started. The site will come back in a couple of minutes.' : 'Render didn’t accept the redeploy (' + j.status + ')'); }
    async function adminRestart() { if (!confirm('Restart the server? Online games and admin sign-ins will be reset.')) return; await adminDo('restart', {}, 'Restarting… back in a few seconds'); AdminAuth.set(null); }

    /* ---------- watching a game ---------- */
    let specEs = null, specState = null;
    function adminWatch(r) {
      if (specEs) specEs.close();
      specState = { kind: r.kind, game: r.game, code: r.code, players: r.players, four: null, pong: null, duel: null, chess: null };
      $('spec-modal').classList.remove('hidden');
      $('spec-title').textContent = `👁 Watching ${r.game} · ${r.code}`;
      $('spec-body').innerHTML = '<div class="empty"><span class="spinner"></span></div>';
      specEs = new EventSource(`/api/admin/spectate?kind=${r.kind}&code=${r.code}&admin=${AdminAuth.get()}`);
      const S = specState;
      specEs.addEventListener('init', e => { const d = JSON.parse(e.data); S.room = d.room; S.history = d.history || []; if (d.latest && d.latest.state) S.pongState = d.latest.state.data; renderSpec(); });
      specEs.addEventListener('room', e => { S.room = JSON.parse(e.data); renderSpec(); });
      specEs.addEventListener('msg', e => { const m = JSON.parse(e.data); if (m.data && m.data.t === 's') S.pongState = m.data; else if (m.data && m.data.t === 'p') S['pad' + m.from] = m.data.y; else { (S.history = S.history || []).push(m); } renderSpec(); });
      specEs.addEventListener('state', e => { S.duel = JSON.parse(e.data); renderSpec(); });
      specEs.addEventListener('snapshot', e => { S.chess = JSON.parse(e.data); renderSpec(); });
      specEs.addEventListener('move', e => { try { const d = JSON.parse(e.data); if (S.chess && d.move) { S.chess.moves = (S.chess.moves || []).concat([d.move]); renderSpec(); } } catch (err) {} });
      specEs.addEventListener('presence', e => { try { const v = JSON.parse(e.data); if (S.chess) { S.chess.players = v.players; S.chess.moves = v.moves || S.chess.moves; } renderSpec(); } catch (err) {} });
      specEs.onerror = () => { if (specEs && specEs.readyState === 2) $('spec-status').textContent = 'The game has ended.'; };
    }
    function closeSpec() { if (specEs) specEs.close(); specEs = null; specState = null; $('spec-modal').classList.add('hidden'); }
    function renderSpec() {
      const S = specState; if (!S) return;
      const body = $('spec-body');
      if (S.kind === 'play' && S.room && S.room.game === 'four') {
        const g = Array.from({ length: 6 }, () => Array(7).fill(0));
        for (const m of S.history || []) {
          if (m.data.t === 'reset') g.forEach(r => r.fill(0));
          if (m.data.t === 'move') for (let r = 5; r >= 0; r--) if (!g[r][m.data.c]) { g[r][m.data.c] = m.from + 1; break; }
        }
        const names = (S.room.players || []).map(p => p.name);
        body.innerHTML = `<div class="muted" style="text-align:center">🔴 ${escapeHtml(names[0] || 'Red')} vs 🟡 ${escapeHtml(names[1] || 'Yellow')}</div><div class="four-board" style="width:min(100%,420px)">${[0, 1, 2, 3, 4, 5, 6].map(c => `<div class="four-col">${[0, 1, 2, 3, 4, 5].map(r => `<div class="four-cell">${g[r][c] ? `<span class="four-disc p${g[r][c]}"></span>` : ''}</div>`).join('')}</div>`).join('')}</div>`;
      } else if (S.kind === 'play') {
        if (!body.querySelector('canvas')) body.innerHTML = `<div class="muted" style="text-align:center" id="spec-pong-names"></div><canvas id="spec-pong" width="800" height="480" style="width:100%;border-radius:14px;background:#060913"></canvas>`;
        const names = (S.room && S.room.players || []).map(p => p.name);
        $('spec-pong-names').textContent = `${names[0] || 'Left'} vs ${names[1] || 'Right'}`;
        const s = S.pongState; const c = $('spec-pong'), g = c.getContext('2d');
        g.fillStyle = '#060913'; g.fillRect(0, 0, 800, 480);
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.setLineDash([10, 14]); g.lineWidth = 3; g.beginPath(); g.moveTo(400, 0); g.lineTo(400, 480); g.stroke(); g.setLineDash([]);
        if (s) {
          g.fillStyle = 'rgba(255,255,255,.25)'; g.font = '700 56px monospace'; g.textAlign = 'center'; g.fillText(s.sc[0], 320, 76); g.fillText(s.sc[1], 480, 76);
          g.fillStyle = '#5eead4'; g.fillRect(18, s.p[0] - 43, 16, 86); g.fillStyle = '#a78bfa'; g.fillRect(766, s.p[1] - 43, 16, 86);
          g.fillStyle = '#fff'; g.beginPath(); g.arc(s.b[0], s.b[1], 8, 0, Math.PI * 2); g.fill();
        } else { g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '20px sans-serif'; g.textAlign = 'center'; g.fillText('Waiting for the game to start…', 400, 240); }
      } else if (S.kind === 'duel' && S.duel) {
        const v = S.duel;
        body.innerHTML = `<div class="muted" style="text-align:center">${v.game === 'flags' ? 'Flag duel' : 'Radar duel'} · ${escapeHtml(v.state)}</div><div class="duel-players">${v.players.map(p => `<div class="duel-player"><div class="row between"><b>${escapeHtml(p.name)}</b><span class="mono">${p.score} pts</span></div><div class="duel-bar"><div style="width:${p.index / v.rounds * 100}%"></div></div><small class="muted">${p.done ? 'Finished' : 'Round ' + Math.min(v.rounds, p.index + 1) + '/' + v.rounds}</small></div>`).join('')}</div>`;
      } else if (S.kind === 'chess' && S.chess) {
        let b = fenToBoard('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
        for (const m of S.chess.moves || []) { try { b = applyMoveToBoard(b, m); } catch (e) {} }
        const pl = S.chess.players || {};
        body.innerHTML = `<div class="muted" style="text-align:center">♔ ${escapeHtml(pl.w || 'White')} vs ♚ ${escapeHtml(pl.b || 'Black')} · ${(S.chess.moves || []).length} moves</div><div class="review-board" style="width:min(100%,420px);aspect-ratio:1;margin:0 auto">${b.flat().map((p, k) => `<div class="rv-sq ${((k >> 3) + (k & 7)) % 2 ? 'd' : 'l'}">${p ? `<span class="pc ${p[0]}">${GLYPH[p[1]]}${VS15}</span>` : ''}</div>`).join('')}</div>`;
      }
      const watchers = (S.room && S.room.watching) || (S.duel && S.duel.watching) || (S.chess && S.chess.watching) || 1;
      $('spec-status').textContent = `The players can see that ${watchers === 1 ? 'someone is' : watchers + ' people are'} watching.`;
    }

    /* ---------- for everyone: banner, maintenance, bans, "being watched" ---------- */
    const watchedBy = {};
    function setWatched(key, on) { watchedBy[key] = !!on; $('watched-badge').classList.toggle('hidden', !Object.values(watchedBy).some(Boolean)); }
    function applySiteStatus(st, banned) {
      if (!st) return;
      const bar = $('announce-bar');
      const dismissed = sessionStorage.getItem('nx_announce_dismissed');
      if (st.announce && dismissed !== st.announce) { $('announce-text').textContent = st.announce; bar.classList.remove('hidden'); } else bar.classList.add('hidden');
      const m = $('maintenance-screen');
      if (st.maintenance && !AdminAuth.get()) { $('maintenance-msg').textContent = st.maintenanceMsg || 'Back soon! We’re making some updates.'; m.classList.remove('hidden'); }
      else m.classList.add('hidden');
      if (banned) { if (!sessionStorage.getItem('nx_ban_seen')) { showToast('This network or account has been banned from online features' + (typeof banned === 'string' ? ': ' + banned : '.'), 6000); try { sessionStorage.setItem('nx_ban_seen', '1'); } catch (e) {} } }
    }
    function dismissAnnounce() { try { sessionStorage.setItem('nx_announce_dismissed', $('announce-text').textContent); } catch (e) {} $('announce-bar').classList.add('hidden'); }
    function initAdmin() {
      applyAdminUi();
      if (serverAvailable) { fetchJson('/api/status', 6000).then(st => applySiteStatus(st)).catch(() => {}); setInterval(() => { if (!document.hidden) fetchJson('/api/status', 6000).then(st => applySiteStatus(st)).catch(() => {}); }, 60000); }
      $('admin-login-form').addEventListener('submit', e => { e.preventDefault(); doAdminLogin(); });
    }
