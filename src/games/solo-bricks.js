    /* =========================================================
       BRICK BREAKER (arcade, solo): ten drawn levels, then made-up ones for ever
    ========================================================= */
    // small letter = one hit, capital = two hits, # = steel (never breaks). Ten bricks to a row.
    const BRICK_LEVELS = [
      ['Rainbow', 'rrrrrrrrrr oooooooooo yyyyyyyyyy gggggggggg'],
      ['Checkers', 'b.b.b.b.b. .w.w.w.w.w b.b.b.b.b. .w.w.w.w.w b.b.b.b.b. .w.w.w.w.w'],
      ['Heart', '.rr....rr. rwwr..rrrr rwrrrrrrrr rrrrrrrrrr .rrrrrrrr. ..rrrrrr.. ...rrrr... ....RR....'],
      ['Invader', '..g....g.. ...g..g... ..gggggg.. .gg.gg.gg. gggggggggg g.gggggg.g g.g....g.g ..GG..GG..'],
      ['Smile', '..yyyyyy.. .yyyyyyyy. yyBByyBByy yyBByyBByy yyyyyyyyyy yRyyyyyyRy yyRRRRRRyy .yyyyyyyy. ..yyyyyy..'],
      ['Castle', 'w.w.ww.w.w wwwwwwwwww .wbwwwwbw. .wwwwwwww. .wwwooWWw. .wwoOOoww. ##.oOOo.##'],
      ['Fish', '...ooo.... .oowwoo..y ooooooooyy obowwoooyy ooooooooyy .oowwoo..y ...ooo.... .......... bbbb..bbbb'],
      ['Tunnels', 'pppppppppp #p#p##p#p# .p.p..p.p. PpPpPPpPpP .p.p..p.p. gggggggggg'],
      ['Diamond', '....BB.... ...BwwB... ..BwbbwB.. .BwbbbbwB. #wbbppbbw# .BwbbbbwB. ..BwbbwB.. ...BwwB... ....BB....'],
      ['Fortress', 'RRRRRRRRRR RooooooooR RoyyyyyyoR RoyGGGGyoR RoyGppGyoR Roy....yoR Ro......oR ##......##']
    ];
    const BRICK_COL = { r: '#fb7185', o: '#fb923c', y: '#fbbf24', g: '#34d399', b: '#60a5fa', p: '#a78bfa', w: '#e2e8f0', '#': '#64748b' };
    // one level as { name, cells: [{ c, r, col, hits, steel }] }; past the drawn ones, a mirrored random pattern that gets tougher
    function bricksLevel(n, rnd = Math.random) {
      let [name, rows] = BRICK_LEVELS[n - 1] || ['Endless', null];
      if (!rows) {
        const deep = n - BRICK_LEVELS.length, cols = 'roygbp', tough = Math.min(0.6, 0.15 + deep * 0.03);
        rows = Array.from({ length: Math.min(9, 5 + Math.floor(deep / 3)) }, (_, r) => {
          const col = cols[Math.floor(rnd() * cols.length)], steel = r > 1 && r % 3 === 2 ? Math.floor(rnd() * 5) : -1;
          const half = Array.from({ length: 5 }, (_, c) => c === steel ? '#' : rnd() < 0.2 ? '.' : rnd() < tough ? col.toUpperCase() : col).join('');
          return half + [...half].reverse().join('');
        }).join(' ');
      }
      const cells = [];
      rows.split(' ').forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') cells.push({ c, r, col: ch.toLowerCase(), hits: ch === '#' ? 1 : ch === ch.toLowerCase() ? 1 : 2, steel: ch === '#' }); }));
      return { name, cells };
    }
    const bricksPoints = combo => 10 * Math.min(10, Math.max(1, combo)); // each brick in a row without touching the paddle is worth more
    // which way the ball leaves the paddle: off = -1 (left end) to 1 (right end), as a unit vector pointing up
    function bricksAngle(off) { const a = Math.max(-1, Math.min(1, off)) * 1.08; return { vx: Math.sin(a), vy: -Math.cos(a) }; }
    // turn a ball that overlaps a box; false if it only grazes it on the way out
    function bricksReflect(b, x, y, w, h, r) {
      const dx = b.x - Math.max(x, Math.min(x + w, b.x)), dy = b.y - Math.max(y, Math.min(y + h, b.y));
      if (dx * dx + dy * dy > r * r) return false;
      if (!dx && !dy) { b.vy = -b.vy; return true; }
      if (dx * b.vx + dy * b.vy >= 0) return false;
      const side = Math.abs(dx) > Math.abs(dy);
      if (side ? dx * b.vx < 0 : dy * b.vy >= 0) b.vx = -b.vx; else b.vy = -b.vy;
      return true;
    }

    const Bricks = {
      __proto__: ArcadeCanvas,
      W: 480, H: 640, bw: 46, bh: 22, x0: 10, y0: 58, r: 7, py: 588, ph: 13,
      level: 1, lives: 3, score: 0, combo: 0, grid: [], balls: [], drops: [], bits: [], fx: {}, held: new Set(),
      px: 240, pw: 86, dip: 0, idle: 0, wait: 0, clearT: 0, dry: 0, hitsOnPaddle: 0, zap: null,
      best: () => store.get('gm_bricks_best', '0'),
      colours() { this.accent = cssVar('--accent') || '#5eead4'; this.accent2 = cssVar('--accent-2') || '#a78bfa'; this.font = cssVar('--display') || 'sans-serif'; this.calm = document.body.classList.contains('reduce-motion'); },
      start() { this.lives = 3; this.score = 0; this.colours(); this.load(1); this.play(); playTone(520, 'triangle', 0.1); },
      load(n) {
        const l = bricksLevel(n);
        this.level = n; this.name = l.name; this.grid = []; this.left = 0; this.idle = 0; this.dry = 0; this.clearT = 0;
        for (const b of l.cells) { b.x = this.x0 + b.c * this.bw; b.y = this.y0 + b.r * this.bh; b.flash = 0; this.grid[b.r * 10 + b.c] = b; if (!b.steel) this.left++; }
        this.serve();
      },
      serve() { this.fx = {}; this.drops = []; this.combo = 0; this.hitsOnPaddle = 0; this.fresh = true; this.balls = [{ x: this.px, y: this.py - this.r, vx: 0, vy: -1, stuck: 8, dull: 0, trail: [] }]; this.hud(); },
      hud() { $('bricks-level').textContent = this.level; $('bricks-lives').textContent = this.lives; $('bricks-score').textContent = this.score; },
      onResume() { this.wait = 0.8; }, // a moment to find the ball again
      speed() { return Math.min(620, 400 + this.level * 14) * (1 + Math.min(0.25, this.hitsOnPaddle * 0.006)) * (this.fx.slow > 0 ? 0.62 : 1); },
      launch() { for (const b of this.balls) if (b.stuck != null) { this.aim(b); this.fresh = false; playTone(620, 'triangle', 0.06); } },
      aim(b) { Object.assign(b, bricksAngle((b.x - this.px) / (this.pw / 2 + this.r)), { stuck: null, dull: 0 }); },
      moveTo(x) { this.px = Math.max(this.pw / 2, Math.min(this.W - this.pw / 2, x)); },
      key(k, repeat) {
        if (k === ' ' || k === 'ArrowUp') { if (!repeat) this.launch(); return true; }
        const d = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[k];
        if (d) this.held.add(d);
        return !!d || k === 'ArrowDown';
      },
      update(dt) {
        this.bits = this.bits.filter(p => (p.life -= dt) > 0); for (const p of this.bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.text ? 0 : 700) * dt; }
        this.dip = Math.max(0, this.dip - dt * 5); if (this.zap && (this.zap.t -= dt) <= 0) this.zap = null;
        if (this.state !== 'play') return;
        const dir = [...this.held].reduce((a, b) => a + b, 0);
        this.pw += ((this.fx.wide > 0 ? 134 : 86) - this.pw) * (1 - Math.exp(-12 * dt));
        this.moveTo(this.px + dir * 640 * dt);
        if (this.clearT > 0) { if ((this.clearT -= dt) <= 0) this.load(this.level + 1); return; }
        if (this.wait > 0) { this.wait -= dt; return; }
        const flying = this.balls.some(b => b.stuck == null);
        if (flying) { for (const k in this.fx) this.fx[k] -= dt; this.idle += dt; if (this.idle > (this.left < 4 ? 10 : 20)) this.strike(); }
        // small fixed moves, so a slow screen plays the same as a fast one and nothing is ever jumped over
        let d = this.speed() * dt; const n = Math.ceil(d / 3); d /= n;
        for (let i = 0; i < n && !this.clearT; i++) for (const b of this.balls) this.move(b, d);
        for (const b of this.balls) { b.trail.push(b.x, b.y); if (b.trail.length > 18) b.trail.splice(0, 2); }
        for (const p of this.drops) {
          p.y += 165 * dt;
          if (p.y > this.py - 9 && p.y < this.py + this.ph + 9 && Math.abs(p.x - this.px) < this.pw / 2 + 24) { p.y = 9999; this.power(p.kind); }
        }
        this.drops = this.drops.filter(p => p.y < this.H + 20);
        this.balls = this.balls.filter(b => b.y < this.H + 20);
        if (!this.balls.length && !this.clearT) this.lose();
      },
      move(b, d) {
        const { W, r, py, ph, px, pw } = this;
        if (b.stuck != null) { b.x = Math.max(r, Math.min(W - r, px + Math.max(-pw / 2, Math.min(pw / 2, b.stuck)))); b.y = py - r; return; }
        b.x += b.vx * d; b.y += b.vy * d;
        let wall = false;
        if ((b.x < r && b.vx < 0) || (b.x > W - r && b.vx > 0)) { b.vx = -b.vx; wall = true; }
        if (b.y < r && b.vy < 0) { b.vy = -b.vy; wall = true; }
        if (b.vy > 0 && b.y + r >= py && b.y < py + ph && Math.abs(b.x - px) < pw / 2 + r) {
          b.y = py - r; this.combo = 0; this.dip = 1; this.hitsOnPaddle++;
          if (this.fx.sticky > 0) { b.stuck = b.x - px; b.trail = []; playTone(260, 'sine', 0.08); } else { this.aim(b); playTone(300, 'triangle', 0.07); }
          return;
        }
        // of the bricks it touches, bounce off the nearest one
        let hit = null, near = 1e9;
        const c0 = Math.floor((b.x - r - this.x0) / this.bw), c1 = Math.floor((b.x + r - this.x0) / this.bw), r0 = Math.floor((b.y - r - this.y0) / this.bh), r1 = Math.floor((b.y + r - this.y0) / this.bh);
        for (let y = Math.max(0, r0); y <= r1; y++) for (let x = Math.max(0, c0); x <= Math.min(9, c1); x++) {
          const k = this.grid[y * 10 + x]; if (!k) continue;
          const dist = Math.hypot(b.x - Math.max(k.x, Math.min(k.x + this.bw, b.x)), b.y - Math.max(k.y, Math.min(k.y + this.bh, b.y)));
          if (dist < near) { near = dist; hit = k; }
        }
        if (hit && bricksReflect(b, hit.x, hit.y, this.bw, this.bh, r)) { this.damage(hit); if (hit.steel) wall = true; else b.dull = 0; }
        if (wall) {
          playTone(hit ? 900 : 210, 'sine', 0.03, 0.05);
          if (++b.dull > 12) { const a = Math.atan2(b.vy, b.vx) + (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.2); b.vx = Math.cos(a); b.vy = Math.sin(a); b.dull = 7; } // stuck in a pattern: bend it
        }
        if (Math.abs(b.vy) < 0.24) { b.vy = (b.vy < 0 ? -1 : 1) * 0.24; b.vx = Math.sign(b.vx) * Math.sqrt(1 - 0.24 * 0.24); } // never skim sideways for ages
      },
      damage(k, free) {
        k.flash = 1; if (k.steel) return;
        this.idle = 0; k.hits = free ? 0 : k.hits - 1;
        if (!free) {
          this.combo++; const pts = bricksPoints(this.combo); this.score += pts; this.hud();
          playTone(392 * 2 ** ([0, 2, 4, 7, 9][this.combo % 5] / 12 + Math.min(2, Math.floor(this.combo / 5))), 'triangle', 0.08, 0.09);
          if (this.combo > 2) this.bits.push({ x: k.x + this.bw / 2, y: k.y, vx: 0, vy: -50, life: 0.6, text: '+' + pts });
        }
        if (k.hits > 0) return;
        delete this.grid[k.r * 10 + k.c]; this.left--;
        if (!this.calm) for (let i = 0; i < 9; i++) this.bits.push({ x: k.x + Math.random() * this.bw, y: k.y + Math.random() * this.bh, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 180, life: 0.35 + Math.random() * 0.3, col: BRICK_COL[k.col] });
        this.dry++;
        if (!this.left) return this.clear();
        if (!free && this.drops.length < 2 && (Math.random() < 0.13 || this.dry > 11)) { this.dry = 0; this.drops.push({ x: k.x + this.bw / 2, y: k.y, kind: ['wide', 'multi', 'slow', 'sticky'][Math.floor(Math.random() * 4)] }); }
      },
      // nothing broken for a long time: lightning takes a brick so a level can always end
      strike() {
        const all = this.grid.filter(k => k && !k.steel), k = all[Math.floor(Math.random() * all.length)];
        this.zap = { x: k.x + this.bw / 2, y: k.y + this.bh / 2, t: 0.35 }; playTone(140, 'sawtooth', 0.2, 0.08); this.damage(k, true); this.idle = this.left < 4 ? 4 : 13;
      },
      power(kind) {
        [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.09, 0.09), i * 60));
        this.bits.push({ x: this.px, y: this.py - 30, vx: 0, vy: -40, life: 1, text: { wide: 'Wide paddle', multi: 'Extra balls', slow: 'Slow ball', sticky: 'Sticky paddle' }[kind] });
        if (kind !== 'multi') { this.fx[kind] = kind === 'slow' ? 10 : 16; return; }
        for (const b of [...this.balls]) for (const turn of [-0.4, 0.4]) {
          if (this.balls.length >= 9) return;
          const a = Math.atan2(b.vy, b.vx) + turn; this.balls.push({ x: b.x, y: b.y, vx: Math.cos(a), vy: b.stuck != null ? -Math.abs(Math.sin(a)) : Math.sin(a), stuck: null, dull: 0, trail: [] });
        }
      },
      clear() {
        this.score += this.level * 100; this.hud(); this.balls = []; this.drops = []; this.clearT = 1.3;
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.14, 0.1), i * 90));
        if (!this.calm) for (let i = 0; i < 50; i++) this.bits.push({ x: Math.random() * this.W, y: 180 + Math.random() * 120, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 320, life: 0.6 + Math.random() * 0.7, col: Object.values(BRICK_COL)[i % 7] });
      },
      lose() {
        this.lives--; playTone(170, 'sawtooth', 0.3, 0.1);
        if (this.lives > 0) return this.serve();
        this.hud();
        const prev = +this.best(), top = this.score > prev; if (top) { store.set('gm_bricks_best', this.score); refreshArcadeBests(); }
        this.after = 1; this.cover('over', top ? 'New best!' : 'Game over', `You scored ${this.score} and got to level ${this.level}.${top ? '' : ' Your best is ' + prev + '.'}`, 'Play again');
      },
      draw() {
        const g = this.ctx(), { W, H, bw, bh } = this;
        const text = (s, x, y, size, col = '#eef1ff', a = 1) => { g.globalAlpha = a; g.font = `700 ${size}px ${this.font}`; g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; };
        const box = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#060912'; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(148,163,184,.07)'; for (let x = 20; x < W; x += 40) for (let y = 20; y < H; y += 40) g.fillRect(x - 1, y - 1, 2, 2);
        for (const k of this.grid) {
          if (!k) continue;
          const x = k.x + 1.5, y = k.y + 1.5, w = bw - 3, h = bh - 3;
          g.fillStyle = BRICK_COL[k.col]; box(x, y, w, h, 4); g.fill();
          g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x + 3, y + 2, w - 6, 2); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 3, y + h - 3, w - 6, 2);
          if (k.steel) { g.fillStyle = '#cbd5e1'; for (const i of [6, w - 6]) { g.beginPath(); g.arc(x + i, y + h / 2, 2.2, 0, 7); g.fill(); } g.strokeStyle = '#334155'; g.lineWidth = 2; g.beginPath(); for (let i = 14; i < w - 12; i += 7) { g.moveTo(x + i, y + h - 5); g.lineTo(x + i + 5, y + 5); } g.stroke(); }
          else if (k.hits > 1) { g.strokeStyle = 'rgba(6,9,18,.75)'; g.lineWidth = 2; box(x + 5, y + 5, w - 10, h - 10, 2); g.stroke(); } // double frame = two hits
          if (k.flash > 0) { g.fillStyle = `rgba(255,255,255,${k.flash * 0.7})`; box(x, y, w, h, 4); g.fill(); k.flash -= 0.12; }
        }
        const paint = { wide: this.accent, multi: '#fbbf24', slow: '#60a5fa', sticky: '#34d399' };
        for (const p of this.drops) { g.fillStyle = paint[p.kind]; box(p.x - 27, p.y - 10, 54, 20, 10); g.fill(); text({ wide: 'Wide', multi: 'Balls', slow: 'Slow', sticky: 'Sticky' }[p.kind], p.x, p.y + 1, 12.5, '#060912'); }
        // paddle
        const py = this.py + this.dip * 4;
        g.shadowColor = this.accent; g.shadowBlur = 14; g.fillStyle = this.accent; box(this.px - this.pw / 2, py, this.pw, this.ph, 6.5); g.fill(); g.shadowBlur = 0;
        g.fillStyle = this.accent2; box(this.px - 14, py + 4, 28, this.ph - 8, 2.5); g.fill();
        if (this.fx.sticky > 0) { g.fillStyle = paint.sticky; for (let x = -this.pw / 2 + 8; x < this.pw / 2 - 4; x += 9) { g.beginPath(); g.arc(this.px + x, py, 3, 0, 7); g.fill(); } }
        for (const b of this.balls) {
          for (let i = 0; i < b.trail.length; i += 2) { g.globalAlpha = i / 60; g.fillStyle = this.accent; g.beginPath(); g.arc(b.trail[i], b.trail[i + 1], this.r * (0.4 + i / 32), 0, 7); g.fill(); }
          g.globalAlpha = 1; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.arc(b.x, b.y, this.r, 0, 7); g.fill(); g.shadowBlur = 0;
        }
        if (this.zap) { g.strokeStyle = '#fde68a'; g.lineWidth = 3; g.beginPath(); g.moveTo(this.zap.x + 14, 0); for (let i = 1; i < 6; i++) g.lineTo(this.zap.x + (i % 2 ? -9 : 9), this.zap.y * i / 6); g.lineTo(this.zap.x, this.zap.y); g.stroke(); }
        for (const p of this.bits) { if (p.text) text(p.text, Math.max(50, Math.min(W - 50, p.x)), p.y, 15, '#fff', Math.min(1, p.life * 3)); else { g.globalAlpha = Math.min(1, p.life * 3); g.fillStyle = p.col; g.fillRect(p.x - 3, p.y - 3, 6, 6); g.globalAlpha = 1; } }
        const on = Object.keys(this.fx).filter(k => this.fx[k] > 0).map(k => ({ wide: 'Wide', slow: 'Slow', sticky: 'Sticky' }[k] + ' ' + Math.ceil(this.fx[k])));
        text(on.join('   '), W / 2, H - 16, 13, '#b3bad8');
        if (this.combo > 2) text('Combo ' + this.combo, W / 2, 28, 18, '#fbbf24');
        if (this.state !== 'play') return;
        if (this.clearT > 0) text('Level clear! +' + this.level * 100, W / 2, 340, 30);
        else if (this.wait > 0) text('Ready…', W / 2, 400, 26);
        else if (this.fresh) { text(`Level ${this.level}: ${this.name}`, W / 2, 400, 26); text(matchMedia('(pointer: coarse)').matches ? 'Slide to move, tap to launch' : 'Click or press Space to launch', W / 2, 432, 15, '#b3bad8'); }
      }
    };
    addArcadeGame('bricks', {
      name: 'Brick Breaker', tint: '#fb923c', card: 'Best %s',
      svg: '<rect x="3" y="4" width="8" height="4.5" rx="1"/><rect x="13" y="4" width="8" height="4.5" rx="1"/><rect x="8" y="8.5" width="8" height="4.5" rx="1"/><circle cx="16" cy="16" r="1.3"/><path d="M6 20h9"/>',
      stage: arcadeStage('bricks', 'Brick Breaker', 'Mouse, touch or arrow keys. Hit the ball with the end of the paddle to send it sideways. P pauses.',
        '<span class="badge">Level <b class="mono" id="bricks-level">1</b></span><span class="badge">Lives <b class="mono" id="bricks-lives">3</b></span><span class="badge accent">Score <b class="mono" id="bricks-score">0</b></span>',
        'Break every brick. Framed bricks take two hits. The more you break before the ball comes back, the more each one is worth.')
    }, Bricks);
    (function initBricks() {
      const c = $('bricks-canvas'); let from = null, moved = false; // touch: where the finger and the paddle started
      const scale = () => Bricks.W / c.clientWidth, free = () => !Bricks.wait || Bricks.wait <= 0;
      window.addEventListener('pointermove', e => {
        if (Bricks.state !== 'play') return;
        if (from && e.pointerId === from.id) { const dx = (e.clientX - from.x) * scale() * 1.25; if (Math.abs(dx) > 8) moved = true; Bricks.moveTo(from.px + dx); }
        else if (e.pointerType === 'mouse') Bricks.moveTo((e.clientX - c.getBoundingClientRect().left) * scale());
      });
      c.addEventListener('pointerdown', e => {
        if (Bricks.state !== 'play') return;
        e.preventDefault();
        if (e.pointerType === 'mouse') { if (free()) Bricks.launch(); } else if (!from) { from = { id: e.pointerId, x: e.clientX, px: Bricks.px }; moved = false; }
      });
      window.addEventListener('pointerup', e => { if (from && e.pointerId === from.id) { from = null; if (!moved && Bricks.state === 'play' && free()) Bricks.launch(); } });
      window.addEventListener('pointercancel', () => { from = null; });
      window.addEventListener('keyup', e => { const d = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (d) Bricks.held.delete(d); });
      window.addEventListener('blur', () => Bricks.held.clear());
      Bricks.name = ''; Bricks.load(1);
    })();
