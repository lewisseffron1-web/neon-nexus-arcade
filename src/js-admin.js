
    /* =========================================================
       8j. ADMIN: owner dashboard, spectating, moderation. Plus the site-wide banner,
       maintenance screen and the "being watched" badge everyone sees.
    ========================================================= */
    const AdminAuth = {
      get() { try { const a = JSON.parse(sessionStorage.getItem('nx_admin') || 'null'); return a && a.exp > Date.now() ? a.token : null; } catch (e) { return null; } },
      set(token) { try { token ? sessionStorage.setItem('nx_admin', JSON.stringify({ token, exp: Date.now() + 12 * 3600 * 1000 })) : sessionStorage.removeItem('nx_admin'); } catch (e) {} applyAdminUi(); if (typeof onAuthChange === 'function') onAuthChange(); }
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
    // signed in as admin but not as a player: use the Admin account, so parties, scores and saves work
    async function adminPlayer() {
      if (!AdminAuth.get() || Auth.get()) return;
      try { const j = await adminApi('player', {}); Auth.set({ token: j.token, name: j.name, pic: j.pic }); renderProfile(); syncNow(false); } catch (e) { showToast(e.message); }
    }
    async function doAdminLogin() {
      const msg = $('admin-login-msg'); msg.textContent = '';
      try {
        const j = await adminApi('login', { username: $('admin-user').value, password: $('admin-pass').value });
        AdminAuth.set(j.token); $('admin-pass').value = '';
        await adminPlayer();
        $('admin-login-modal').classList.add('hidden');
        switchMainTab('admin'); showToast('Signed in as admin 🛡️');
      } catch (e) { msg.textContent = e.message; }
    }
    // "Always admin on this network": the server checks this visitor's IP against the saved ones
    async function adminAutoLogin() {
      if (AdminAuth.get()) return adminPlayer();
      try {
        const r = await fetch('/api/admin/auto', { method: 'POST' }); const j = await r.json();
        if (j && j.ok && j.token) { AdminAuth.set(j.token); showToast('Signed in as admin on your network 🛡️'); adminPlayer(); }
      } catch (e) {}
    }
    async function adminAutoAdd() {
      if (!confirm('Anyone on this network (same Wi-Fi or router) will be signed in as admin automatically. Only do this on your own home network. Continue?')) return;
      try { await adminApi('auto-add', {}); showToast('This network now signs you in as admin'); loadAdmin(true); } catch (e) { showToast(e.message); }
    }
    async function adminAutoRemove(i) { try { await adminApi('auto-remove', { index: i }); loadAdmin(true); } catch (e) { showToast(e.message); } }
    async function adminSignOut() { try { await adminApi('logout', {}); } catch (e) {} AdminAuth.set(null); if ((Auth.get() || {}).name === 'Admin') await signOut(); showToast('Signed out of admin'); }

    /* ---------- dashboard ---------- */
    let adminTimer = null, adminData = null;
    function onAdminTab() { loadAdmin(); clearInterval(adminTimer); adminTimer = setInterval(() => { if (currentTab === 'admin' && !document.hidden) loadAdmin(true); else clearInterval(adminTimer); }, 10000); }
    const ago = t => t ? timeAgo(t) + (timeAgo(t) === 'now' ? '' : ' ago') : '—';
    async function loadAdmin(quiet) {
      try { adminData = await adminApi('overview'); }
      catch (e) { if (!quiet) $('admin-body').innerHTML = `<div class="panel pad empty">${escapeHtml(e.message)}</div>`; return; }
      const ae = document.activeElement;
      if (quiet && ae && $('admin-body').contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== 'checkbox') return;
      const d = adminData, s = d.server;
      const up = Math.floor(s.uptime / 1000);
      const maxV = Math.max(1, ...d.stats.map(x => x.visitors));
      $('admin-body').innerHTML = `
        <div class="admin-grid">
          <div class="panel pad stack">
            <div class="row between"><div class="h2">🛡️ Server</div><button class="btn ghost sm" onclick="adminSignOut()">Sign out of admin</button></div>
            <div class="row wrap" style="gap:6px;align-items:center">
              ${d.autoAvailable ? (d.autoHere ? '<span class="badge">✅ This network signs you in as admin</span>' : '<button class="btn sm" onclick="adminAutoAdd()">🏠 Always admin on this network</button>') : '<span class="muted" style="font-size:12px">Always-admin networks only work on the Cloudflare site.</span>'}
              ${(d.autoIps || []).map((ip, i) => `<span class="badge mono">${escapeHtml(ip)} <a href="#" onclick="adminAutoRemove(${i});return false" title="Stop signing in automatically from this network">✕</a></span>`).join('')}
            </div>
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
            <div class="eyebrow" style="margin-top:6px">Announcement</div>
            <div class="row wrap"><input id="admin-announce" class="field" maxlength="200" placeholder="Message for everyone on the site" value="${escapeHtml(d.status.announceUntil > Date.now() ? d.status.announce : '')}" style="flex:1;min-width:200px">
              <select id="admin-announce-style" class="field" style="width:auto"><option value="full" selected>Full screen</option><option value="bar">Small banner</option></select>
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
          ${d.people.length ? '<div class="row"><button class="btn sm" onclick="adminReloadAll()">Refresh everyone’s page</button></div>' : ''}
          <div class="admin-table">${d.people.length ? `<div class="at-row head"><span>Name</span><span>Doing</span><span>Network</span><span>IP (partly hidden)</span><span></span></div>` + d.people.map((p, i) => `<div class="at-row"><span><b>${escapeHtml(p.name)}</b>${p.account ? ' <span class="badge" style="height:18px">account</span>' : ''}</span><span class="muted">${escapeHtml(p.doing || '')}</span><span class="mono">${escapeHtml(p.net)}</span><span class="mono">${escapeHtml(p.ip)}</span><span class="row wrap" style="gap:4px;justify-content:flex-end"><button class="btn sm primary" onclick="adminMessage(${i})">💬 Message</button><button class="btn sm" onclick="adminSend(${i}, 'reload')" title="Reloads their page">🔄 Refresh</button><button class="btn sm" onclick="adminSend(${i}, 'home')" title="Takes them to the home page">🏠 Home</button><button class="btn sm" onclick="adminBanPrompt('net', adminData.people[${i}].net)">Ban network</button>${p.account ? `<button class="btn sm" onclick="adminLookup(adminData.people[${i}].name)">Account</button>` : ''}</span></div>`).join('') : '<div class="empty">Nobody online right now.</div>'}</div>
        </div>
        <div class="panel pad stack">
          <div class="row between"><div class="h2">🎮 Live online games <span class="muted" style="font-size:13px">(${d.rooms.length})</span></div>${d.rooms.length ? '<button class="btn sm" onclick="adminCloseAll()">Close all games</button>' : ''}</div>
          <div class="admin-table">${d.rooms.length ? d.rooms.map((r, i) => `<div class="at-row rooms"><span><b>${escapeHtml(r.game)}</b> <span class="mono muted">${r.code}</span></span><span>${r.players.map(escapeHtml).join(' vs ') || '<span class="muted">waiting</span>'}</span><span class="muted">${r.watching ? '👁 ' + r.watching + ' watching · ' : ''}started ${ago(r.since)}</span><span class="row" style="gap:4px;justify-content:flex-end">${r.kind === 'party' ? '' : `<button class="btn sm primary" onclick="adminWatch(adminData.rooms[${i}])">👁 Watch</button>`}<button class="btn sm" onclick="adminKick(adminData.rooms[${i}])">Close</button></span></div>`).join('') : '<div class="empty">No online games right now.</div>'}</div>
        </div>
        <div class="panel pad stack">
          <div class="h2">🖼️ Profile pictures <span class="muted" style="font-size:13px">(${d.picCount})</span></div>
          ${d.pics.length ? `<div class="muted" style="font-size:12.5px">Newest first${d.picCount > d.pics.length ? `, the latest ${d.pics.length}. Look up an account to see an older one` : ''}. Remove takes the picture away everywhere. Block also stops them adding another.</div><div class="admin-pics">${d.pics.map(p => `<div><img src="${picUrl(p.id)}" alt="${escapeHtml(p.name)}’s picture" loading="lazy"><b>${escapeHtml(p.name)}</b><small class="muted">${ago(p.at)}</small><button class="btn sm" data-n="${escapeHtml(p.name)}" onclick="adminPic(this.dataset.n)">Remove</button><button class="btn sm danger" data-n="${escapeHtml(p.name)}" onclick="adminPic(this.dataset.n, true)">Block</button></div>`).join('')}</div>` : '<div class="empty">Nobody has added a picture yet.</div>'}
        </div>
        <div class="admin-grid">
          <div class="panel pad stack">
            <div class="h2">👤 Accounts <span class="muted" style="font-size:13px">(${d.accounts})</span></div>
            <div class="row wrap"><button class="btn sm ghost" onclick="adminDownloadAccounts()">⬇️ Download accounts list (CSV)</button></div>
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
        </div>
        <div class="admin-grid">
          <div class="panel pad stack">
            <div class="h2">🎛️ Site switches</div>
            <div class="muted" style="font-size:12.5px">Turn parts of the site off for everyone except you. Changes reach people within 30 seconds.</div>
            <div class="admin-switches">${ADMIN_TABS.map(([t, l]) => `<label class="admin-sw"><span class="switch"><input type="checkbox" data-sw="${t}" ${(d.status.off || {})[t] ? '' : 'checked'} onchange="adminSaveSwitches()"><span></span></span>${l}</label>`).join('')}</div>
            <div class="admin-switches">
              <label class="admin-sw"><span class="switch"><input type="checkbox" id="admin-sw-signups" ${d.status.signupsOff ? '' : 'checked'} onchange="adminSaveSwitches()"><span></span></span>New sign-ups</label>
              <label class="admin-sw"><span class="switch"><input type="checkbox" id="admin-sw-pics" ${d.status.picsOff ? '' : 'checked'} onchange="adminSaveSwitches()"><span></span></span>New profile pictures</label>
              <label class="admin-sw"><span class="switch"><input type="checkbox" id="admin-sw-online" ${d.status.onlineOff ? '' : 'checked'} onchange="adminSaveSwitches()"><span></span></span>Online play</label>
            </div>
            <div class="eyebrow" style="margin-top:6px">Blocked words in names</div>
            <div class="muted" style="font-size:12.5px">New accounts can't use these, and people with them in their name show as "Guest" in the online list. One per line or comma-separated.</div>
            <textarea id="admin-words" class="field" rows="3" style="height:auto;padding:10px;resize:vertical" placeholder="e.g. rude, words">${escapeHtml((d.status.words || []).join(', '))}</textarea>
            <div class="row"><button class="btn" onclick="adminSaveWords()">Save blocked words</button></div>
          </div>
          <div class="panel pad stack">
            <div class="h2">🏆 Leaderboards</div>
            <div class="row wrap"><select id="admin-lb-view" class="field" style="width:auto;flex:1" onchange="adminShowBoard()">${d.boards.map(b => `<option value="${b.key}" ${b.key === adminBoard ? 'selected' : ''}>${escapeHtml(b.label)}${b.daily ? ' (today)' : ''}</option>`).join('')}</select><button class="btn" style="color:var(--bad)" onclick="adminResetBoard()">Reset this board</button></div>
            <div id="admin-lb-list" class="admin-table"><div class="empty"><span class="spinner"></span></div></div>
          </div>
        </div>`;
      if (lastLookup) adminLookup(lastLookup, true);
      adminShowBoard();
    }
    const ADMIN_TABS = [['chess', '♟️ Chess'], ['arcade', '🕹️ Arcade'], ['games', '🎮 Games'], ['radar', '📡 Radar'], ['world', '🌍 World'], ['music', '🎵 Music'], ['video', '📺 Video'], ['tiktok', '📱 TikTok'], ['sounds', '🔊 Sounds']];
    let adminBoard = 'radar';
    function adminMessage(i) {
      const p = adminData.people[i]; if (!p) return;
      const text = prompt(`Message to ${p.name}. It pops up big in the middle of their screen:`, '');
      if (!text || !text.trim()) return;
      adminDo('send', { device: p.device, type: 'msg', text }, `Sent. ${p.name} will see it within 30 seconds.`);
    }
    function adminSend(i, type) {
      const p = adminData.people[i]; if (!p) return;
      if (type === 'reload' && !confirm(`Refresh ${p.name}'s page?`)) return;
      adminDo('send', { device: p.device, type }, type === 'reload' ? `${p.name}'s page will refresh within 30 seconds` : `${p.name} goes to the home page within 30 seconds`);
    }
    function adminPic(name, block) { if (confirm(block ? `Remove ${name}'s picture and stop them adding another?` : `Remove ${name}'s picture?`)) adminDo(block ? 'pic-block' : 'pic-remove', { name, on: true }, block ? `${name} can't use a picture now` : `Removed ${name}'s picture`); }
    async function adminReloadAll() { if (!confirm('Refresh the page for everyone online? Games being played will be interrupted.')) return; const j = await adminDo('reload-all', {}); if (j) showToast(`Refreshing ${j.count} page${j.count === 1 ? '' : 's'} within 30 seconds`); }
    function adminCloseAll() { if (confirm('Close every online game that is running now?')) adminDo('close-all', {}, 'Closed all online games'); }
    function adminSaveSwitches() {
      const off = {}; document.querySelectorAll('[data-sw]').forEach(el => { if (!el.checked) off[el.dataset.sw] = true; });
      adminDo('switches', { off, signupsOff: !$('admin-sw-signups').checked, onlineOff: !$('admin-sw-online').checked, picsOff: !$('admin-sw-pics').checked }, 'Site switches saved');
    }
    async function adminSaveWords() { const j = await adminDo('words', { words: $('admin-words').value }); if (j) showToast(`Saved ${j.count} blocked word${j.count === 1 ? '' : 's'}`); }
    async function adminSignOutUser(name) { const j = await adminDo('signout-user', { name }); if (j) showToast(`Signed ${name} out on ${j.count} device${j.count === 1 ? '' : 's'}`); }
    async function adminShowBoard() {
      const sel = $('admin-lb-view'), box = $('admin-lb-list'); if (!sel || !box) return;
      adminBoard = sel.value;
      try {
        const j = await fetchJson('/api/leaderboard?board=' + encodeURIComponent(adminBoard) + '&day=' + radarDay(), 6000);
        box.innerHTML = j.top.length ? j.top.map(r => `<div class="at-row lb"><span class="mono muted">#${r.rank}</span><b>${escapeHtml(r.name)}</b><span class="mono">${escapeHtml(String(r.value))}</span><span style="text-align:right"><button class="btn sm" data-n="${escapeHtml(r.name)}" onclick="adminLbRemoveFrom(this.dataset.n)">Remove</button></span></div>`).join('') : '<div class="empty">Nobody on this board yet.</div>';
      } catch (e) { box.innerHTML = '<div class="empty">Couldn’t load this board.</div>'; }
    }
    function adminLbRemoveFrom(name) { if (confirm(`Remove ${name} from this leaderboard?`)) adminDo('lb-remove', { board: adminBoard, name, day: radarDay() }, `Removed ${name}`); }
    function adminResetBoard() {
      const label = $('admin-lb-view').selectedOptions[0].textContent;
      if (confirm(`Wipe every score on ${label}? This can't be undone.`)) adminDo('lb-reset', { board: adminBoard, day: radarDay() }, `Reset ${label}`);
    }
    async function adminDownloadAccounts() {
      try {
        const r = await fetch('/api/admin/accounts.csv', { headers: { 'X-Admin-Token': AdminAuth.get() || '' } });
        if (!r.ok) throw new Error('error ' + r.status);
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement('a'); a.href = url; a.download = 'nexus-accounts.csv'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch (e) { showToast('Couldn’t download the list: ' + e.message); }
    }
    let lastLookup = '';
    async function adminLookup(name, quiet) {
      name = String(name || '').trim(); if (!name) return;
      lastLookup = name;
      const card = $('admin-user-card'); if (!card) return;
      try {
        const u = await adminApi('user?name=' + encodeURIComponent(name));
        const sm = u.summary;
        card.innerHTML = `<div class="admin-user"><div class="row between"><div class="row">${u.pic ? `<div class="avatar"><img src="${picUrl(u.pic)}" alt=""></div>` : ''}<div><div class="h2">${escapeHtml(u.name)}</div><div class="muted" style="font-size:12px">Joined ${new Date(u.created).toLocaleDateString()} · last synced ${ago(u.lastSave)} · ${u.keys} saved items${u.banned ? ' · <b style="color:var(--bad)">banned</b>' : ''}${u.muted ? ' · <b style="color:var(--bad)">muted</b>' : ''}${u.noPic ? ' · no pictures' : ''}</div></div></div><button class="btn ghost sm" onclick="lastLookup='';$('admin-user-card').innerHTML=''">✕</button></div>
          <div class="muted" style="font-size:12.5px;margin:6px 0">Snake ${sm.snake ?? '—'} · Orbit level ${sm.orbit ?? '—'} · World ${sm.world ?? '—'}/195 · Puzzles ${sm.puzzles ?? '—'} · Typing ${sm.typing30 ?? '—'} WPM</div>
          <div class="row wrap"><button class="btn sm" onclick="adminResetPw('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Reset password</button>
          ${u.banned ? `<button class="btn sm" onclick="adminUnban({kind:'user', value:'${escapeHtml(u.name.toLowerCase()).replace(/'/g, '&#39;')}'})">Unban</button>` : `<button class="btn sm" onclick="adminBanPrompt('user', '${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Ban</button>`}
          <select id="admin-lb-board" class="field" style="width:auto;height:32px;font-size:12.5px">${LB_BOARDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn sm" onclick="adminLbRemove('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Remove from board</button>
          <button class="btn sm" onclick="adminSignOutUser('${escapeHtml(u.name).replace(/'/g, '&#39;')}')">Sign out everywhere</button>
          <button class="btn sm" data-n="${escapeHtml(u.name)}" onclick="adminDo('mute', { name: this.dataset.n, on: ${!u.muted} }, '${u.muted ? 'Unmuted' : 'Muted'} ' + this.dataset.n)">${u.muted ? 'Unmute' : 'Mute party chat'}</button>
          <button class="btn sm" data-n="${escapeHtml(u.name)}" onclick="adminDo('party-remove', { name: this.dataset.n }, 'Removed ' + this.dataset.n + ' from the party')">Remove from party</button>
          ${u.pic ? `<button class="btn sm" data-n="${escapeHtml(u.name)}" onclick="adminPic(this.dataset.n)">Remove picture</button>` : ''}
          <button class="btn sm" data-n="${escapeHtml(u.name)}" onclick="${u.noPic ? `adminDo('pic-block', { name: this.dataset.n, on: false }, 'They can use a picture again')` : 'adminPic(this.dataset.n, true)'}">${u.noPic ? 'Allow pictures' : 'Block pictures'}</button>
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
    function adminAnnounce() {
      const text = $('admin-announce').value.trim();
      adminDo('announce', { text, minutes: +$('admin-announce-min').value, style: $('admin-announce-style').value }, text ? 'Announcement sent: everyone sees it within 30 seconds' : 'Announcement cleared')
        .then(() => fetchJson('/api/status', 6000).then(st => applySiteStatus(st)).catch(() => {}));
    }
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
      } else if (S.kind === 'play' && S.room && (S.room.game === 'nimbus' || S.room.game === 'undercut')) {
        body.innerHTML = `<div class="muted" style="text-align:center">${S.room.game === 'nimbus' ? '⛳ Nimbus Nine' : '🏁 Undercut'}: ${escapeHtml((S.room.players || []).map(p => p.name).join(', '))}</div>`;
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
    var siteOff = {};
    function applySiteStatus(st, banned) {
      if (!st) return;
      siteOff = AdminAuth.get() ? {} : (st.off || {});
      document.querySelectorAll('.rail-btn[data-tab]').forEach(b => b.classList.toggle('site-off', !!siteOff[b.dataset.tab]));
      if (siteOff[currentTab]) { switchMainTab('home'); showToast('That part of the site has been switched off for now.'); }
      const bar = $('announce-bar'), full = $('announce-full');
      const key = String(st.announceId || st.announce);
      const show = st.announce && sessionStorage.getItem('nx_announce_dismissed') !== key;
      const isFull = show && st.announceStyle !== 'bar';
      if (show) { $('announce-text').textContent = st.announce; $('announce-full-text').textContent = st.announce; full.dataset.key = key; }
      if (isFull && full.classList.contains('hidden')) { full.classList.remove('hidden'); setTimeout(() => $('announce-full-ok').focus(), 50); }
      if (!isFull) full.classList.add('hidden');
      bar.classList.toggle('hidden', !show || isFull);
      const m = $('maintenance-screen');
      if (st.maintenance && !AdminAuth.get()) { $('maintenance-msg').textContent = st.maintenanceMsg || 'Back soon! We’re making some updates.'; m.classList.remove('hidden'); }
      else m.classList.add('hidden');
      if (banned) { if (!sessionStorage.getItem('nx_ban_seen')) { showToast('This network or account has been banned from online features' + (typeof banned === 'string' ? ': ' + banned : '.'), 6000); try { sessionStorage.setItem('nx_ban_seen', '1'); } catch (e) {} } }
    }
    function handleAdminCmds(cmds) {
      for (const c of cmds || []) {
        if (c.type === 'msg' && c.text) { $('admin-msg-text').textContent = c.text; $('admin-msg').classList.remove('hidden'); setTimeout(() => $('admin-msg-ok').focus(), 50); }
        else if (String(c.type).startsWith('party-')) Party.onCmd(c);
        else if (c.type === 'pic') { setMyPic(''); showToast(c.text, 7000); }
        else if (c.type === 'reload') setTimeout(() => location.reload(), 300);
        else if (c.type === 'home') { switchMainTab('home'); showToast('An admin sent you to the home page'); }
      }
    }
    function dismissAnnounce() { try { sessionStorage.setItem('nx_announce_dismissed', $('announce-full').dataset.key || ''); } catch (e) {} $('announce-bar').classList.add('hidden'); $('announce-full').classList.add('hidden'); }
    function initAdmin() {
      applyAdminUi();
      if (serverAvailable) adminAutoLogin();
      if (serverAvailable) { fetchJson('/api/status', 6000).then(st => applySiteStatus(st)).catch(() => {}); setInterval(() => { if (!document.hidden) fetchJson('/api/status', 6000).then(st => applySiteStatus(st)).catch(() => {}); }, 60000); }
      $('admin-login-form').addEventListener('submit', e => { e.preventDefault(); doAdminLogin(); });
    }
