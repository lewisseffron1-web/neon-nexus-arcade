
    /* =========================================================
       2b. NEXUS ENGINE: the chess bots' brain. Runs in a Web Worker so the board stays responsive.
       0x88 board, iterative deepening, transposition table, PVS, null move, LMR, killers/history,
       quiescence search, tapered evaluation with king safety, passed pawns and endgame mating help.
    ========================================================= */
    function NexusEngineFactory() {
      const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
      const MG = [0, 100, 320, 335, 500, 960, 0], EG = [0, 125, 300, 320, 540, 990, 0];
      const PHASE = [0, 0, 1, 1, 2, 4, 0];
      const T = {
        P: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
        PE: [0,0,0,0,0,0,0,0, 90,90,90,90,90,90,90,90, 55,55,55,55,55,55,55,55, 30,30,30,30,30,30,30,30, 15,15,15,15,15,15,15,15, 5,5,5,5,5,5,5,5, 0,0,0,0,0,0,0,0, 0,0,0,0,0,0,0,0],
        N: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
        B: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
        R: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
        Q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
        K: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
        KE: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]
      };
      // Precompute mg/eg piece-square values: PSQ[colorIndex][piece][sq64]
      const PSQ_MG = [[], []], PSQ_EG = [[], []];
      for (let ci = 0; ci < 2; ci++) for (let p = 1; p <= 6; p++) {
        PSQ_MG[ci][p] = new Int16Array(64); PSQ_EG[ci][p] = new Int16Array(64);
        for (let s = 0; s < 64; s++) {
          const r = s >> 3, c = s & 7, idx = (ci === 0 ? r : 7 - r) * 8 + c;
          const mg = p === P ? T.P[idx] : p === N ? T.N[idx] : p === B ? T.B[idx] : p === R ? T.R[idx] : p === Q ? T.Q[idx] : T.K[idx];
          const eg = p === P ? T.PE[idx] : p === N ? (T.N[idx] >> 1) : p === B ? (T.B[idx] >> 1) : p === R ? 0 : p === Q ? T.Q[idx] : T.KE[idx];
          PSQ_MG[ci][p][s] = MG[p] + mg; PSQ_EG[ci][p][s] = EG[p] + eg;
        }
      }
      const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33], B_OFF = [-17, -15, 15, 17], R_OFF = [-16, -1, 1, 16], K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
      const sq64 = s => (s >> 4) * 8 + (s & 7);
      // Zobrist keys (two 32-bit halves)
      let seed = 0x9E3779B9;
      const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
      const ZL = [], ZH = [];
      for (let i = 0; i < 13; i++) { ZL.push(new Uint32Array(128)); ZH.push(new Uint32Array(128)); for (let s = 0; s < 128; s++) { ZL[i][s] = rnd(); ZH[i][s] = rnd(); } }
      const ZSL = rnd(), ZSH = rnd();
      const ZCL = new Uint32Array(16), ZCH = new Uint32Array(16), ZEL = new Uint32Array(8), ZEH = new Uint32Array(8);
      for (let i = 0; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
      for (let i = 0; i < 8; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
      const CASTLE_MASK = new Uint8Array(128).fill(15);
      CASTLE_MASK[0x74] = 15 & ~3; CASTLE_MASK[0x77] = 15 & ~1; CASTLE_MASK[0x70] = 15 & ~2;
      CASTLE_MASK[0x04] = 15 & ~12; CASTLE_MASK[0x07] = 15 & ~4; CASTLE_MASK[0x00] = 15 & ~8;

      const bd = new Int8Array(128);
      let side = 1, castle = 0, ep = -1, hl = 0, hh = 0, ply0 = 0;
      const kingSq = [0, 0]; // [white, black]
      const hist = [];       // undo stack
      const pathL = [], pathH = []; // hashes along the game + search path for repetition
      let nodes = 0, deadline = 0, stop = false, styleAtk = 1, styleDef = 1, engineSide = 1;

      function hashPiece(pc, s) { const i = pc + 6; hl ^= ZL[i][s]; hh ^= ZH[i][s]; }
      function computeHash() {
        hl = 0; hh = 0;
        for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } if (bd[s]) hashPiece(bd[s], s); }
        if (side === -1) { hl ^= ZSL; hh ^= ZSH; }
        hl ^= ZCL[castle]; hh ^= ZCH[castle];
        if (ep >= 0) { hl ^= ZEL[ep & 7]; hh ^= ZEH[ep & 7]; }
      }
      function attacked(s, by) {
        // pawns
        if (by === 1) { if (!((s + 15) & 0x88) && bd[s + 15] === P) return true; if (!((s + 17) & 0x88) && bd[s + 17] === P) return true; }
        else { if (!((s - 15) & 0x88) && bd[s - 15] === -P) return true; if (!((s - 17) & 0x88) && bd[s - 17] === -P) return true; }
        for (let i = 0; i < 8; i++) { const t = s + N_OFF[i]; if (!(t & 0x88) && bd[t] === by * N) return true; }
        for (let i = 0; i < 8; i++) { const t = s + K_OFF[i]; if (!(t & 0x88) && bd[t] === by * K) return true; }
        for (let i = 0; i < 4; i++) {
          const d = B_OFF[i]; let t = s + d;
          while (!(t & 0x88)) { const pc = bd[t]; if (pc) { if (pc === by * B || pc === by * Q) return true; break; } t += d; }
        }
        for (let i = 0; i < 4; i++) {
          const d = R_OFF[i]; let t = s + d;
          while (!(t & 0x88)) { const pc = bd[t]; if (pc) { if (pc === by * R || pc === by * Q) return true; break; } t += d; }
        }
        return false;
      }
      const inCheck = () => attacked(kingSq[side === 1 ? 0 : 1], -side);
      // move: from | to<<7 | promo<<14 | flags<<17 ; flags: 1 capture, 2 ep, 4 castle, 8 double
      const mv = (f, t, pr, fl) => f | (t << 7) | (pr << 14) | (fl << 17);
      const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlags = m => (m >> 17) & 15;
      function gen(list, capsOnly) {
        const us = side;
        for (let s = 0; s < 128; s++) {
          if (s & 0x88) { s += 7; continue; }
          const pc = bd[s];
          if (!pc || (pc > 0) !== (us > 0)) continue;
          const t = pc * us;
          if (t === P) {
            const dir = us === 1 ? -16 : 16, startRow = us === 1 ? 6 : 1, promoRow = us === 1 ? 0 : 7;
            const one = s + dir;
            if (!capsOnly || (one >> 4) === promoRow) {
              if (!(one & 0x88) && !bd[one]) {
                if ((one >> 4) === promoRow) { list.push(mv(s, one, Q, 0)); if (!capsOnly) { list.push(mv(s, one, N, 0)); } }
                else {
                  list.push(mv(s, one, 0, 0));
                  const two = one + dir;
                  if ((s >> 4) === startRow && !bd[two]) list.push(mv(s, two, 0, 8));
                }
              }
            }
            for (const dc of [-1, 1]) {
              const c = one + dc;
              if (c & 0x88) continue;
              if (bd[c] && (bd[c] > 0) !== (us > 0)) {
                if ((c >> 4) === promoRow) { list.push(mv(s, c, Q, 1)); if (!capsOnly) list.push(mv(s, c, N, 1)); }
                else list.push(mv(s, c, 0, 1));
              } else if (c === ep) list.push(mv(s, c, 0, 3));
            }
          } else if (t === N || t === K) {
            const offs = t === N ? N_OFF : K_OFF;
            for (let i = 0; i < 8; i++) {
              const to = s + offs[i];
              if (to & 0x88) continue;
              const q = bd[to];
              if (!q) { if (!capsOnly) list.push(mv(s, to, 0, 0)); }
              else if ((q > 0) !== (us > 0)) list.push(mv(s, to, 0, 1));
            }
            if (t === K && !capsOnly) {
              if (us === 1 && s === 0x74) {
                if ((castle & 1) && !bd[0x75] && !bd[0x76] && bd[0x77] === R && !attacked(0x74, -1) && !attacked(0x75, -1) && !attacked(0x76, -1)) list.push(mv(s, 0x76, 0, 4));
                if ((castle & 2) && !bd[0x73] && !bd[0x72] && !bd[0x71] && bd[0x70] === R && !attacked(0x74, -1) && !attacked(0x73, -1) && !attacked(0x72, -1)) list.push(mv(s, 0x72, 0, 4));
              } else if (us === -1 && s === 0x04) {
                if ((castle & 4) && !bd[0x05] && !bd[0x06] && bd[0x07] === -R && !attacked(0x04, 1) && !attacked(0x05, 1) && !attacked(0x06, 1)) list.push(mv(s, 0x06, 0, 4));
                if ((castle & 8) && !bd[0x03] && !bd[0x02] && !bd[0x01] && bd[0x00] === -R && !attacked(0x04, 1) && !attacked(0x03, 1) && !attacked(0x02, 1)) list.push(mv(s, 0x02, 0, 4));
              }
            }
          } else {
            const offs = t === B ? B_OFF : t === R ? R_OFF : K_OFF;
            for (let i = 0; i < offs.length; i++) {
              const d = offs[i]; let to = s + d;
              while (!(to & 0x88)) {
                const q = bd[to];
                if (!q) { if (!capsOnly) list.push(mv(s, to, 0, 0)); }
                else { if ((q > 0) !== (us > 0)) list.push(mv(s, to, 0, 1)); break; }
                to += d;
              }
            }
          }
        }
        return list;
      }
      function make(m) {
        const f = mFrom(m), t = mTo(m), pr = mPromo(m), fl = mFlags(m);
        const pc = bd[f], cap = bd[t];
        hist.push(m, cap, castle, ep, hl, hh, hl === hl ? 0 : 0);
        // remove old castle / ep from hash
        hl ^= ZCL[castle]; hh ^= ZCH[castle];
        if (ep >= 0) { hl ^= ZEL[ep & 7]; hh ^= ZEH[ep & 7]; }
        hashPiece(pc, f);
        if (cap) hashPiece(cap, t);
        const placed = pr ? side * pr : pc;
        bd[t] = placed; bd[f] = 0; hashPiece(placed, t);
        if (fl & 2) { const cs = t + (side === 1 ? 16 : -16); hashPiece(bd[cs], cs); bd[cs] = 0; }
        if (fl & 4) {
          let rf, rt;
          if (t === 0x76) { rf = 0x77; rt = 0x75; } else if (t === 0x72) { rf = 0x70; rt = 0x73; } else if (t === 0x06) { rf = 0x07; rt = 0x05; } else { rf = 0x00; rt = 0x03; }
          hashPiece(bd[rf], rf); bd[rt] = bd[rf]; bd[rf] = 0; hashPiece(bd[rt], rt);
        }
        if (pc === K) kingSq[0] = t; else if (pc === -K) kingSq[1] = t;
        castle &= CASTLE_MASK[f] & CASTLE_MASK[t];
        ep = (fl & 8) ? f + (side === 1 ? -16 : 16) : -1;
        hl ^= ZCL[castle]; hh ^= ZCH[castle];
        if (ep >= 0) { hl ^= ZEL[ep & 7]; hh ^= ZEH[ep & 7]; }
        side = -side; hl ^= ZSL; hh ^= ZSH;
        pathL.push(hl); pathH.push(hh);
      }
      function unmake() {
        pathL.pop(); pathH.pop();
        hist.pop();
        const ohh = hist.pop(), ohl = hist.pop(), oep = hist.pop(), oc = hist.pop(), cap = hist.pop(), m = hist.pop();
        side = -side;
        const f = mFrom(m), t = mTo(m), pr = mPromo(m), fl = mFlags(m);
        const moved = pr ? side * P : bd[t];
        bd[f] = moved; bd[t] = cap;
        if (fl & 2) { const cs = t + (side === 1 ? 16 : -16); bd[cs] = -side * P; }
        if (fl & 4) {
          let rf, rt;
          if (t === 0x76) { rf = 0x77; rt = 0x75; } else if (t === 0x72) { rf = 0x70; rt = 0x73; } else if (t === 0x06) { rf = 0x07; rt = 0x05; } else { rf = 0x00; rt = 0x03; }
          bd[rf] = bd[rt]; bd[rt] = 0;
        }
        if (moved === K) kingSq[0] = f; else if (moved === -K) kingSq[1] = f;
        castle = oc; ep = oep; hl = ohl; hh = ohh;
      }
      function makeNull() {
        hist.push(0, 0, castle, ep, hl, hh, 0);
        if (ep >= 0) { hl ^= ZEL[ep & 7]; hh ^= ZEH[ep & 7]; }
        ep = -1; side = -side; hl ^= ZSL; hh ^= ZSH;
        pathL.push(hl); pathH.push(hh);
      }
      function unmakeNull() {
        pathL.pop(); pathH.pop();
        hist.pop(); const ohh = hist.pop(), ohl = hist.pop(), oep = hist.pop(), oc = hist.pop(); hist.pop(); hist.pop();
        side = -side; ep = oep; castle = oc; hl = ohl; hh = ohh;
      }

      /* ---------- evaluation (from the side to move) ---------- */
      const pawnFiles = [new Int8Array(10), new Int8Array(10)];
      const pawnMinRow = [new Int8Array(10), new Int8Array(10)], pawnMaxRow = [new Int8Array(10), new Int8Array(10)];
      function evaluate() {
        let mg = 0, eg = 0, phase = 0;
        const pf = pawnFiles; pf[0].fill(0); pf[1].fill(0);
        pawnMinRow[0].fill(9); pawnMinRow[1].fill(9); pawnMaxRow[0].fill(-1); pawnMaxRow[1].fill(-1);
        const bishops = [0, 0], mat = [0, 0];
        const pieces = [];
        for (let s = 0; s < 128; s++) {
          if (s & 0x88) { s += 7; continue; }
          const pc = bd[s]; if (!pc) continue;
          const ci = pc > 0 ? 0 : 1, t = pc > 0 ? pc : -pc, sg = pc > 0 ? 1 : -1, x = sq64(s);
          mg += sg * PSQ_MG[ci][t][x]; eg += sg * PSQ_EG[ci][t][x];
          phase += PHASE[t];
          if (t !== K) mat[ci] += MG[t];
          if (t === P) { const f = (s & 7) + 1, r = s >> 4; pf[ci][f]++; if (r < pawnMinRow[ci][f]) pawnMinRow[ci][f] = r; if (r > pawnMaxRow[ci][f]) pawnMaxRow[ci][f] = r; }
          else if (t !== K) { pieces.push(s); if (t === B) bishops[ci]++; }
        }
        if (bishops[0] >= 2) { mg += 30; eg += 45; }
        if (bishops[1] >= 2) { mg -= 30; eg -= 45; }
        // pawn structure
        for (let s = 0; s < 128; s++) {
          if (s & 0x88) { s += 7; continue; }
          const pc = bd[s]; if (pc !== P && pc !== -P) continue;
          const ci = pc > 0 ? 0 : 1, oi = 1 - ci, sg = pc > 0 ? 1 : -1, f = (s & 7) + 1, r = s >> 4;
          if (pf[ci][f] > 1) { mg -= sg * 10; eg -= sg * 18; }
          if (!pf[ci][f - 1] && !pf[ci][f + 1]) { mg -= sg * 12; eg -= sg * 14; }
          // passed: no enemy pawn ahead on this or adjacent files
          let passed = true;
          for (let df = -1; df <= 1 && passed; df++) {
            const ff = f + df;
            if (!pf[oi][ff]) continue;
            if (ci === 0 ? pawnMinRow[oi][ff] < r : pawnMaxRow[oi][ff] > r) passed = false;
          }
          if (passed) {
            const adv = ci === 0 ? 6 - r : r - 1; // 0..5
            const bonusMg = [0, 5, 10, 18, 30, 50][adv] || 0, bonusEg = [0, 10, 20, 38, 65, 105][adv] || 0;
            const front = s + (ci === 0 ? -16 : 16);
            const blocked = !(front & 0x88) && bd[front] !== 0;
            mg += sg * (blocked ? bonusMg >> 1 : bonusMg); eg += sg * (blocked ? bonusEg >> 1 : bonusEg);
          }
        }
        // pieces: mobility, rooks on files, king tropism
        const wk = kingSq[0], bk = kingSq[1];
        let tropW = 0, tropB = 0; // pressure on black king by white pieces, and on white king by black pieces
        for (const s of pieces) {
          const pc = bd[s], ci = pc > 0 ? 0 : 1, t = pc > 0 ? pc : -pc, sg = pc > 0 ? 1 : -1;
          let mob = 0;
          if (t === N) { for (let i = 0; i < 8; i++) { const to = s + N_OFF[i]; if (!(to & 0x88) && (bd[to] * sg <= 0)) mob++; } mg += sg * (mob - 4) * 4; eg += sg * (mob - 4) * 4; }
          else {
            const offs = t === B ? B_OFF : t === R ? R_OFF : K_OFF;
            for (let i = 0; i < offs.length; i++) { const d = offs[i]; let to = s + d; while (!(to & 0x88)) { if (bd[to]) { if (bd[to] * sg < 0) mob++; break; } mob++; to += d; } }
            if (t === B) { mg += sg * (mob - 6) * 5; eg += sg * (mob - 6) * 5; }
            else if (t === R) {
              mg += sg * (mob - 7) * 2; eg += sg * (mob - 7) * 4;
              const f = (s & 7) + 1;
              if (!pf[ci][f]) { if (!pf[1 - ci][f]) { mg += sg * 22; eg += sg * 10; } else { mg += sg * 10; eg += sg * 5; } }
              if ((ci === 0 && (s >> 4) === 1) || (ci === 1 && (s >> 4) === 6)) { mg += sg * 12; eg += sg * 20; }
            } else { mg += sg * (mob - 14) * 1; eg += sg * (mob - 14) * 2; }
          }
          const ek = ci === 0 ? bk : wk;
          const dist = Math.max(Math.abs((s >> 4) - (ek >> 4)), Math.abs((s & 7) - (ek & 7)));
          const w = t === Q ? 5 : t === R ? 3 : t === N ? 3 : 2;
          const tv = Math.max(0, 7 - dist) * w;
          if (ci === 0) tropW += tv; else tropB += tv;
        }
        // king shelter (middlegame)
        const shelter = (ks, ci) => {
          const dir = ci === 0 ? -16 : 16, own = ci === 0 ? P : -P; let sc = 0;
          for (const dc of [-1, 0, 1]) {
            const a = ks + dir + dc, b2 = a + dir;
            if (!(a & 0x88) && bd[a] === own) sc += 14; else if (!(b2 & 0x88) && bd[b2] === own) sc += 7; else sc -= 8;
          }
          return sc;
        };
        const engineIsWhite = engineSide === 1;
        const wAtk = engineIsWhite ? styleAtk : styleDef, bAtk = engineIsWhite ? styleDef : styleAtk;
        mg += shelter(wk, 0) - shelter(bk, 1);
        mg += Math.round(tropW * wAtk) - Math.round(tropB * bAtk);
        // mop-up: when one side is clearly winning in the endgame, drive the enemy king to the edge
        let mop = 0;
        const diff = mat[0] - mat[1];
        if (phase <= 10 && Math.abs(diff) >= 300) {
          const winK = diff > 0 ? wk : bk, loseK = diff > 0 ? bk : wk;
          const lr = loseK >> 4, lc = loseK & 7;
          const centre = Math.max(3 - lr, lr - 4) + Math.max(3 - lc, lc - 4);
          const kd = Math.abs((winK >> 4) - lr) + Math.abs((winK & 7) - lc);
          mop = (centre * 12 + (14 - kd) * 5) * (diff > 0 ? 1 : -1);
        }
        const ph = Math.min(24, phase);
        let score = Math.round((mg * ph + eg * (24 - ph)) / 24) + mop;
        // drawish: no pawns and only a minor piece up
        if (!pf[0].some(x => x) && !pf[1].some(x => x) && Math.abs(diff) < 400) score = score >> 2;
        return (score + 10 * side) * side; // tempo, then flip to side to move
      }

      /* ---------- search ---------- */
      const TT_BITS = 19, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
      const ttKey = new Int32Array(TT_SIZE), ttLock = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int32Array(TT_SIZE);
      const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
      const MATE = 30000, INF = 32000;
      const killers = Array.from({ length: 128 }, () => [0, 0]);
      const histTab = new Int32Array(2 * 128 * 128);
      let rootBonus = null, gameKeys = new Set();
      function ttProbe() { const i = hl & TT_MASK; return (ttKey[i] === (hl | 0) && ttLock[i] === (hh | 0)) ? i : -1; }
      function ttStore(depth, flag, score, move, ply) {
        const i = hl & TT_MASK;
        if (ttKey[i] === (hl | 0) && ttDepth[i] > depth && flag !== 0) return;
        if (score > MATE - 200) score += ply; else if (score < -MATE + 200) score -= ply;
        ttKey[i] = hl | 0; ttLock[i] = hh | 0; ttDepth[i] = depth; ttFlag[i] = flag; ttScore[i] = score; ttMove[i] = move;
      }
      const VICTIM = [0, 100, 300, 320, 500, 900, 2000];
      function orderMoves(list, ttm, ply) {
        const sc = new Int32Array(list.length);
        const k = killers[ply] || [0, 0], hi = side === 1 ? 0 : 1;
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          if (m === ttm) { sc[i] = 1 << 30; continue; }
          const fl = mFlags(m);
          if (fl & 1) { const v = (fl & 2) ? P : Math.abs(bd[mTo(m)]); sc[i] = 1e7 + VICTIM[v] * 10 - Math.abs(bd[mFrom(m)]); }
          else if (mPromo(m)) sc[i] = 9e6 + mPromo(m);
          else if (m === k[0]) sc[i] = 8e6;
          else if (m === k[1]) sc[i] = 7e6;
          else sc[i] = histTab[hi * 16384 + mFrom(m) * 128 + mTo(m)];
        }
        // insertion sort by score, descending
        for (let i = 1; i < list.length; i++) {
          const m = list[i], s = sc[i]; let j = i - 1;
          while (j >= 0 && sc[j] < s) { list[j + 1] = list[j]; sc[j + 1] = sc[j]; j--; }
          list[j + 1] = m; sc[j + 1] = s;
        }
        return list;
      }
      function isRepetition() {
        const L = hl | 0, H = hh | 0;
        const n = pathL.length;
        for (let i = n - 3; i >= 0 && i >= n - 100; i -= 2) if ((pathL[i] | 0) === L && (pathH[i] | 0) === H) return true;
        return gameKeys.has(L + ':' + H) && n > 0;
      }
      function hasNonPawn() { for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = bd[s] * side; if (p > 1 && p < 6) return true; } return false; }
      function qsearch(alpha, beta, ply) {
        if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
        if (stop) return 0;
        const stand = evaluate();
        if (ply > 60) return stand;
        if (stand >= beta) return stand;
        if (stand + 1000 < alpha) return alpha; // hopeless even after winning a queen
        if (stand > alpha) alpha = stand;
        const list = orderMoves(gen([], true), 0, ply);
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          if (!mPromo(m)) { const v = (mFlags(m) & 2) ? 100 : VICTIM[Math.abs(bd[mTo(m)])]; if (stand + v + 180 < alpha) continue; }
          make(m);
          if (attacked(kingSq[side === 1 ? 1 : 0], side)) { unmake(); continue; }
          const sc = -qsearch(-beta, -alpha, ply + 1);
          unmake();
          if (stop) return 0;
          if (sc >= beta) return sc;
          if (sc > alpha) alpha = sc;
        }
        return alpha;
      }
      function negamax(depth, alpha, beta, ply, allowNull) {
        if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
        if (stop) return 0;
        if (ply > 0 && isRepetition()) return 0;
        const check = inCheck();
        if (check) depth++;
        if (depth <= 0) return qsearch(alpha, beta, ply);
        const pv = beta - alpha > 1;
        let ttm = 0;
        const ti = ttProbe();
        if (ti >= 0) {
          ttm = ttMove[ti];
          if (ply > 0 && ttDepth[ti] >= depth && !pv) {
            let s = ttScore[ti];
            if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
            const f = ttFlag[ti];
            if (f === 0 || (f === 1 && s >= beta) || (f === 2 && s <= alpha)) return s;
          }
        }
        if (!check && !pv && allowNull && depth >= 3 && ply > 0 && hasNonPawn()) {
          const se = evaluate();
          if (se >= beta) {
            makeNull();
            const s = -negamax(depth - 1 - (depth > 6 ? 3 : 2), -beta, -beta + 1, ply + 1, false);
            unmakeNull();
            if (stop) return 0;
            if (s >= beta) return beta;
          }
        }
        // reverse futility at shallow depth
        if (!check && !pv && depth <= 2 && ply > 0) { const se = evaluate(); if (se - 120 * depth >= beta) return se; }
        const list = orderMoves(gen([], false), ttm, ply);
        let legal = 0, best = -INF, bestMove = 0, flag = 2;
        const hi = side === 1 ? 0 : 1;
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          make(m);
          if (attacked(kingSq[side === 1 ? 1 : 0], side)) { unmake(); continue; }
          legal++;
          const quiet = !(mFlags(m) & 1) && !mPromo(m);
          const givesCheck = attacked(kingSq[side === 1 ? 0 : 1], -side);
          // a small random bonus at the root gives the bots some variety; shift the window so scores stay exact
          const bonus = ply === 0 && rootBonus ? (rootBonus.get(m) || 0) : 0;
          const a = alpha - bonus, b = beta - bonus;
          let sc;
          if (legal === 1) sc = -negamax(depth - 1, -b, -a, ply + 1, true);
          else {
            let red = 0;
            if (depth >= 3 && legal > 3 && quiet && !check && !givesCheck) red = legal > 10 ? 2 : 1;
            sc = -negamax(depth - 1 - red, -a - 1, -a, ply + 1, true);
            if (sc > a && red) sc = -negamax(depth - 1, -a - 1, -a, ply + 1, true);
            if (sc > a && sc < b) sc = -negamax(depth - 1, -b, -a, ply + 1, true);
          }
          unmake();
          if (stop) return 0;
          sc += bonus;
          if (sc > best) {
            best = sc; bestMove = m;
            if (sc > alpha) {
              alpha = sc; flag = 0;
              if (ply === 0) rootBest = m;
              if (sc >= beta) {
                flag = 1;
                if (quiet) {
                  const k = killers[ply]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
                  histTab[hi * 16384 + mFrom(m) * 128 + mTo(m)] += depth * depth;
                }
                break;
              }
            }
          }
        }
        if (!legal) return check ? -MATE + ply : 0;
        ttStore(depth, flag === 0 && best < beta ? 0 : flag, best, bestMove, ply);
        return best;
      }
      let rootBest = 0;
      function setup(state) {
        bd.fill(0);
        const map = { P, N, B, R, Q, K };
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const p = state.board[r][c]; if (!p) continue;
          const v = (p[0] === 'w' ? 1 : -1) * map[p[1]];
          const s = r * 16 + c; bd[s] = v;
          if (v === K) kingSq[0] = s; else if (v === -K) kingSq[1] = s;
        }
        side = state.turn === 'w' ? 1 : -1;
        const cr = state.castling || {};
        castle = (cr.wK ? 1 : 0) | (cr.wQ ? 2 : 0) | (cr.bK ? 4 : 0) | (cr.bQ ? 8 : 0);
        ep = state.ep ? state.ep[0] * 16 + state.ep[1] : -1;
        hist.length = 0; pathL.length = 0; pathH.length = 0;
        computeHash();
        gameKeys = new Set(state.seen || []);
      }
      // hash key for a past position (used for repetition across the real game)
      function keyOf(h) {
        const save = { bd: bd.slice(), side, castle, ep, k0: kingSq[0], k1: kingSq[1] };
        setup({ board: h.board, turn: h.turn, castling: h.castling || {}, ep: h.ep || null });
        const k = (hl | 0) + ':' + (hh | 0);
        bd.set(save.bd); side = save.side; castle = save.castle; ep = save.ep; kingSq[0] = save.k0; kingSq[1] = save.k1;
        return k;
      }
      function legalRootMoves() {
        const out = [];
        for (const m of gen([], false)) { make(m); const ok = !attacked(kingSq[side === 1 ? 1 : 0], side); unmake(); if (ok) out.push(m); }
        return out;
      }
      function toResult(m, extra) { return { from: [mFrom(m) >> 4, mFrom(m) & 7], to: [mTo(m) >> 4, mTo(m) & 7], promo: mPromo(m), ...extra }; }
      function search(state, o) {
        o = o || {};
        // repetition keys from the real game (positions with the same side to move); castling/ep ignored
        const seen = (state.history || []).map(keyOf);
        setup({ ...state, seen: [] });
        gameKeys = new Set(seen);
        engineSide = side;
        styleAtk = o.attack || 1; styleDef = o.defense || 1;
        nodes = 0; stop = false;
        const start = Date.now();
        deadline = start + (o.time || 1000);
        killers.forEach(k => { k[0] = 0; k[1] = 0; });
        for (let i = 0; i < histTab.length; i++) histTab[i] >>= 2;
        const moves = legalRootMoves();
        if (!moves.length) return null;
        if (moves.length === 1) return toResult(moves[0], { depth: 0, score: 0, nodes });
        // weaker bots: score every move, then pick with human-like noise
        if (o.multi) {
          const scored = [];
          const d = o.depth || 1;
          deadline = start + (o.time || 800);
          for (const m of moves) {
            make(m);
            const sc = -negamax(d - 1, -INF, INF, 1, true);
            unmake();
            if (stop) break;
            scored.push({ m, sc });
          }
          if (!scored.length) return toResult(moves[Math.floor(Math.random() * moves.length)], { depth: 0 });
          scored.sort((a, b) => b.sc - a.sc);
          const bestSc = scored[0].sc;
          // never walk into a mate it can see unless every move does
          const sane = scored.filter(x => x.sc > -MATE + 200);
          const pool = sane.length ? sane : scored;
          if (bestSc > MATE - 200 && Math.random() > (o.missMate || 0)) return toResult(scored[0].m, { depth: d, score: bestSc, nodes });
          if (Math.random() < (o.blunder || 0)) {
            const cands = pool.slice(0, Math.max(2, Math.ceil(pool.length * (o.blunderRange || 0.5))));
            return toResult(cands[Math.floor(Math.random() * cands.length)].m, { depth: d, score: bestSc, nodes, blunder: true });
          }
          let pick = pool[0], pickSc = -Infinity;
          for (const x of pool) { const s = x.sc + (Math.random() * 2 - 1) * (o.noise || 0); if (s > pickSc) { pickSc = s; pick = x; } }
          return toResult(pick.m, { depth: d, score: pick.sc, nodes });
        }
        // stronger bots: iterative deepening with a time budget
        rootBonus = null;
        if (o.rootNoise) { rootBonus = new Map(); for (const m of moves) rootBonus.set(m, Math.round(Math.random() * o.rootNoise)); }
        let best = moves[0], bestScore = 0, depthDone = 0;
        const maxDepth = o.maxDepth || 64;
        for (let d = 1; d <= maxDepth; d++) {
          rootBest = 0;
          let sc;
          if (d >= 4) {
            let a = bestScore - 40, b = bestScore + 40;
            sc = negamax(d, a, b, 0, true);
            if (!stop && (sc <= a || sc >= b)) { rootBest = 0; sc = negamax(d, -INF, INF, 0, true); }
          } else sc = negamax(d, -INF, INF, 0, true);
          if (stop) { if (rootBest && d > 1) best = rootBest; break; }
          if (rootBest) best = rootBest;
          bestScore = sc; depthDone = d;
          if (Math.abs(sc) > MATE - 200 && d >= 3) break;      // found a forced mate
          if (Date.now() - start > (o.time || 1000) * 0.5) break; // the next depth would not finish
        }
        rootBonus = null;
        return toResult(best, { depth: depthDone, score: bestScore, nodes, ms: Date.now() - start });
      }
      function legal(state) { setup({ ...state, seen: [] }); const ms = legalRootMoves(); const chk = inCheck(); return { moves: ms.map(m => toResult(m, {})), check: chk }; }
      return { search, legal };
    }

    const BOT_SETTINGS = {
      1: { multi: true, depth: 1, noise: 400, blunder: 0.45, blunderRange: 1, missMate: 0.6, time: 300 },
      2: { multi: true, depth: 2, noise: 110, blunder: 0.14, blunderRange: 0.5, missMate: 0.25, time: 500 },
      3: { multi: true, depth: 3, noise: 40, blunder: 0.05, blunderRange: 0.3, missMate: 0.05, time: 900 },
      4: { time: 700, maxDepth: 6, attack: 1.8, rootNoise: 14 },
      5: { time: 1300, maxDepth: 10, defense: 1.6, rootNoise: 6 },
      6: { time: 2600, maxDepth: 64 }
    };
    let engineWorker = null, engineReq = 0, engineInline = null;
    function getEngineWorker() {
      if (engineWorker !== null) return engineWorker;
      try {
        const src = 'const E=(' + NexusEngineFactory.toString() + ')();onmessage=e=>{let r=null;try{r=E.search(e.data.state,e.data.opts)}catch(err){r={error:String(err)}}postMessage({id:e.data.id,r})};';
        engineWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      } catch (e) { engineWorker = false; }
      return engineWorker;
    }
    function engineThink(state, opts) {
      return new Promise(resolve => {
        const w = getEngineWorker();
        if (!w) {
          engineInline = engineInline || NexusEngineFactory();
          setTimeout(() => resolve(engineInline.search(state, opts)), 0);
          return;
        }
        const id = ++engineReq;
        const onMsg = e => { if (e.data.id !== id) return; w.removeEventListener('message', onMsg); resolve(e.data.r); };
        w.addEventListener('message', onMsg);
        w.postMessage({ id, state, opts });
      });
    }
