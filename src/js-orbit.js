
    /* =========================================================
       5b. ORBIT PINS (arcade): fire pins into a spinning core without touching another pin
    ========================================================= */
    const Orbit = {
      W: 520, H: 680, cx: 260, cy: 250, coreR: 52, len: 128, headR: 10,
      level: 1, pins: [], left: 0, flying: null, rot: 0, t: 0, state: 'ready', // ready | play | win | fail
      raf: 0, last: 0, flash: 0, shake: 0, cfg: null, particles: [],
      rng(seed) { let a = seed * 2654435761 >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
      config(l) {
        const r = this.rng(l * 7919 + 13);
        const pre = Math.min(1 + Math.floor(l * 0.55), 14);
        const shots = Math.min(6 + Math.floor(l / 3), 18);
        const speed = Math.min(1.15 + l * 0.045, 3.1) * (r() < 0.5 ? 1 : -1);
        const pattern = l < 5 ? 'steady' : l < 9 ? (r() < 0.5 ? 'reverse' : 'steady') : l < 14 ? ['reverse', 'wave'][Math.floor(r() * 2)] : ['reverse', 'wave', 'stutter'][Math.floor(r() * 3)];
        const angles = [];
        let tries = 0;
        while (angles.length < pre && tries++ < 400) {
          const a = r() * Math.PI * 2;
          if (angles.every(b => this.gap(a, b) > 0.42)) angles.push(a);
        }
        return { pre: angles, shots, speed, pattern, period: 2.2 + r() * 2.5 };
      },
      gap(a, b) { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; },
      start(level) {
        this.level = Math.max(1, level || this.level);
        this.cfg = this.config(this.level);
        this.pins = this.cfg.pre.map(a => ({ a, n: 0 }));
        this.left = this.cfg.shots; this.flying = null; this.rot = 0; this.t = 0; this.particles = [];
        this.state = 'play'; this.flash = 0; this.shake = 0;
        $('orbit-overlay').classList.add('hidden');
        this.updateHud();
        this.loop();
      },
      spinRate() {
        const c = this.cfg, t = this.t;
        if (c.pattern === 'reverse') return c.speed * (Math.floor(t / c.period) % 2 ? -1 : 1);
        if (c.pattern === 'wave') return c.speed * (0.55 + 0.75 * Math.abs(Math.sin(t * Math.PI / c.period)));
        if (c.pattern === 'stutter') return c.speed * ((t % c.period) < c.period * 0.7 ? 1.25 : 0.1);
        return c.speed;
      },
      shoot() {
        if (this.state === 'ready' || this.state === 'fail') { this.start(this.state === 'fail' ? this.level : this.level); return; }
        if (this.state !== 'play' || this.flying || this.left <= 0) return;
        this.flying = { y: this.H - 170, n: this.cfg.shots - this.left + 1 };
        this.left--;
        playTone(720, 'triangle', 0.05, 0.06);
        this.updateHud();
      },
      update(dt) {
        if (this.state === 'play' || this.state === 'win') { this.t += dt; this.rot += this.spinRate() * dt * (this.state === 'win' ? 2.2 : 1); }
        if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);
        if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
        this.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; });
        this.particles = this.particles.filter(p => p.life > 0);
        const f = this.flying;
        if (f && this.state === 'play') {
          f.y -= 2300 * dt;
          if (f.y <= this.cy + this.len) {
            const local = Math.PI / 2 - this.rot;
            const minGap = 2 * Math.asin(Math.min(1, (this.headR * 2 + 3) / (2 * this.len)));
            const hit = this.pins.find(p => this.gap(p.a, local) < minGap);
            this.flying = null;
            if (hit) { this.pins.push({ a: local, n: f.n, bad: true }); hit.bad = true; this.fail(); return; }
            this.pins.push({ a: local, n: f.n });
            this.burst(this.cx, this.cy + this.coreR, 6, cssVar('--accent') || '#5eead4');
            if (this.left === 0) this.win();
          }
        }
      },
      burst(x, y, n, color) { for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: (Math.random() - .5) * 320, vy: -Math.random() * 260, life: .5 + Math.random() * .4, color }); },
      fail() {
        this.state = 'fail'; this.flash = 1; this.shake = 1;
        playTone(160, 'sawtooth', 0.35, 0.1);
        setTimeout(() => { if (this.state !== 'fail') return; $('orbit-title').textContent = 'Level ' + this.level + ' failed'; $('orbit-sub').textContent = 'Two pins touched. Tap to try again.'; $('orbit-btn').textContent = 'Retry level ' + this.level; $('orbit-overlay').classList.remove('hidden'); }, 650);
      },
      win() {
        this.state = 'win';
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.12, 0.08), i * 80));
        for (let i = 0; i < 4; i++) this.burst(this.cx + (Math.random() - .5) * 80, this.cy + (Math.random() - .5) * 80, 10, ['#34d399', '#fbbf24', '#a78bfa', '#5eead4'][i]);
        const best = parseInt(store.get('gm_orbit_level', '1'), 10) || 1;
        if (this.level + 1 > best) store.set('gm_orbit_level', this.level + 1);
        refreshArcadeBests();
        setTimeout(() => { if (this.state === 'win') this.start(this.level + 1); }, 1100);
      },
      updateHud() {
        $('orbit-level').textContent = this.level;
        $('orbit-left').textContent = this.left;
      },
      resize() {
        const c = $('orbit-canvas');
        if (!c || !c.clientWidth) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
        this.draw();
      },
      loop() {
        cancelAnimationFrame(this.raf);
        this.last = performance.now();
        const step = now => {
          const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
          this.update(dt); this.draw();
          const visible = currentTab === 'arcade' && currentArcadeGame === 'orbit' && !document.hidden;
          if (visible && (this.state === 'play' || this.state === 'win' || this.flash > 0 || this.particles.length)) this.raf = requestAnimationFrame(step);
          else this.raf = 0;
        };
        this.raf = requestAnimationFrame(step);
      },
      draw() {
        const c = $('orbit-canvas'); if (!c || !c.width) return;
        const g = c.getContext('2d');
        const s = c.width / this.W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.clearRect(0, 0, this.W, this.H);
        const accent = cssVar('--accent') || '#5eead4', accent2 = cssVar('--accent-2') || '#a78bfa';
        // background glow
        const bg = g.createRadialGradient(this.cx, this.cy, 10, this.cx, this.cy, 360);
        bg.addColorStop(0, this.flash ? `rgba(251,113,133,${0.35 * this.flash})` : 'rgba(94,234,212,0.10)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = bg; g.fillRect(0, 0, this.W, this.H);
        const sx = this.shake ? (Math.random() - .5) * 14 * this.shake : 0;
        g.save(); g.translate(sx, 0);
        // pins
        g.lineCap = 'round';
        for (const p of this.pins) {
          const a = p.a + this.rot;
          const hx = this.cx + Math.cos(a) * this.len, hy = this.cy + Math.sin(a) * this.len;
          g.strokeStyle = p.bad ? '#fb7185' : 'rgba(238,241,255,0.85)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(this.cx + Math.cos(a) * (this.coreR - 4), this.cy + Math.sin(a) * (this.coreR - 4)); g.lineTo(hx, hy); g.stroke();
          g.fillStyle = p.bad ? '#fb7185' : p.n ? accent : '#eef1ff';
          g.shadowColor = p.bad ? '#fb7185' : accent; g.shadowBlur = p.n ? 12 : 0;
          g.beginPath(); g.arc(hx, hy, this.headR, 0, Math.PI * 2); g.fill();
          g.shadowBlur = 0;
          if (p.n) { g.fillStyle = '#04121a'; g.font = '700 10px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n, hx, hy + 0.5); }
        }
        // core
        const cg = g.createLinearGradient(this.cx - this.coreR, this.cy - this.coreR, this.cx + this.coreR, this.cy + this.coreR);
        const won = this.state === 'win';
        cg.addColorStop(0, won ? '#34d399' : accent); cg.addColorStop(1, won ? '#5eead4' : accent2);
        g.fillStyle = cg; g.shadowColor = won ? '#34d399' : accent; g.shadowBlur = 30;
        g.beginPath(); g.arc(this.cx, this.cy, this.coreR, 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        g.fillStyle = '#04121a'; g.font = '800 34px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(this.level, this.cx, this.cy + 1);
        // flying pin
        const f = this.flying;
        if (f) {
          g.strokeStyle = 'rgba(238,241,255,0.85)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(this.cx, f.y); g.lineTo(this.cx, f.y + 34); g.stroke();
          g.fillStyle = accent; g.beginPath(); g.arc(this.cx, f.y, this.headR, 0, Math.PI * 2); g.fill();
        }
        // queue of pins waiting to be fired
        if (this.state === 'play' || this.state === 'ready') {
          const total = this.cfg ? this.cfg.shots : 0;
          const shown = Math.min(this.left, 6);
          for (let i = 0; i < shown; i++) {
            const y = this.H - 170 + i * 27;
            const n = total - this.left + 1 + i;
            g.globalAlpha = 1 - i * 0.13;
            g.fillStyle = i === 0 ? accent : 'rgba(238,241,255,0.75)';
            g.beginPath(); g.arc(this.cx, y, this.headR + (i === 0 ? 2 : 0), 0, Math.PI * 2); g.fill();
            g.fillStyle = '#04121a'; g.font = '700 10px Inter, sans-serif'; g.fillText(n, this.cx, y + 0.5);
          }
          g.globalAlpha = 1;
        }
        g.restore();
        for (const p of this.particles) { g.globalAlpha = Math.max(0, p.life * 1.6); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, 3, 0, Math.PI * 2); g.fill(); }
        g.globalAlpha = 1;
      }
    };
    function orbitPlayFrom(level) {
      const best = parseInt(store.get('gm_orbit_level', '1'), 10) || 1;
      Orbit.start(Math.min(level, best));
    }
    function initOrbit() {
      const c = $('orbit-canvas');
      c.addEventListener('pointerdown', e => { e.preventDefault(); Orbit.shoot(); });
      Orbit.cfg = Orbit.config(1);
      Orbit.level = Math.max(1, parseInt(store.get('gm_orbit_level', '1'), 10) || 1);
      Orbit.cfg = Orbit.config(Orbit.level);
      Orbit.pins = Orbit.cfg.pre.map(a => ({ a, n: 0 }));
      Orbit.left = Orbit.cfg.shots;
      Orbit.updateHud();
    }
