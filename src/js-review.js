
    /* =========================================================
       2c. GAME REVIEW: the engine checks every move and labels it
    ========================================================= */
    const REVIEW_CLASSES = [
      { key: 'best', label: 'Best', sym: '★', color: '#34d399' },
      { key: 'excellent', label: 'Excellent', sym: '!', color: '#5eead4' },
      { key: 'good', label: 'Good', sym: '✓', color: '#94a3b8' },
      { key: 'inaccuracy', label: 'Inaccuracy', sym: '?!', color: '#fbbf24' },
      { key: 'mistake', label: 'Mistake', sym: '?', color: '#fb923c' },
      { key: 'blunder', label: 'Blunder', sym: '??', color: '#fb7185' }
    ];
    const Review = { positions: [], evals: [], moves: [], idx: 0, running: false, token: 0 };
    const REVIEW_MATE = 29000;
    function reviewCap(s) { return s >= REVIEW_MATE - 1000 ? 1500 : s <= -REVIEW_MATE + 1000 ? -1500 : Math.max(-1500, Math.min(1500, s)); }
    function winPct(cp) { return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); }
    function openReview() {
      if (moveHistory.length < 2) { showToast('Play a few moves first, then review the game.'); return; }
      if (botThinking) { showToast('Wait for the bot to move, then try again.'); return; }
      hideBoardBanner();
      Review.positions = moveHistory.map(h => ({ board: h.board, turn: h.turn, castling: h.castlingRights, ep: h.enPassantTarget, move: h.move, san: h.notation }));
      Review.positions.push({ board: cloneBoard(board), turn, castling: { ...castlingRights }, ep: enPassantTarget });
      Review.evals = new Array(Review.positions.length).fill(null);
      Review.moves = [];
      Review.idx = Review.positions.length - 1;
      $('review-modal').classList.remove('hidden');
      renderReview();
      runReview();
    }
    function closeReview() { Review.token++; Review.running = false; $('review-modal').classList.add('hidden'); }
    async function runReview() {
      const token = ++Review.token;
      Review.running = true;
      const n = Review.positions.length;
      for (let i = 0; i < n; i++) {
        if (token !== Review.token) return;
        const p = Review.positions[i];
        const legal = getAllLegalMoves(p.board, p.turn, p.castling, p.ep);
        let ev;
        if (!legal.length) ev = { score: isKingInCheck(p.board, p.turn) ? -30000 : 0, best: null, over: true };
        else {
          const r = await engineThink({ board: p.board, turn: p.turn, castling: p.castling, ep: p.ep, history: Review.positions.slice(Math.max(0, i - 40), i).map(h => ({ board: h.board, turn: h.turn, castling: h.castling, ep: h.ep })) }, { time: 320, maxDepth: 16 });
          if (token !== Review.token) return;
          ev = { score: r && !r.error ? (r.score || 0) : 0, best: r && !r.error ? r : null, depth: r && r.depth };
          if (legal.length === 1) ev.only = true;
        }
        ev.white = p.turn === 'w' ? ev.score : -ev.score;
        Review.evals[i] = ev;
        $('review-progress').style.width = ((i + 1) / n * 100) + '%';
        $('review-status').textContent = i + 1 < n ? `Checking move ${Math.min(i + 1, n - 1)} of ${n - 1}…` : 'Review complete';
        if (i > 0) classifyMove(i - 1);
        if (i % 4 === 0 || i === n - 1) renderReview();
      }
      Review.running = false;
      renderReview();
    }
    function classifyMove(i) {
      const before = Review.evals[i], after = Review.evals[i + 1], p = Review.positions[i];
      if (!before || !after) return;
      const mover = p.turn;
      const b = reviewCap(before.score), a = reviewCap(-after.score);   // both from the mover's side
      const wpLoss = Math.max(0, winPct(b) - winPct(a));
      const cpLoss = Math.max(0, b - a);
      const bm = before.best;
      const isBest = bm && p.move && bm.from[0] === p.move.from[0] && bm.from[1] === p.move.from[1] && bm.to[0] === p.move.to[0] && bm.to[1] === p.move.to[1];
      let cls;
      if (isBest || before.only || cpLoss <= 8) cls = 'best';
      else if (wpLoss < 2.5) cls = 'excellent';
      else if (wpLoss < 6) cls = 'good';
      else if (wpLoss < 12) cls = 'inaccuracy';
      else if (wpLoss < 22) cls = 'mistake';
      else cls = 'blunder';
      if (before.score >= REVIEW_MATE - 1000 && -after.score < REVIEW_MATE - 1000 && cls !== 'best') cls = wpLoss > 12 ? 'blunder' : 'mistake'; // let a forced mate slip
      const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * wpLoss) - 3.1669));
      let bestSan = '';
      if (bm && !isBest) {
        const lm = getAllLegalMoves(p.board, p.turn, p.castling, p.ep).find(m => m.from[0] === bm.from[0] && m.from[1] === bm.from[1] && m.to[0] === bm.to[0] && m.to[1] === bm.to[1]);
        if (lm) bestSan = moveToSAN(p.board, lm, p.castling, p.ep);
      }
      Review.moves[i] = { cls, acc, mover, cpLoss, bestSan };
    }
    function reviewGoto(i) { Review.idx = Math.max(0, Math.min(Review.positions.length - 1, i)); renderReview(); }
    function renderReview() {
      const P = Review.positions, i = Review.idx;
      const pos = P[i], ev = Review.evals[i];
      // board
      const lastMv = i > 0 ? P[i - 1].move : null;
      const mvInfo = i > 0 ? Review.moves[i - 1] : null;
      const best = ev && ev.best && !ev.over ? ev.best : null;
      const flip = flippedBoard;
      let html = '';
      for (let k = 0; k < 64; k++) {
        const dr = Math.floor(k / 8), dc = k % 8, r = flip ? 7 - dr : dr, c = flip ? 7 - dc : dc;
        const pc = pos.board[r][c];
        let cls = 'rv-sq ' + ((r + c) % 2 === 0 ? 'l' : 'd');
        if (lastMv && ((lastMv.from[0] === r && lastMv.from[1] === c) || (lastMv.to[0] === r && lastMv.to[1] === c))) cls += ' played';
        html += `<div class="${cls}" ${mvInfo && lastMv && lastMv.to[0] === r && lastMv.to[1] === c ? `data-sym="${REVIEW_CLASSES.find(x => x.key === mvInfo.cls).sym}" style="--mc:${REVIEW_CLASSES.find(x => x.key === mvInfo.cls).color}"` : ''}>${pc ? `<span class="pc ${pc[0]}">${GLYPH[pc[1]]}${VS15}</span>` : ''}</div>`;
      }
      $('review-board').innerHTML = html;
      // best-move arrow for the shown position
      const svg = $('review-arrow');
      if (best) {
        const xy = ([r, c]) => [(flip ? 7 - c : c) + 0.5, (flip ? 7 - r : r) + 0.5];
        const [x1, y1] = xy(best.from), [x2, y2] = xy(best.to);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const hx = x2 - ux * 0.32, hy = y2 - uy * 0.32;
        svg.innerHTML = `<line x1="${x1 + ux * 0.2}" y1="${y1 + uy * 0.2}" x2="${hx}" y2="${hy}" stroke="#34d399" stroke-width="0.17" stroke-linecap="round" opacity=".85"/><polygon points="${x2},${y2} ${hx - uy * 0.22},${hy + ux * 0.22} ${hx + uy * 0.22},${hy - ux * 0.22}" fill="#34d399" opacity=".85"/>`;
      } else svg.innerHTML = '';
      // eval bar
      const w = ev ? ev.white : 0;
      const pct = ev ? (Math.abs(w) >= REVIEW_MATE - 1000 ? (w > 0 ? 100 : 0) : winPct(w)) : 50;
      $('review-evalfill').style.height = (flip ? 100 - pct : pct) + '%';
      $('review-evalbar').classList.toggle('flipped', flip);
      $('review-evaltext').textContent = !ev ? '…' : Math.abs(w) >= REVIEW_MATE - 1000 ? (ev.over ? (w > 0 ? '1-0' : '0-1') : 'M' + Math.max(1, Math.ceil((30000 - Math.abs(w)) / 2))) : (w > 0 ? '+' : '') + (w / 100).toFixed(1);
      // caption for this move
      let cap = i === 0 ? 'Starting position' : '';
      if (i > 0) {
        const p = P[i - 1], num = Math.floor((i - 1) / 2) + 1;
        const moveName = `${num}${p.turn === 'w' ? '.' : '…'} ${p.san || ''}`;
        if (mvInfo) {
          const c = REVIEW_CLASSES.find(x => x.key === mvInfo.cls);
          cap = `<b>${escapeHtml(moveName)}</b> <span class="rv-tag" style="--mc:${c.color}">${c.sym} ${c.label}</span>${mvInfo.bestSan && ['inaccuracy', 'mistake', 'blunder'].includes(mvInfo.cls) ? ` <span class="muted">· best was <b>${escapeHtml(mvInfo.bestSan)}</b></span>` : ''}`;
        } else cap = `<b>${escapeHtml(moveName)}</b> <span class="muted">· checking…</span>`;
      }
      $('review-caption').innerHTML = cap;
      // summary per side
      const sides = { w: { acc: [], counts: {} }, b: { acc: [], counts: {} } };
      Review.moves.forEach(m => { if (!m) return; sides[m.mover].acc.push(m.acc); sides[m.mover].counts[m.cls] = (sides[m.mover].counts[m.cls] || 0) + 1; });
      const nm = s => s === 'w' ? ($('white-name-input')?.value || 'White') : ($('black-name-input')?.value || 'Black');
      const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '—';
      $('review-summary').innerHTML = `<div class="rv-sum-head"><span></span><b>${escapeHtml(nm('w'))}</b><b>${escapeHtml(nm('b'))}</b></div>
        <div class="rv-sum-row acc"><span>Accuracy</span><b class="mono">${avg(sides.w.acc)}</b><b class="mono">${avg(sides.b.acc)}</b></div>` +
        REVIEW_CLASSES.map(c => `<div class="rv-sum-row"><span><i style="color:${c.color}">${c.sym}</i> ${c.label}</span><b class="mono">${sides.w.counts[c.key] || 0}</b><b class="mono">${sides.b.counts[c.key] || 0}</b></div>`).join('');
      // graph
      const n = P.length, W = 300, H = 70;
      const pts = Review.evals.map((e, k) => e ? [k / Math.max(1, n - 1) * W, H - winPct(Math.abs(e.white) >= REVIEW_MATE - 1000 ? Math.sign(e.white) * 1500 : e.white) / 100 * H] : null);
      const line = pts.filter(Boolean).map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      const done = pts.filter(Boolean);
      const area = done.length ? line + ` L${done[done.length - 1][0].toFixed(1)} ${H} L0 ${H} Z` : '';
      const marks = Review.moves.map((m, k) => m && ['mistake', 'blunder', 'inaccuracy'].includes(m.cls) && pts[k + 1] ? `<circle cx="${pts[k + 1][0].toFixed(1)}" cy="${pts[k + 1][1].toFixed(1)}" r="2.6" fill="${REVIEW_CLASSES.find(x => x.key === m.cls).color}"/>` : '').join('');
      const cx = i / Math.max(1, n - 1) * W;
      $('review-graph').innerHTML = `<rect width="${W}" height="${H}" fill="#1a1d2e"/><path d="${area}" fill="#e8ecff"/><line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="rgba(120,130,160,.5)" stroke-width=".6"/>${marks}<line x1="${cx}" y1="0" x2="${cx}" y2="${H}" stroke="var(--accent)" stroke-width="1.2"/>`;
      // move list
      let list = '';
      for (let k = 0; k < n - 1; k++) {
        const p = P[k], m = Review.moves[k], c = m ? REVIEW_CLASSES.find(x => x.key === m.cls) : null;
        if (p.turn === 'w' || k === 0) list += `<span class="rv-num">${Math.floor(k / 2) + 1}${p.turn === 'w' ? '.' : '…'}</span>`;
        list += `<button class="rv-mv ${k + 1 === i ? 'on' : ''}" onclick="reviewGoto(${k + 1})">${escapeHtml(p.san || '?')}${c && c.key !== 'good' && c.key !== 'excellent' ? `<i style="color:${c.color}">${c.sym}</i>` : ''}</button>`;
      }
      $('review-moves').innerHTML = list;
      const on = $('review-moves').querySelector('.rv-mv.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    }
    function initReview() {
      document.addEventListener('keydown', e => {
        if ($('review-modal').classList.contains('hidden')) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); reviewGoto(Review.idx - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); reviewGoto(Review.idx + 1); }
        else if (e.key === 'Home') reviewGoto(0);
        else if (e.key === 'End') reviewGoto(Review.positions.length - 1);
        else if (e.key === 'Escape') closeReview();
      }, true);
    }
