
    /* =========================================================
       8k. SIGN-IN GATE + SHOWROOM: on the online site you log in or create an account
       before using anything. Guests can pick the showroom, where they can look at
       every section but can't press, play or listen to anything.
    ========================================================= */
    let gateReady = false, srToastAt = 0;
    const SHOWROOM_OK = '.rail-btn[data-tab], .rail-more, #theme-modal, [onclick="openThemes()"], #showroom-bar, #gate, #admin-login-modal, .panic-btn, .secret-panic-shortcut, #announce-full, #admin-msg, #announce-bar, #maintenance-screen, #part-note, #toast';
    const inShowroom = () => document.body.classList.contains('showroom');
    function gateNeeded() { return serverAvailable && !Auth.get() && !AdminAuth.get(); }
    function setShowroom(on) {
      document.body.classList.toggle('showroom', on);
      $('showroom-bar').classList.toggle('hidden', !on);
      try { on ? sessionStorage.setItem('nx_showroom', '1') : sessionStorage.removeItem('nx_showroom'); } catch (e) {}
    }
    function openGate() {
      setShowroom(false);
      $('gate').classList.remove('hidden');
      renderProfile();
      setTimeout(() => { const u = $('auth-user'); if (u) u.focus(); }, 80);
    }
    function enterShowroom() { $('gate').classList.add('hidden'); setShowroom(true); renderProfile(); stopEverythingForShowroom(); }
    function leaveGate() { $('gate').classList.add('hidden'); setShowroom(false); }
    function checkGate() {
      if (!gateNeeded()) { const wasOpen = !$('gate').classList.contains('hidden'); leaveGate(); if (wasOpen) renderProfile(); return; }
      if (sessionStorage.getItem('nx_showroom') === '1') enterShowroom(); else openGate();
    }
    function onAuthChange() { if (gateReady) checkGate(); if (typeof Party !== 'undefined') { Party.openInvite(); Party.render(); setTimeout(whatsNew, 1500); } }
    // anything already playing stops when someone enters the showroom
    function stopEverythingForShowroom() {
      try { document.querySelectorAll('audio, video').forEach(m => m.pause()); } catch (e) {}
    }
    function showroomBlock(e) {
      if (!inShowroom()) return;
      const t = e.target;
      if (t && t.closest && t.closest(SHOWROOM_OK)) return;
      if (e.type.startsWith('key') && (e.key === 'Tab' || e.key === 'Escape' || (typeof panic !== 'undefined' && e.key === panic.key))) return;
      e.stopPropagation(); e.stopImmediatePropagation();
      if (e.cancelable && e.type !== 'touchstart' && e.type !== 'pointerdown') e.preventDefault();
      if ((e.type === 'click' || e.type === 'keydown') && Date.now() - srToastAt > 2500) { srToastAt = Date.now(); showToast('👀 Showroom: log in or create an account to use this'); }
    }
    function initGate() {
      ['click', 'dblclick', 'auxclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'contextmenu', 'keydown', 'keyup', 'keypress', 'submit', 'change', 'input', 'dragstart']
        .forEach(type => window.addEventListener(type, showroomBlock, { capture: true, passive: false }));
      window.addEventListener('focusin', e => { const t = e.target; if (inShowroom() && t && /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(t.tagName) && !t.closest(SHOWROOM_OK)) t.blur(); }, true);
      gateReady = true;
      checkGate();
    }
