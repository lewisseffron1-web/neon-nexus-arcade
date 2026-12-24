
    /* =========================================================
       9. KEYBOARD & STARTUP
    ========================================================= */
    // the keys a tab uses, once its code is in
    const TAB_KEYS = {
      arcade(e) {
        const k = e.key;
        if (currentArcadeGame === 'snake') {
          if (['ArrowUp', 'w', 'W'].includes(k)) { e.preventDefault(); setSnakeDir(0, -1); }
          else if (['ArrowDown', 's', 'S'].includes(k)) { e.preventDefault(); setSnakeDir(0, 1); }
          else if (['ArrowLeft', 'a', 'A'].includes(k)) { e.preventDefault(); setSnakeDir(-1, 0); }
          else if (['ArrowRight', 'd', 'D'].includes(k)) { e.preventDefault(); setSnakeDir(1, 0); }
          else if (k === ' ') { e.preventDefault(); snakeRunning ? pauseSnake() : (!$('snake-overlay').classList.contains('hidden') && $('snake-overlay').querySelector('button').click()); }
        } else if (currentArcadeGame === 'orbit' && (k === ' ' || k === 'Enter' || k === 'ArrowUp')) { e.preventDefault(); if (!e.repeat) Orbit.shoot(); }
      },
      sounds(e) { sfxKey(e); },
      tiktok(e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); TikTok.go(e.key === 'ArrowDown' ? 1 : -1); } },
      video(e) {
        const k = e.key.toLowerCase();
        if (k === ' ' || k === 'k') { e.preventDefault(); VideoPlayer.toggle(); }
        else if (k === 'arrowleft' || k === 'j') { e.preventDefault(); VideoPlayer.seekBy(k === 'j' ? -10 : -5); }
        else if (k === 'arrowright' || k === 'l') { e.preventDefault(); VideoPlayer.seekBy(k === 'l' ? 10 : 5); }
        else if (k === 'arrowup') { e.preventDefault(); VideoPlayer.setVolume(Math.min(100, +$('vvol').value + 5)); }
        else if (k === 'arrowdown') { e.preventDefault(); VideoPlayer.setVolume(Math.max(0, +$('vvol').value - 5)); }
        else if (k === 'f') VideoPlayer.fullscreen();
        else if (k === 'm') VideoPlayer.toggleMute();
        else if (k === 't') toggleCinema();
        else if (k === 'n') VideoPlayer.playNextInQueue();
      },
      music(e) {
        if (e.key === ' ') { e.preventDefault(); Player.toggle(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); Player.next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); Player.prev(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); Player.setVolume(Player.volume + 0.05); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); Player.setVolume(Player.volume - 0.05); }
        else if (e.key.toLowerCase() === 'm') Player.toggleMute();
      }
    };
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeSettings(); closeThemes(); Party.closeModal(); document.body.classList.remove('rail-open');
        if (currentTab === 'chess') clearPlanning();
        if (document.body.classList.contains('cinema')) toggleCinema(false);
      }
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (TAB_KEYS[currentTab] && tabReady(currentTab)) TAB_KEYS[currentTab](e);
    });

    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => { resizeArcadeCanvases(); sizeBoard(); resizeMusicCanvases(); });
    });

    /* ---------- what each part does when it arrives ---------- */
    onPart('chess', () => {
      puzzlesSolved = parseInt(store.get('gm_puzzles_solved', '0'), 10) || 0;
      $('puzzle-solved-count').textContent = 'Solved: ' + puzzlesSolved;
      $('lan-player-name').value = store.get('gm_lan_name', 'Player');
      initChessInput();
      initReview();
      renderBotList();
      setChessMode('local');
      appendChatMessage('System', 'Welcome to match chat. Join a room to talk to your opponent.');
      sizeBoard(); renderChessBoard();
      restoreLanSession();
    });
    onPart('arcade', () => {
      refreshArcadeBests();
      initOrbit();
      initMiniGames();
      setCpsDuration(5);
      switchArcadeGame('snake');
    });
    onPart('world', () => { initWorldInput(); initFlags(); });
    onPart('music', () => initMusic());
    onPart('video', () => initVideo());
    onPart('sounds', () => initSfx());

    window.addEventListener('DOMContentLoaded', () => {
      changeTheme(store.get('gm_theme', 'aurora'), true);
      loadArcadeSettings();
      if (!window.SITE_FILES) new Set([...Object.values(TAB_PARTS).flat(), 'map']).forEach(startPart); // the one-file version: it's all here
      initGames();
      initPanic();
      initProfile();
      initExtras();
      initNet();
      initAdmin();
      initParty();
      initGate();
      setTimeout(whatsNew, 1500);
      applySeason();
      registerServiceWorker();
      tickClock(); setInterval(tickClock, 15000);
      const start = (location.hash || '').slice(1);
      switchMainTab(TAB_META[start] ? start : 'home');
      if ('ResizeObserver' in window) new ResizeObserver(() => { sizeBoard(); resizeMusicCanvases(); }).observe(document.querySelector('.content'));
      try { if (sessionStorage.getItem('gma_online_room')) need('chess').catch(() => {}); } catch (e) {} // back into an online game after a refresh, whichever tab is open
    });
