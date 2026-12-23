
    /* =========================================================
       9. KEYBOARD & STARTUP
    ========================================================= */
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeSettings(); closeThemes(); Party.closeModal(); document.body.classList.remove('rail-open');
        if (currentTab === 'chess') clearPlanning();
        if (document.body.classList.contains('cinema')) toggleCinema(false);
      }
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (currentTab === 'arcade' && currentArcadeGame === 'snake') {
        const k = e.key;
        if (['ArrowUp', 'w', 'W'].includes(k)) { e.preventDefault(); setSnakeDir(0, -1); }
        else if (['ArrowDown', 's', 'S'].includes(k)) { e.preventDefault(); setSnakeDir(0, 1); }
        else if (['ArrowLeft', 'a', 'A'].includes(k)) { e.preventDefault(); setSnakeDir(-1, 0); }
        else if (['ArrowRight', 'd', 'D'].includes(k)) { e.preventDefault(); setSnakeDir(1, 0); }
        else if (k === ' ') { e.preventDefault(); snakeRunning ? pauseSnake() : (!$('snake-overlay').classList.contains('hidden') && $('snake-overlay').querySelector('button').click()); }
        return;
      }
      if (currentTab === 'arcade' && currentArcadeGame === 'orbit') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) Orbit.shoot(); }
        return;
      }
      if (currentTab === 'sounds') { sfxKey(e); return; }
      if (currentTab === 'tiktok') { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); TikTok.go(e.key === 'ArrowDown' ? 1 : -1); } return; }
      if (currentTab === 'video') {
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
        return;
      }
      if (currentTab === 'music') {
        if (e.key === ' ') { e.preventDefault(); Player.toggle(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); Player.next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); Player.prev(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); Player.setVolume(Player.volume + 0.05); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); Player.setVolume(Player.volume - 0.05); }
        else if (e.key.toLowerCase() === 'm') Player.toggleMute();
      }
    });

    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => { resizeArcadeCanvases(); sizeBoard(); resizeMusicCanvases(); });
    });

    window.addEventListener('DOMContentLoaded', () => {
      changeTheme(store.get('gm_theme', 'aurora'), true);
      loadArcadeSettings();
      puzzlesSolved = parseInt(store.get('gm_puzzles_solved', '0'), 10) || 0;
      $('puzzle-solved-count').textContent = 'Solved: ' + puzzlesSolved;
      $('lan-player-name').value = store.get('gm_lan_name', 'Player');
      refreshArcadeBests();
      initChessInput();
      initWorldInput();
      initMusic();
      initOrbit();
      initGames();
      initSfx();
      initPanic();
      initFlags();
      initReview();
      initMiniGames();
      initProfile();
      initExtras();
      initNet();
      initAdmin();
      initParty();
      initGate();
      setTimeout(whatsNew, 1500);
      applySeason();
      registerServiceWorker();
      initVideo();
      renderBotList();
      setChessMode('local');
      setCpsDuration(5);
      switchArcadeGame('snake');
      appendChatMessage('System', 'Welcome to match chat. Join a room to talk to your opponent.');
      tickClock(); setInterval(tickClock, 15000);
      const start = (location.hash || '').slice(1);
      switchMainTab(TAB_META[start] ? start : 'home');
      sizeBoard(); renderChessBoard();
      restoreLanSession();
      if ('ResizeObserver' in window) new ResizeObserver(() => { sizeBoard(); resizeMusicCanvases(); }).observe(document.querySelector('.content'));
    });
  </script>
</body>
</html>
