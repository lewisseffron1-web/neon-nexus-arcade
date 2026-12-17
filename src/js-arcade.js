
    /* =========================================================
       5. ARCADE
    ========================================================= */
    let currentArcadeGame = 'snake';
    function switchArcadeGame(gameId) {
      currentArcadeGame = gameId;
      ['snake', 'aim', 'cps', 'reaction', 'orbit', 'typing', 'ladder', 'four', 'pong'].forEach(id => {
        $('arcade-' + id).classList.toggle('hidden', id !== gameId);
        $('ag-btn-' + id).classList.toggle('active', id === gameId);
      });
      if (gameId !== 'snake' && snakeRunning) pauseSnake();
      resizeArcadeCanvases();
      if (typeof rememberSpot === 'function') rememberSpot();
      if (gameId === 'orbit' && Orbit.state === 'play') Orbit.loop();
      if (gameId !== 'pong' && typeof Pong !== 'undefined') Pong.pause();
      if (gameId === 'typing') setTimeout(() => $('type-input').focus(), 30);
      if (gameId === 'ladder') setTimeout(() => $('ladder-input').focus(), 30);
      playTone(460, 'sine', 0.06);
    }
    function resizeArcadeCanvases() {
      const sc = $('snake-canvas');
      if (sc && sc.clientWidth > 0) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        sc.width = Math.round(sc.clientWidth * dpr);
        sc.height = Math.round(sc.clientHeight * dpr);
        drawSnakeFrame();
      }
      if (typeof Orbit !== 'undefined') Orbit.resize();
      if (typeof Pong !== 'undefined') Pong.resize();
    }
    function refreshArcadeBests() {
      $('stat-snake-best').textContent = store.get('gm_snake_best', '0');
      $('stat-aim-best').textContent = store.get('gm_aim_best', '0');
      $('stat-cps-best').textContent = Number(store.get('gm_cps_best', '0')).toFixed(2);
      $('stat-rx-best').textContent = store.get('gm_rx_best', '--');
      $('stat-orbit-best').textContent = store.get('gm_orbit_level', '1');
      $('stat-type-best').textContent = Math.max(+store.get('gm_type_best_15', '0'), +store.get('gm_type_best_30', '0'), +store.get('gm_type_best_60', '0'));
      $('stat-pong-wins').textContent = store.get('gm_pong_wins', '0');
    }
    function cssVar(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }

    /* --- Snake --- */
    const SNAKE_GRID = 20;
    let snakeBody = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    let snakeDir = { x: 1, y: 0 };
    let snakeQueue = [];
    let snakeFood = { x: 15, y: 10 };
    let snakeScore = 0;
    let snakeLoopId = null;
    let snakeRunning = false;
    let snakeSpeed = 120;
    let snakeParticles = [];

    function spawnSnakeFood() {
      for (let i = 0; i < 500; i++) {
        const fx = Math.floor(Math.random() * SNAKE_GRID), fy = Math.floor(Math.random() * SNAKE_GRID);
        if (!snakeBody.some(s => s.x === fx && s.y === fy)) { snakeFood = { x: fx, y: fy }; return; }
      }
    }
    function setSnakeDir(dx, dy) {
      const last = snakeQueue.length ? snakeQueue[snakeQueue.length - 1] : snakeDir;
      if ((dx !== 0 && last.x === -dx) || (dy !== 0 && last.y === -dy) || (last.x === dx && last.y === dy)) return;
      if (snakeQueue.length < 3) snakeQueue.push({ x: dx, y: dy });
    }
    function startSnakeGame() {
      clearTimeout(snakeLoopId);
      resizeArcadeCanvases();
      snakeBody = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
      snakeDir = { x: 1, y: 0 }; snakeQueue = [];
      snakeScore = 0; snakeSpeed = 120; snakeParticles = [];
      snakeRunning = true;
      $('snake-score').textContent = '0';
      $('snake-overlay').classList.add('hidden');
      spawnSnakeFood();
      drawSnakeFrame();
      snakeLoopId = setTimeout(stepSnake, snakeSpeed);
      playTone(520, 'triangle', 0.1);
    }
    function pauseSnake() {
      if (!snakeRunning) return;
      snakeRunning = false;
      clearTimeout(snakeLoopId);
      $('snake-status-text').textContent = 'Paused · score ' + snakeScore;
      const ov = $('snake-overlay');
      ov.querySelector('button').textContent = 'Resume';
      ov.querySelector('button').onclick = resumeSnake;
      ov.classList.remove('hidden');
    }
    function resumeSnake() {
      const ov = $('snake-overlay');
      ov.classList.add('hidden');
      ov.querySelector('button').textContent = 'Play Neon Snake';
      ov.querySelector('button').onclick = startSnakeGame;
      snakeRunning = true;
      snakeLoopId = setTimeout(stepSnake, snakeSpeed);
    }
    function stepSnake() {
      if (!snakeRunning) return;
      if (snakeQueue.length) snakeDir = snakeQueue.shift();
      const head = { x: snakeBody[0].x + snakeDir.x, y: snakeBody[0].y + snakeDir.y };
      if (head.x < 0 || head.x >= SNAKE_GRID || head.y < 0 || head.y >= SNAKE_GRID || snakeBody.slice(0, -1).some(s => s.x === head.x && s.y === head.y)) {
        snakeRunning = false;
        playTone(180, 'sawtooth', 0.25);
        const prev = parseInt(store.get('gm_snake_best', '0'), 10);
        const best = Math.max(snakeScore, prev);
        store.set('gm_snake_best', best);
        refreshArcadeBests();
        $('snake-status-text').textContent = (snakeScore > prev ? 'New best! ' : 'Game over · ') + 'score ' + snakeScore;
        const ov = $('snake-overlay');
        ov.querySelector('button').textContent = 'Play again';
        ov.querySelector('button').onclick = startSnakeGame;
        ov.classList.remove('hidden');
        drawSnakeFrame(true);
        return;
      }
      snakeBody.unshift(head);
      if (head.x === snakeFood.x && head.y === snakeFood.y) {
        snakeScore += 10;
        $('snake-score').textContent = snakeScore;
        playTone(720 + Math.min(400, snakeScore), 'sine', 0.07);
        for (let i = 0; i < 10; i++) snakeParticles.push({ x: head.x + 0.5, y: head.y + 0.5, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, life: 1 });
        spawnSnakeFood();
        snakeSpeed = Math.max(58, 120 - Math.floor(snakeScore / 30) * 6);
      } else snakeBody.pop();
      drawSnakeFrame();
      snakeLoopId = setTimeout(stepSnake, snakeSpeed);
    }
    function drawSnakeFrame(dead = false) {
      const canvas = $('snake-canvas');
      if (!canvas || !canvas.width) return;
      const ctx = canvas.getContext('2d');
      const W = canvas.width, cell = W / SNAKE_GRID;
      const accent = cssVar('--accent') || '#5eead4', accent2 = cssVar('--accent-2') || '#a78bfa';
      ctx.fillStyle = '#060912';
      ctx.fillRect(0, 0, W, canvas.height);
      ctx.fillStyle = 'rgba(148,163,184,.07)';
      for (let x = 0; x < SNAKE_GRID; x++) for (let y = 0; y < SNAKE_GRID; y++) ctx.fillRect((x + 0.5) * cell - 1, (y + 0.5) * cell - 1, 2, 2);
      // food
      const t = performance.now() / 300;
      ctx.save();
      ctx.shadowColor = '#fb7185'; ctx.shadowBlur = cell * 0.8;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath(); ctx.arc((snakeFood.x + 0.5) * cell, (snakeFood.y + 0.5) * cell, cell * (0.32 + Math.sin(t) * 0.04), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // snake
      ctx.save();
      ctx.shadowColor = accent; ctx.shadowBlur = cell * 0.6;
      const n = snakeBody.length;
      snakeBody.forEach((seg, i) => {
        const k = i / Math.max(1, n - 1);
        ctx.globalAlpha = dead ? 0.5 : 1 - k * 0.45;
        ctx.fillStyle = i === 0 ? '#ffffff' : (k < 0.5 ? accent : accent2);
        const pad = i === 0 ? cell * 0.06 : cell * 0.12;
        const x = seg.x * cell + pad, y = seg.y * cell + pad, s = cell - pad * 2, r = s * 0.32;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, s, s, r); else ctx.rect(x, y, s, s);
        ctx.fill();
      });
      ctx.restore();
      // particles
      snakeParticles = snakeParticles.filter(p => p.life > 0);
      snakeParticles.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.life -= 0.12;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(p.x * cell - 2, p.y * cell - 2, 4, 4);
      });
      ctx.globalAlpha = 1;
    }
    (function initSnakeSwipe() {
      let sx = 0, sy = 0;
      document.addEventListener('touchstart', e => {
        if (!e.target.closest || !e.target.closest('#snake-arena')) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      document.addEventListener('touchmove', e => {
        if (!e.target.closest || !e.target.closest('#snake-arena') || !snakeRunning) return;
        const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(dx > 0 ? 1 : -1, 0); else setSnakeDir(0, dy > 0 ? 1 : -1);
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
        e.preventDefault();
      }, { passive: false });
    })();

    /* --- Aim trainer --- */
    let aimActive = false, aimHits = 0, aimMisses = 0, aimTimeLeft = 30, aimTimerInterval = null, aimSpawnAt = 0, aimReactionSum = 0;
    function startAimTrainer() {
      clearInterval(aimTimerInterval);
      aimActive = true; aimHits = 0; aimMisses = 0; aimReactionSum = 0;
      aimTimeLeft = parseInt($('aim-duration').value, 10);
      $('aim-start-overlay').classList.add('hidden');
      updateAimStats();
      spawnAimTarget();
      const startTime = performance.now(), totalDur = aimTimeLeft;
      aimTimerInterval = setInterval(() => {
        aimTimeLeft = Math.max(0, totalDur - (performance.now() - startTime) / 1000);
        $('aim-time').textContent = aimTimeLeft.toFixed(1) + 's';
        if (aimTimeLeft <= 0) endAimTrainer();
      }, 50);
    }
    function spawnAimTarget() {
      const arena = $('aim-arena');
      arena.querySelectorAll('.aim-target').forEach(t => t.remove());
      if (!aimActive) return;
      const size = parseInt($('aim-size').value, 10);
      const x = Math.floor(Math.random() * Math.max(10, arena.clientWidth - size - 16)) + 8;
      const y = Math.floor(Math.random() * Math.max(10, arena.clientHeight - size - 16)) + 8;
      const target = document.createElement('div');
      target.className = 'aim-target';
      Object.assign(target.style, { width: size + 'px', height: size + 'px', left: x + 'px', top: y + 'px' });
      target.onmousedown = e => {
        e.stopPropagation();
        if (!aimActive) return;
        aimHits++;
        aimReactionSum += performance.now() - aimSpawnAt;
        playTone(760, 'sine', 0.05);
        const fx = document.createElement('span');
        fx.className = 'hit-fx'; fx.textContent = '+' + Math.round(performance.now() - aimSpawnAt) + 'ms';
        fx.style.left = (x + size / 2 - 20) + 'px'; fx.style.top = y + 'px';
        arena.appendChild(fx); setTimeout(() => fx.remove(), 650);
        updateAimStats();
        spawnAimTarget();
      };
      arena.appendChild(target);
      aimSpawnAt = performance.now();
    }
    function handleAimArenaMiss() {
      if (!aimActive) return;
      aimMisses++;
      playTone(220, 'triangle', 0.05);
      updateAimStats();
    }
    function updateAimStats() {
      $('aim-hits').textContent = aimHits;
      $('aim-misses').textContent = aimMisses;
      const total = aimHits + aimMisses;
      $('aim-acc').textContent = (total === 0 ? 100 : Math.round(aimHits / total * 100)) + '%';
    }
    function endAimTrainer() {
      aimActive = false;
      clearInterval(aimTimerInterval);
      $('aim-arena').querySelectorAll('.aim-target').forEach(t => t.remove());
      const total = aimHits + aimMisses, acc = total === 0 ? 100 : Math.round(aimHits / total * 100);
      const avg = aimHits ? Math.round(aimReactionSum / aimHits) : 0;
      const best = Math.max(aimHits, parseInt(store.get('gm_aim_best', '0'), 10));
      store.set('gm_aim_best', best);
      refreshArcadeBests();
      $('aim-result-msg').textContent = `${aimHits} hits · ${acc}% accuracy · ${avg}ms per target`;
      $('aim-start-overlay').classList.remove('hidden');
      playTone(620, 'triangle', 0.2);
    }

    /* --- CPS --- */
    let cpsDuration = 5, cpsClicks = 0, cpsRunning = false, cpsFinished = false, cpsInterval = null;
    function setCpsDuration(sec) {
      cpsDuration = sec; cpsRunning = false; cpsFinished = false; cpsClicks = 0;
      clearInterval(cpsInterval);
      $('cps-timer').textContent = sec.toFixed(2) + 's';
      $('cps-clicks').textContent = '0';
      $('cps-score').textContent = '0.00';
      $('cps-pad-title').textContent = 'Click here to start';
      $('cps-pad-sub').textContent = `Duration: ${sec}s`;
      document.querySelectorAll('#cps-seg button').forEach(b => b.classList.toggle('active', b.textContent === sec + 's'));
    }
    function handleCpsClick() {
      if (cpsFinished) { setCpsDuration(cpsDuration); return; }
      if (!cpsRunning) {
        cpsRunning = true; cpsClicks = 0;
        const start = performance.now();
        $('cps-pad-title').textContent = 'Keep clicking!';
        cpsInterval = setInterval(() => {
          const elapsed = (performance.now() - start) / 1000, rem = Math.max(0, cpsDuration - elapsed);
          $('cps-timer').textContent = rem.toFixed(2) + 's';
          $('cps-score').textContent = (elapsed > 0 ? cpsClicks / elapsed : 0).toFixed(2);
          if (rem <= 0) {
            clearInterval(cpsInterval);
            cpsRunning = false; cpsFinished = true;
            const finalCps = cpsClicks / cpsDuration;
            const prev = parseFloat(store.get('gm_cps_best', '0'));
            if (finalCps > prev) store.set('gm_cps_best', finalCps.toFixed(2));
            refreshArcadeBests();
            $('cps-score').textContent = finalCps.toFixed(2);
            $('cps-pad-title').textContent = (finalCps > prev ? 'New best! ' : '') + finalCps.toFixed(2) + ' CPS';
            $('cps-pad-sub').textContent = 'Click to try again';
            playTone(680, 'triangle', 0.2);
          }
        }, 40);
      }
      cpsClicks++;
      $('cps-clicks').textContent = cpsClicks;
      playTone(500 + (cpsClicks % 10) * 20, 'sine', 0.03, 0.05);
    }

    /* --- Reaction --- */
    let rxState = 'idle', rxTimeout = null, rxStartTime = 0, rxScores = [];
    function setRxPad(cls, title, sub) {
      $('rx-pad').className = 'rx-pad ' + cls;
      $('rx-title').textContent = title;
      $('rx-sub').textContent = sub;
    }
    function handleReactionClick() {
      if (rxState === 'idle') {
        if (rxScores.length >= 5) { rxScores = []; $('rx-history').innerHTML = ''; $('rx-avg').textContent = '-- ms'; }
        rxState = 'waiting';
        setRxPad('rx-wait', 'Wait for green…', "Don't tap yet");
        rxTimeout = setTimeout(() => {
          rxState = 'ready';
          rxStartTime = performance.now();
          setRxPad('rx-go', 'TAP!', 'Now now now');
          playTone(780, 'sine', 0.08);
        }, 1400 + Math.random() * 2600);
      } else if (rxState === 'waiting') {
        clearTimeout(rxTimeout);
        rxState = 'idle';
        setRxPad('rx-early', 'Too early!', 'Tap to try that round again');
        playTone(200, 'sawtooth', 0.15);
      } else if (rxState === 'ready') {
        const diff = Math.round(performance.now() - rxStartTime);
        rxState = 'idle';
        rxScores.push(diff);
        const done = rxScores.length >= 5;
        const avg = Math.round(rxScores.reduce((a, b) => a + b, 0) / rxScores.length);
        setRxPad('rx-idle', diff + ' ms', done ? `Average ${avg} ms · tap to start again` : `Round ${rxScores.length}/5 · tap for the next round`);
        const chip = document.createElement('span');
        chip.className = 'chip'; chip.textContent = `R${rxScores.length}: ${diff}ms`;
        $('rx-history').appendChild(chip);
        $('rx-avg').textContent = avg + ' ms';
        if (done) {
          const prev = parseInt(store.get('gm_rx_best', '0'), 10);
          if (!prev || avg < prev) { store.set('gm_rx_best', avg); showToast('New reaction record: ' + avg + 'ms'); }
          refreshArcadeBests();
        }
        playTone(640, 'triangle', 0.1);
      }
    }
