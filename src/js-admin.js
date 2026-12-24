
    /* =========================================================
       8j. ADMIN: signing in as the owner, plus the site-wide banner, maintenance screen and the
       "being watched" badge everyone sees. The dashboard is in js-admin-tab.js.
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
    async function adminSignOut() { try { await adminApi('logout', {}); } catch (e) {} AdminAuth.set(null); if ((Auth.get() || {}).name === 'Admin') await signOut(); showToast('Signed out of admin'); }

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
