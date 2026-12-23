    /* =========================================================
       MINE SWEEP (arcade, solo)
    ========================================================= */
    const MINE_SIZES = { easy: ['Easy', 9, 9, 10], medium: ['Medium', 16, 16, 40], hard: ['Hard', 30, 16, 99] };
    function minesAround(i, w, h) {
      const out = [], x = i % w, y = Math.floor(i / w);
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (a !== x || b !== y) out.push(b * w + a);
      return out;
    }
    // mines go anywhere but the first square and its neighbours, so the first click always opens an area. -1 = mine, else how many it touches
    function minesLay(w, h, count, first, rnd = Math.random) {
      const safe = new Set([first, ...minesAround(first, w, h)]), spots = [...Array(w * h).keys()].filter(i => !safe.has(i)), grid = Array(w * h).fill(0);
      for (let n = 0; n < count; n++) { const j = n + Math.floor(rnd() * (spots.length - n)); [spots[n], spots[j]] = [spots[j], spots[n]]; grid[spots[n]] = -1; }
      return grid.map((v, i) => v < 0 ? v : minesAround(i, w, h).filter(j => grid[j] < 0).length);
    }
    // every square that opens when you open `start`: an empty one spreads to its neighbours. Flags stay shut
    function minesFlood(grid, w, h, start, shut) {
      const seen = new Set([start]), todo = [start];
      while (todo.length) { const i = todo.pop(); if (grid[i] === 0) for (const j of minesAround(i, w, h)) if (!seen.has(j) && !shut(j)) { seen.add(j); todo.push(j); } }
      return [...seen];
    }
    Object.keys(MINE_SIZES).forEach(k => LOWER_IS_BETTER.add('gm_mines_' + k)); // best times: keep the lower one when devices sync

    const Mines = {
      size: 'easy', state: 'ready', flagMode: false, zoom: 1, timer: 0, ms: 0, at: 0, visible: ArcadeCanvas.visible, // ready | play | won | lost
      best: () => { const b = +store.get('gm_mines_easy', '0'); return b ? b + 's' : '--'; },
      set(size) { this.size = size; this.zoom = 1; this.fresh(); },
      fresh() {
        const [, w, h, count] = MINE_SIZES[this.size], tall = w > h && innerWidth < 700; // Hard stands on its end on a phone
        Object.assign(this, { w: tall ? h : w, h: tall ? w : h, count, state: 'ready', grid: null, ms: 0, open: new Set(), flags: new Set(), cur: 0 });
        clearTimeout(this.timer); this.timer = 0;
        document.querySelectorAll('#mines-seg button').forEach(b => { b.classList.toggle('active', b.dataset.m === this.size); b.setAttribute('aria-pressed', b.dataset.m === this.size); });
        const box = $('mines-board');
        box.style.setProperty('--n', this.w); box.setAttribute('aria-label', `Mine Sweep board, ${this.w} across and ${this.h} down`);
        box.innerHTML = Array.from({ length: this.h }, (_, y) => `<div role="row">${Array.from({ length: this.w }, (_, x) => `<button role="gridcell" class="mn-c" tabindex="${x || y ? -1 : 0}" data-i="${y * this.w + x}"></button>`).join('')}</div>`).join('');
        this.cells = [...box.querySelectorAll('.mn-c')]; this.cells.forEach((c, i) => this.paint(i));
        this.resize(); const s = $('mines-scroll'); s.scrollTop = 0; s.scrollLeft = 0;
        this.say('Open a square to begin. The first one is always safe.'); this.hud();
      },
      say(text, cls = '') { const m = $('mines-msg'); m.textContent = text; m.className = 'mines-msg ' + cls; },
      hud() { $('mines-left').textContent = this.count - this.flags.size; $('mines-time').textContent = fmtTime(this.ms / 1000); const b = +store.get('gm_mines_' + this.size, '0'); $('mines-best').textContent = b ? b + 's' : '--'; },
      setFlagMode(on) { this.flagMode = on; $('mines-flag').setAttribute('aria-pressed', on); $('mines-flag').classList.toggle('primary', on); },
      setZoom(by) { this.zoom = Math.max(0.6, Math.min(1.6, this.zoom + by)); this.resize(); },
      resize() {
        const s = $('mines-scroll'); if (!s.clientWidth) return;
        const small = innerWidth < 1100, fit = Math.min((s.clientWidth - 8) / this.w, small ? 99 : (innerHeight - 300) / this.h, 44);
        $('mines-board').style.setProperty('--c', Math.floor(Math.max(fit, small ? 38 : 26) * this.zoom) + 'px');
        this.tick();
      },
      // the clock only runs while the board can be seen
      tick() { clearTimeout(this.timer); this.timer = 0; if (this.state !== 'play') return; const now = performance.now(), seen = this.visible(); if (this.running) this.ms += now - this.at; this.at = now; this.running = seen; this.hud(); if (seen) this.timer = setTimeout(() => this.tick(), 250); },
      paint(i) {
        const c = this.cells[i], open = this.open.has(i), flag = this.flags.has(i), v = this.grid ? this.grid[i] : 0, end = this.state === 'lost' || this.state === 'won', boom = this.state === 'lost' && i === this.hit;
        const wrong = end && flag && v >= 0, mine = v < 0 && (this.state === 'lost' && !flag);
        c.className = 'mn-c' + (open ? ' open n' + v : '') + (flag ? ' flag' : '') + (mine ? ' mine' : '') + (boom ? ' boom' : '') + (wrong ? ' wrong' : '');
        c.textContent = open && v > 0 ? v : '';
        c.setAttribute('aria-label', `Row ${Math.floor(i / this.w) + 1}, column ${i % this.w + 1}: ` + (mine ? 'mine' : wrong ? 'wrong flag' : flag ? 'flag' : !open ? 'closed' : v ? v + ' nearby' : 'empty'));
      },
      flag(i) {
        if (this.state !== 'play' && this.state !== 'ready' || this.open.has(i)) return;
        this.flags.has(i) ? this.flags.delete(i) : this.flags.add(i);
        playTone(this.flags.has(i) ? 620 : 420, 'triangle', 0.05); this.paint(i); this.hud();
      },
      press(i) {
        if (this.state === 'won' || this.state === 'lost') return;
        if (this.open.has(i)) { // a number with all its flags placed opens the rest around it
          const near = minesAround(i, this.w, this.h), shut = near.filter(j => !this.open.has(j) && !this.flags.has(j));
          if (this.grid[i] > 0 && shut.length && near.filter(j => this.flags.has(j)).length === this.grid[i]) this.reveal(shut);
          return;
        }
        if (this.flagMode) return this.flag(i);
        if (this.flags.has(i)) return;
        if (!this.grid) { this.grid = minesLay(this.w, this.h, this.count, i); this.state = 'play'; this.running = false; this.say('Right click, long press or use flag mode to mark a mine.'); this.tick(); }
        this.reveal([i]);
      },
      reveal(list) {
        const boom = list.find(i => this.grid[i] < 0);
        if (boom != null) return this.end('lost', boom);
        const fresh = new Set(); for (const s of list) for (const i of minesFlood(this.grid, this.w, this.h, s, j => this.flags.has(j) || this.open.has(j))) { this.open.add(i); fresh.add(i); }
        fresh.forEach(i => this.paint(i)); playTone(fresh.size > 5 ? 560 : 480, 'sine', 0.05);
        if (this.open.size === this.w * this.h - this.count) this.end('won');
      },
      end(state, hit) {
        this.tick(); clearTimeout(this.timer); this.state = state; this.hit = hit;
        if (state === 'won') {
          this.grid.forEach((v, i) => { if (v < 0) this.flags.add(i); });
          const secs = Math.max(0.1, Math.round(this.ms / 100) / 10), key = 'gm_mines_' + this.size, was = +store.get(key, '0'), top = !was || secs < was; if (top) { store.set(key, secs); refreshArcadeBests(); }
          this.say(`Cleared in ${secs} seconds!${top ? ' That is your best yet.' : ''}`, 'won'); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.14, 0.1), i * 90));
        } else { this.say(`That was a mine. You had opened ${Math.floor(this.open.size / (this.w * this.h - this.count) * 100)}% of the safe squares.`, 'lost'); playTone(140, 'sawtooth', 0.35, 0.1); }
        this.cells.forEach((c, i) => this.paint(i)); this.hud();
      },
      focus(i) { this.cells[this.cur].tabIndex = -1; this.cur = i; this.cells[i].tabIndex = 0; this.cells[i].focus(); }
    };
    addArcadeGame('mines', {
      name: 'Mine Sweep', tint: '#34d399', card: 'Easy best %s',
      svg: '<path d="M6 21V4"/><path d="m6 4 12 4.5L6 13"/><path d="M3.5 21h6"/>',
      stage: `<div class="row between wrap" style="margin-bottom:12px"><div><div class="h2">Mine Sweep</div><div class="muted" style="font-size:12.5px">A number says how many mines touch it. Press a number once its flags are placed to open the rest.</div></div>
          <div class="seg" id="mines-seg">${Object.entries(MINE_SIZES).map(([k, v]) => `<button data-m="${k}" onclick="Mines.set('${k}')">${v[0]}</button>`).join('')}</div></div>
        <div class="row wrap mines-bar"><span class="badge accent">Mines <b class="mono" id="mines-left">10</b></span><span class="badge">Time <b class="mono" id="mines-time">0:00</b></span><span class="badge">Best <b class="mono" id="mines-best">--</b></span>
          <span class="grow"></span><span class="row mines-zoom"><button class="btn icon" aria-label="Smaller squares" onclick="Mines.setZoom(-.2)">${icon('minus')}</button><button class="btn icon" aria-label="Bigger squares" onclick="Mines.setZoom(.2)">${icon('plus')}</button></span>
          <button class="btn" id="mines-flag" aria-pressed="false" onclick="Mines.setFlagMode(!Mines.flagMode)">Flag mode</button><button class="btn" onclick="Mines.fresh()">${icon('refresh')}New game</button></div>
        <div id="mines-msg" class="mines-msg" role="status"></div>
        <div class="mines-scroll" id="mines-scroll"><div class="mines-board" id="mines-board" role="grid"></div></div>
        <div class="muted mines-keys">Keyboard: arrow keys move, Enter opens, F flags.</div>`
    }, Mines);
    (function initMines() {
      const box = $('mines-board'), at = e => { const c = e.target.closest('.mn-c'); return c ? +c.dataset.i : -1; };
      let hold = 0, sx = 0, sy = 0, held = 0; // held: when a long press last placed a flag, so the click and menu that follow are ignored
      const stop = () => { clearTimeout(hold); hold = 0; };
      box.addEventListener('click', e => { const i = at(e); if (i < 0) return; if (performance.now() - held < 700) { held = 0; return; } Mines.cells[Mines.cur].tabIndex = -1; Mines.cur = i; Mines.cells[i].tabIndex = 0; Mines.press(i); });
      box.addEventListener('contextmenu', e => { e.preventDefault(); if (hold || performance.now() - held < 1500) return; const i = at(e); if (i >= 0) Mines.flag(i); });
      box.addEventListener('pointerdown', e => {
        held = 0; if (e.pointerType === 'mouse') return;
        const i = at(e); stop(); sx = e.clientX; sy = e.clientY; if (i < 0 || Mines.open.has(i)) return;
        hold = setTimeout(() => { hold = 0; held = performance.now(); Mines.flag(i); if (navigator.vibrate) navigator.vibrate(25); }, 380);
      });
      box.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => box.addEventListener(t, () => { stop(); if (held) held = performance.now(); }));
      box.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const i = at(e), x = i % Mines.w, y = Math.floor(i / Mines.w); if (i < 0) return;
        const to = { ArrowLeft: x > 0 && i - 1, ArrowRight: x < Mines.w - 1 && i + 1, ArrowUp: y > 0 && i - Mines.w, ArrowDown: y < Mines.h - 1 && i + Mines.w, Home: y * Mines.w, End: y * Mines.w + Mines.w - 1 }[e.key];
        if (to !== undefined) { e.preventDefault(); if (to !== false) Mines.focus(to); } else if (e.key.toLowerCase() === 'f') Mines.flag(i);
      });
      Mines.fresh();
    })();
