    /* =========================================================
       STACK (arcade, solo): one button, drop the sliding block on the tower
    ========================================================= */
    const STACK_SIZE = 130, STACK_NEAR = 5; // full block width, and how close counts as perfect
    // drop a block over `prev` ({ x, z, w, d }: centre and size) at `pos` along axis 'x' or 'z'.
    // Returns { block, cut, chain, perfect }; block is null when it missed the tower altogether.
    function stackDrop(prev, axis, pos, chain) {
      const size = axis === 'x' ? 'w' : 'd', off = pos - prev[axis], left = prev[size] - Math.abs(off);
      if (Math.abs(off) <= STACK_NEAR) {
        chain++;
        return { perfect: true, chain, cut: null, block: { ...prev, [size]: Math.min(STACK_SIZE, prev[size] + (chain > 2 ? 5 : 0)) } };
      }
      if (left <= 0) return { block: null, chain: 0, perfect: false, cut: { ...prev, [axis]: pos } };
      return { perfect: false, chain: 0, block: { ...prev, [axis]: prev[axis] + off / 2, [size]: left }, cut: { ...prev, [axis]: prev[axis] + Math.sign(off) * (prev[size] + Math.abs(off)) / 2, [size]: Math.abs(off) } };
    }
    // where the sliding block is after travelling `dist`: from one side to the other and back
    function stackSlide(dist, reach = 165) { const p = dist % (reach * 4); return p < reach * 2 ? p - reach : reach * 3 - p; }
    const stackSpeed = n => Math.min(430, 200 + n * 2.5);
    function stackHue(css) { // the theme's main colour as a hue, so each theme starts its tower in its own colour
      const g = document.createElement('canvas').getContext('2d'); g.fillStyle = '#5eead4'; g.fillStyle = css;
      const [r, gr, b] = [1, 3, 5].map(i => parseInt(g.fillStyle.slice(i, i + 2), 16) || 0), hi = Math.max(r, gr, b), d = hi - Math.min(r, gr, b);
      return !d ? 200 : 60 * (hi === r ? (gr - b) / d + 6 : hi === gr ? (b - r) / d + 2 : (r - gr) / d + 4) % 360;
    }

    const Stack = {
      __proto__: ArcadeCanvas,
      W: 440, H: 560, bh: 24, blocks: [], falls: [], dist: 0, chain: 0, cam: 0, ring: null, hue: 170, note: 0,
      best: () => store.get('gm_stack_best', '0'),
      colours() { this.hue = stackHue(cssVar('--accent')); this.font = cssVar('--display') || 'sans-serif'; this.calm = document.body.classList.contains('reduce-motion'); },
      reset() { this.blocks = [{ x: 0, z: 0, w: STACK_SIZE, d: STACK_SIZE }]; this.falls = []; this.dist = 0; this.chain = 0; this.ring = null; this.cam = 0; this.note = 0; $('stack-score').textContent = 0; },
      get score() { return this.blocks.length - 1; },
      get axis() { return this.blocks.length % 2 ? 'x' : 'z'; },
      start() { this.reset(); this.colours(); this.play(); playTone(520, 'triangle', 0.1); },
      key(k, repeat) { if (![' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(k)) return false; if (!repeat) this.drop(); return true; },
      drop() {
        if (this.state !== 'play') return;
        const axis = this.axis, prev = this.blocks[this.blocks.length - 1], pos = stackSlide(this.dist), r = stackDrop(prev, axis, pos, this.chain), n = this.blocks.length;
        if (r.cut) this.falls.push({ ...r.cut, n, y: 0, vy: 0, life: 1.2, behind: pos < prev[axis] });
        this.chain = r.chain; this.dist = 0;
        if (!r.block) return this.over();
        this.blocks.push(r.block); $('stack-score').textContent = this.score;
        if (r.perfect) {
          this.ring = { t: 1, n }; this.note = 1;
          playTone(392 * 2 ** (([0, 2, 4, 7, 9][(r.chain - 1) % 5] + 12 * Math.min(2, Math.floor((r.chain - 1) / 5))) / 12), 'triangle', 0.22, 0.13);
        } else playTone(150, 'square', 0.07, 0.07);
      },
      over() {
        playTone(150, 'sawtooth', 0.35, 0.1);
        const s = this.score, prev = +this.best(), top = s > prev; if (top) { store.set('gm_stack_best', s); refreshArcadeBests(); }
        this.after = 1.2; this.cover('over', top ? 'New best!' : 'Game over', `Your tower was ${s} block${s === 1 ? '' : 's'} high.${top ? '' : ' Your best is ' + prev + '.'}`, 'Play again');
      },
      update(dt) {
        this.falls = this.falls.filter(f => (f.life -= dt) > 0); for (const f of this.falls) { f.vy += 900 * dt; f.y += f.vy * dt; }
        this.cam += (Math.max(0, this.blocks.length - 6) * this.bh - this.cam) * (1 - Math.exp(-7 * dt));
        if (this.ring && (this.ring.t -= dt * 2) <= 0) this.ring = null;
        this.note = Math.max(0, this.note - dt * 0.9);
        if (this.state === 'play') this.dist += stackSpeed(this.score) * dt;
      },
      draw() {
        const g = this.ctx(), { W, H, bh, blocks } = this, hue = n => this.hue + n * 6;
        const bg = g.createLinearGradient(0, 0, 0, H), top = hue(blocks.length) + 30; bg.addColorStop(0, `hsl(${top} 45% 20%)`); bg.addColorStop(1, `hsl(${top} 55% 7%)`); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        // corners of a block's top face: back, right, front, left
        const face = (b, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = b.x + i * b.w / 2, z = b.z + j * b.d / 2; return [W / 2 + (x - z) * 0.8, y + (x + z) * 0.42]; });
        const poly = (pts, col) => { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.6; g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke(); };
        const level = n => 400 - n * bh + this.cam;
        const block = (b, n, y, tall = bh) => {
          if (y > H + 90) return;
          const [k, r, f, l] = face(b, y), h = hue(n), down = p => [p[0], p[1] + tall];
          poly([l, f, down(f), down(l)], `hsl(${h} 62% 42%)`); poly([f, r, down(r), down(f)], `hsl(${h} 60% 31%)`); poly([k, r, f, l], `hsl(${h} 72% 64%)`);
        };
        const falls = behind => { for (const f of this.falls) if (f.behind === behind) { g.globalAlpha = Math.min(1, f.life * 1.6); block(f, f.n, level(f.n) + f.y); g.globalAlpha = 1; } };
        falls(true);
        blocks.forEach((b, n) => block(b, n, level(n), n ? bh : 600));
        const last = blocks[blocks.length - 1];
        if (this.ring && !this.calm) { const e = 1 + (1 - this.ring.t) * 0.35, p = face({ ...last, w: last.w * e, d: last.d * e }, level(this.ring.n)); g.globalAlpha = this.ring.t; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); p.forEach(q => g.lineTo(q[0], q[1])); g.closePath(); g.stroke(); g.globalAlpha = 1; }
        if (this.state === 'play' || this.state === 'pause') block({ ...last, [this.axis]: stackSlide(this.dist) }, blocks.length, level(blocks.length));
        falls(false);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
        if (this.state !== 'ready') { g.font = `700 64px ${this.font}`; g.fillText(this.score, W / 2, 62); }
        if (this.note > 0) { g.globalAlpha = Math.min(1, this.note * 2); g.font = `700 20px ${this.font}`; g.fillText(this.chain > 1 ? `Perfect x${this.chain}` : 'Perfect', W / 2, 112); g.globalAlpha = 1; }
        else if (this.state === 'play' && !this.score) { g.font = `700 16px ${this.font}`; g.fillText('Tap or press Space to drop', W / 2, 112); }
      }
    };
    addArcadeGame('stack', {
      name: 'Stack', tint: '#38bdf8', card: 'Best %s',
      svg: '<path d="m12 3 8 4-8 4-8-4z"/><path d="m4 12 8 4 8-4"/><path d="m4 17 8 4 8-4"/>',
      stage: arcadeStage('stack', 'Stack', 'Tap, click or press Space to drop the block. P pauses.', '<span class="badge accent">Height <b class="mono" id="stack-score">0</b></span>',
        'Line each block up with the one below. Whatever hangs over gets cut off. Land three perfect drops in a row and the block starts to grow back.')
    }, Stack);
    $('stack-canvas').addEventListener('pointerdown', e => { e.preventDefault(); if (e.isPrimary && !e.button) Stack.drop(); });
    Stack.reset();
