
    /* =========================================================
       8c. PANIC BUTTON: one tap (or a key) leaves the page for a link you choose
    ========================================================= */
    const PANIC_DEFAULTS = { enabled: true, url: 'https://www.google.com', action: 'replace', key: '`', x: 0.965, y: 0.56, size: 56, opacity: 1, closeGame: false };
    let panic = { ...PANIC_DEFAULTS, ...store.json('nx_panic', {}) };
    let panicMoving = false, panicCapturing = false;
    function savePanic() { store.setJson('nx_panic', panic); }
    function panicUrl() {
      let u = String(panic.url || '').trim();
      if (!u) u = PANIC_DEFAULTS.url;
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      try { return new URL(u).href; } catch (e) { return PANIC_DEFAULTS.url; }
    }
    function panicSilence() {
      try { if (Player.el && !Player.el.paused) { Player.el.pause(); Player.setState('paused'); } } catch (e) {}
      try { const v = $('vid'); if (v && !v.paused) v.pause(); if (VideoPlayer.yt && VideoPlayer.yt.pauseVideo) VideoPlayer.yt.pauseVideo(); } catch (e) {}
      try { sfxStopAll(); } catch (e) {}
      try { if (panic.closeGame && Games.current) closeGame(); } catch (e) {}
      try { if (snakeRunning) pauseSnake(); } catch (e) {}
    }
    function triggerPanic() {
      if (panicMoving) return;
      const url = panicUrl();
      panicSilence();
      if (panic.action === 'replace') { location.replace(url); return; }
      // ('noopener' would make window.open return null, so detach the opener by hand instead)
      const w = window.open(url, '_blank');
      if (w) try { w.opener = null; } catch (e) {}
      if (panic.action === 'newtab-hide' || !w) document.body.classList.add('panic-cover');
      if (!w && panic.action !== 'newtab-hide') location.replace(url); // pop-up blocked: leave this tab instead
    }
    function uncoverPanic() { document.body.classList.remove('panic-cover'); }
    function applyPanicButton() {
      const b = $('panic-btn'); if (!b) return;
      b.classList.toggle('hidden', !panic.enabled && !panicMoving);
      b.classList.toggle('moving', panicMoving);
      b.classList.toggle('ghost', panic.opacity <= 0.02);
      b.classList.toggle('usual-spot', panic.x === PANIC_DEFAULTS.x && panic.y === PANIC_DEFAULTS.y); // never moved by hand
      const size = Math.max(24, Math.min(220, panic.size));
      b.style.width = b.style.height = size + 'px';
      b.style.opacity = panicMoving ? 1 : panic.opacity;
      const vw = window.innerWidth, vh = window.innerHeight;
      const left = Math.max(4, Math.min(vw - size - 4, panic.x * vw - size / 2));
      const top = Math.max(4, Math.min(vh - size - 4, panic.y * vh - size / 2));
      b.style.left = left + 'px'; b.style.top = top + 'px';
    }
    function setPanicOpt(k, v) {
      panic[k] = v; savePanic(); applyPanicButton(); syncPanicSettings();
    }
    function syncPanicSettings() {
      if (!$('panic-url')) return;
      $('panic-enabled').checked = !!panic.enabled;
      if (document.activeElement !== $('panic-url')) $('panic-url').value = panic.url;
      $('panic-action').value = panic.action;
      $('panic-key').textContent = panicCapturing ? 'Press a key…' : panic.key ? keyLabel(panic.key) : 'None';
      $('panic-closegame').checked = !!panic.closeGame;
      $('panic-size').value = panic.size; $('panic-size').style.setProperty('--val', ((panic.size - 24) / (220 - 24) * 100) + '%');
      $('panic-opacity').value = Math.round(panic.opacity * 100); $('panic-opacity').style.setProperty('--val', Math.round(panic.opacity * 100) + '%');
      $('panic-opacity-val').textContent = panic.opacity <= 0.02 ? 'Invisible' : Math.round(panic.opacity * 100) + '%';
    }
    function keyLabel(k) { return ({ ' ': 'Space', '`': '` (backtick)', Escape: 'Esc' })[k] || (k.length === 1 ? k.toUpperCase() : k); }
    function capturePanicKey() {
      panicCapturing = true; syncPanicSettings();
    }
    function startPanicMove() {
      panicMoving = true;
      closeSettings();
      applyPanicButton();
      $('panic-move-bar').classList.remove('hidden');
    }
    function finishPanicMove() {
      panicMoving = false;
      $('panic-move-bar').classList.add('hidden');
      applyPanicButton();
      showToast(panic.opacity <= 0.02 ? 'Saved. The button is invisible but still works there.' : 'Panic button position saved');
    }
    function initPanic() {
      const b = $('panic-btn');
      let drag = null;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (!panicMoving) { triggerPanic(); return; }
        const r = b.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        b.setPointerCapture(e.pointerId);
      });
      b.addEventListener('pointermove', e => {
        if (!drag) return;
        const size = b.offsetWidth;
        const left = Math.max(4, Math.min(window.innerWidth - size - 4, e.clientX - drag.dx));
        const top = Math.max(4, Math.min(window.innerHeight - size - 4, e.clientY - drag.dy));
        b.style.left = left + 'px'; b.style.top = top + 'px';
        panic.x = (left + size / 2) / window.innerWidth; panic.y = (top + size / 2) / window.innerHeight;
      });
      const end = () => { if (drag) { drag = null; savePanic(); } };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
      b.addEventListener('click', e => e.preventDefault());
      // the key works from any tab; it's ignored while typing in a text box unless it's a non-typing key
      window.addEventListener('keydown', e => {
        if (panicCapturing) {
          e.preventDefault(); e.stopImmediatePropagation();
          panicCapturing = false;
          if (e.key === 'Escape') { syncPanicSettings(); return; }
          if (e.key === 'Backspace' || e.key === 'Delete') panic.key = '';
          else panic.key = e.key;
          savePanic(); syncPanicSettings();
          return;
        }
        if (document.body.classList.contains('panic-cover')) { if (e.key === 'Escape') uncoverPanic(); return; }
        if (!panic.enabled || !panic.key || e.key !== panic.key || e.repeat) return;
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if ((tag === 'INPUT' || tag === 'TEXTAREA') && e.key.length === 1) return;
        e.preventDefault(); e.stopImmediatePropagation();
        triggerPanic();
      }, true);
      $('panic-cover').addEventListener('dblclick', uncoverPanic);
      window.addEventListener('resize', applyPanicButton);
      applyPanicButton();
      syncPanicSettings();
    }
