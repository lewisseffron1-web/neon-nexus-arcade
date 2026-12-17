
    /* =========================================================
       3. CHESS ENGINE, BOTS, PUZZLES, PREMOVES & PLANNING ARROWS
    ========================================================= */
    const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
    const VS15 = '︎';
    const PIECE_VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };
    const FILES = 'abcdefgh';

    let board = [];
    let turn = 'w';
    let selectedSq = null;
    let legalMovesForSelected = [];   // legal moves (move mode) or {from,to} targets (premove mode)
    let selectionMode = null;         // 'move' | 'premove'
    let moveHistory = [];
    let lastMove = null;
    let flippedBoard = false;
    let showBoardCoordinates = true;
    let showLegalMoveHints = true;
    let premovesEnabled = true;
    let chessMode = 'local';          // 'local' | 'bot' | 'puzzle' | 'lan'
    let castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
    let enPassantTarget = null;
    let gameOver = false;
    let gameResultShown = false;
    let premoves = [];                // [{from:[r,c], to:[r,c]}]
    let annotations = { arrows: [], circles: [] };
    let replayingHistory = false;
    let botThinking = false;
    let botColor = 'b';
    let botTimer = null;

    const BOTS = [
      { lvl: 1, name: 'Rookie Pawn', face: '🐣', desc: 'Just learning, often misses things', elo: 400 },
      { lvl: 2, name: 'Club Tactician', face: '🧢', desc: 'Spots captures, still blunders', elo: 900 },
      { lvl: 3, name: 'Positional Strategist', face: '🧠', desc: 'Sees 3 moves ahead, rarely slips', elo: 1300 },
      { lvl: 4, name: 'Aggressive Gambit', face: '🔥', desc: 'Throws everything at your king', elo: 1700 },
      { lvl: 5, name: 'Iron Defender', face: '🛡️', desc: 'Deep, careful and hard to break', elo: 2000 },
      { lvl: 6, name: 'Grandmaster Engine', face: '👑', desc: 'Full-strength search, ruthless mates', elo: 2300 }
    ];

    const DAILY_PUZZLES = [
      { title: 'Back Rank Mate', desc: 'White to move. The king is trapped behind its own pawns.', hint: 'Your rook wants the 8th rank.', fen: '6k1/5ppp/8/8/8/8/6PP/3R2K1' },
      { title: 'Smothered Mate', desc: 'White to move. The king is boxed in by its own army.', hint: 'Knights jump. f7 is the square.', fen: '6rk/6pp/8/4N3/8/8/6PP/6K1' },
      { title: "Scholar's Mate", desc: 'White to move. f7 is only defended by the king.', hint: 'Queen takes on f7, with the bishop behind it.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR' },
      { title: 'Queen & King', desc: 'White to move. Use your king as a helper.', hint: 'The long diagonal is not the answer: think about the back rank.', fen: 'k7/8/1K6/8/8/8/8/7Q' },
      { title: 'Rook Roller', desc: 'White to move. Two rooks working together.', hint: 'One rook holds the 7th rank, the other checks.', fen: '7k/R7/8/8/8/8/8/1R4K1' },
      { title: 'Arabian Mate', desc: 'White to move. Rook and knight, an ancient pattern.', hint: 'The knight on f6 protects h7.', fen: '7k/1R6/5N2/8/8/8/8/6K1' },
      { title: 'Corridor Capture', desc: 'White to move. Remove the only defender.', hint: 'Capture on c8.', fen: '2r3k1/5ppp/8/8/8/8/5PPP/2Q3K1' },
      { title: "Greco's Battery", desc: 'White to move. The bishop is aiming at h7.', hint: 'Queen to h7, protected by the bishop.', fen: '5rk1/5pp1/8/7Q/8/3B4/5PPP/6K1' },
      { title: 'Rook mate #1', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '6k1/3R1ppp/7b/8/8/3Q4/5PPP/6K1' },
      { title: 'Rook mate #2', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '3qkbN1/3ppR2/6N1/8/8/8/5PPP/6K1' },
      { title: 'Rook mate #3', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '6k1/5ppp/8/8/1RB3Bp/8/5PPP/6K1' },
      { title: 'Rook mate #4', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '7k/6pp/2B5/6n1/8/5R2/1B3PPP/6K1' },
      { title: 'Rook mate #5', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '8/R7/4k3/2Bp1p2/3B1p2/8/5PPP/6K1' },
      { title: 'Queen mate #6', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '2k5/ppp5/6Q1/8/8/8/3N1PPP/6K1' },
      { title: 'Rook mate #7', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '7k/6pp/8/8/7R/R7/5PPP/6K1' },
      { title: 'Rook mate #8', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '6kB/5p1p/2R3p1/8/8/8/5PPP/6K1' },
      { title: 'Queen mate #9', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '2k5/ppp5/1rQ5/8/8/8/5PPP/6K1' },
      { title: 'Queen mate #10', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '7k/1N4pp/8/8/p7/8/2Q2PPP/6K1' },
      { title: 'Knight mate #11', desc: 'White to move. Find the checkmate in one.', hint: 'A knight jump does it.', fen: '5Nrk/6pp/3N4/8/6R1/8/5PPP/6K1' },
      { title: 'Queen mate #12', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '2k5/ppp4B/8/b7/8/8/4QPPP/6K1' },
      { title: 'Bishop mate #13', desc: 'White to move. Find the checkmate in one.', hint: 'A bishop on a long diagonal.', fen: '3qkb2/3pp3/8/8/6B1/4Q3/5PPP/6K1' },
      { title: 'Rook mate #14', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '7k/1R4pp/8/7R/8/8/5PPP/6K1' },
      { title: 'Queen mate #15', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '6k1/5ppp/8/7P/8/8/Q4PPP/6K1' },
      { title: 'Queen mate #16', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '6k1/5ppp/8/8/7Q/6N1/5PPP/6K1' },
      { title: 'Queen mate #17', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '3qkb2/3pp2N/8/8/8/8/2Q2PPP/6K1' },
      { title: 'Rook mate #18', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '6k1/R4ppp/8/8/r7/2R5/5PPP/6K1' },
      { title: 'Queen mate #19', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '6k1/5ppp/8/8/8/5QN1/5PPP/6K1' },
      { title: 'Queen mate #20', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '2k5/ppp5/2R5/4Q3/5b2/8/5PPP/6K1' },
      { title: 'Rook mate #21', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '7k/6pp/8/1R2N3/3p4/8/5PPP/6K1' },
      { title: 'Rook mate #22', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '1N4k1/5ppp/8/2R2N2/8/8/5PPP/6K1' },
      { title: 'Queen mate #23', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '6k1/5ppp/6P1/8/8/8/Q4PPP/6K1' },
      { title: 'Knight mate #24', desc: 'White to move. Find the checkmate in one.', hint: 'A knight jump does it.', fen: '6rk/6pp/8/4N3/7r/6R1/5PPP/6K1' },
      { title: 'Bishop mate #25', desc: 'White to move. Find the checkmate in one.', hint: 'A bishop on a long diagonal.', fen: '3qkb2/1R1pp3/4B3/8/3n4/5B2/5PPP/6K1' },
      { title: 'Rook mate #26', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '7k/6pp/8/7R/1R6/8/5PPP/6K1' },
      { title: 'Knight mate #27', desc: 'White to move. Find the checkmate in one.', hint: 'A knight jump does it.', fen: '6rk/6pp/8/4N3/1B6/8/5PPP/6K1' },
      { title: 'Queen mate #28', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '3qkb2/3pp3/8/1b6/8/5Q2/1R3PPP/6K1' },
      { title: 'Bishop mate #29', desc: 'White to move. Find the checkmate in one.', hint: 'A bishop on a long diagonal.', fen: '3qkb2/3pp3/8/4B3/5R2/1B6/5PPP/6K1' },
      { title: 'Rook mate #30', desc: 'White to move. Find the checkmate in one.', hint: 'A rook delivers the mate.', fen: '6k1/1R3ppp/8/8/8/6R1/5PPP/6K1' },
      { title: 'Queen mate #31', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '6k1/5ppp/8/8/8/Q7/5PPP/6K1' },
      { title: 'Queen mate #32', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '3qkb1Q/3pp3/8/8/1p6/8/5PPP/6K1' },
      { title: 'Bishop mate #33', desc: 'White to move. Find the checkmate in one.', hint: 'A bishop on a long diagonal.', fen: '2Rqkb2/3pp3/8/8/8/2B5/2B2PPP/6K1' },
      { title: 'Queen mate #34', desc: 'White to move. Find the checkmate in one.', hint: 'Your queen finishes it.', fen: '3qkb2/3pp3/3Q3B/8/3r4/8/5PPP/6K1' }
    ];
    let currentPuzzleIdx = 0;
    let puzzlesSolved = 0;

    function fenToBoard(fen) {
      const rows = fen.split(' ')[0].split('/');
      return rows.map(row => {
        const out = [];
        for (const ch of row) {
          if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) out.push('');
          else out.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase());
        }
        return out;
      });
    }
    function initStandardBoard() { return fenToBoard('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'); }
    function cloneBoard(b) { return b.map(row => row.slice()); }
    function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
    const KNIGHT_D = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    const KING_D = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    const DIAG_D = [[-1,-1],[-1,1],[1,-1],[1,1]];
    const ORTHO_D = [[-1,0],[1,0],[0,-1],[0,1]];

    function getPseudoMoves(b, r, c, cr, ep) {
      const piece = b[r][c];
      if (!piece) return [];
      const color = piece[0], type = piece[1], enemy = color === 'w' ? 'b' : 'w';
      const moves = [];
      if (type === 'P') {
        const dir = color === 'w' ? -1 : 1, startRow = color === 'w' ? 6 : 1;
        if (inBounds(r + dir, c) && !b[r + dir][c]) {
          moves.push({ from: [r, c], to: [r + dir, c] });
          if (r === startRow && !b[r + 2 * dir][c]) moves.push({ from: [r, c], to: [r + 2 * dir, c], doublePawn: true });
        }
        for (const dc of [-1, 1]) {
          const nr = r + dir, nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          if (b[nr][nc] && b[nr][nc][0] === enemy) moves.push({ from: [r, c], to: [nr, nc] });
          else if (ep && ep[0] === nr && ep[1] === nc) moves.push({ from: [r, c], to: [nr, nc], enPassant: true });
        }
      } else if (type === 'N' || type === 'K') {
        for (const [dr, dc] of (type === 'N' ? KNIGHT_D : KING_D)) {
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc) && (!b[nr][nc] || b[nr][nc][0] === enemy)) moves.push({ from: [r, c], to: [nr, nc] });
        }
        if (type === 'K' && cr) {
          const home = color === 'w' ? 7 : 0;
          if (r === home && c === 4) {
            if (cr[color + 'K'] && !b[home][5] && !b[home][6] && b[home][7] === color + 'R') moves.push({ from: [home, 4], to: [home, 6], castle: 'K' });
            if (cr[color + 'Q'] && !b[home][3] && !b[home][2] && !b[home][1] && b[home][0] === color + 'R') moves.push({ from: [home, 4], to: [home, 2], castle: 'Q' });
          }
        }
      } else {
        const dirs = type === 'B' ? DIAG_D : type === 'R' ? ORTHO_D : DIAG_D.concat(ORTHO_D);
        for (const [dr, dc] of dirs) {
          let nr = r + dr, nc = c + dc;
          while (inBounds(nr, nc)) {
            if (!b[nr][nc]) moves.push({ from: [r, c], to: [nr, nc] });
            else { if (b[nr][nc][0] === enemy) moves.push({ from: [r, c], to: [nr, nc] }); break; }
            nr += dr; nc += dc;
          }
        }
      }
      return moves;
    }

    function applyMoveToBoard(b, move) {
      const nb = cloneBoard(b);
      const [fr, fc] = move.from, [tr, tc] = move.to;
      const piece = nb[fr][fc];
      nb[tr][tc] = piece; nb[fr][fc] = '';
      if (move.enPassant) nb[fr][tc] = '';
      if (move.castle === 'K') { nb[tr][5] = nb[tr][7]; nb[tr][7] = ''; }
      else if (move.castle === 'Q') { nb[tr][3] = nb[tr][0]; nb[tr][0] = ''; }
      if (piece === 'wP' && tr === 0) nb[tr][tc] = 'wQ';
      if (piece === 'bP' && tr === 7) nb[tr][tc] = 'bQ';
      return nb;
    }

    // Fast attack test: is (r,c) attacked by side `by`?
    function isSquareAttacked(b, r, c, by) {
      const pr = by === 'w' ? r + 1 : r - 1;
      if (inBounds(pr, c - 1) && b[pr][c - 1] === by + 'P') return true;
      if (inBounds(pr, c + 1) && b[pr][c + 1] === by + 'P') return true;
      for (const [dr, dc] of KNIGHT_D) { const nr = r + dr, nc = c + dc; if (inBounds(nr, nc) && b[nr][nc] === by + 'N') return true; }
      for (const [dr, dc] of KING_D) { const nr = r + dr, nc = c + dc; if (inBounds(nr, nc) && b[nr][nc] === by + 'K') return true; }
      for (const [dr, dc] of ORTHO_D) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) { const p = b[nr][nc]; if (p) { if (p === by + 'R' || p === by + 'Q') return true; break; } nr += dr; nc += dc; }
      }
      for (const [dr, dc] of DIAG_D) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) { const p = b[nr][nc]; if (p) { if (p === by + 'B' || p === by + 'Q') return true; break; } nr += dr; nc += dc; }
      }
      return false;
    }
    function findKing(b, color) {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === color + 'K') return [r, c];
      return null;
    }
    function isKingInCheck(b, color) {
      const k = findKing(b, color);
      if (!k) return true;
      return isSquareAttacked(b, k[0], k[1], color === 'w' ? 'b' : 'w');
    }
    function getLegalMovesForPiece(b, r, c, cr, ep) {
      const piece = b[r][c];
      if (!piece) return [];
      const color = piece[0], enemy = color === 'w' ? 'b' : 'w';
      return getPseudoMoves(b, r, c, cr, ep).filter(m => {
        if (m.castle) {
          if (isSquareAttacked(b, r, c, enemy)) return false;
          if (isSquareAttacked(b, r, m.castle === 'K' ? 5 : 3, enemy)) return false;
        }
        return !isKingInCheck(applyMoveToBoard(b, m), color);
      });
    }
    function getAllLegalMoves(b, color, cr, ep) {
      let all = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        if (b[r][c] && b[r][c][0] === color) all = all.concat(getLegalMovesForPiece(b, r, c, cr, ep));
      }
      return all;
    }
    function nextRights(cr, piece, move) {
      const n = { ...cr };
      const [fr, fc] = move.from, [tr, tc] = move.to;
      if (piece === 'wK') { n.wK = false; n.wQ = false; }
      if (piece === 'bK') { n.bK = false; n.bQ = false; }
      for (const [r, c] of [[fr, fc], [tr, tc]]) {
        if (r === 7 && c === 0) n.wQ = false;
        if (r === 7 && c === 7) n.wK = false;
        if (r === 0 && c === 0) n.bQ = false;
        if (r === 0 && c === 7) n.bK = false;
      }
      return n;
    }
    function sqName(r, c) { return FILES[c] + (8 - r); }

    function moveToSAN(b, move, cr, ep) {
      const piece = b[move.from[0]][move.from[1]];
      if (!piece) return '?';
      let san;
      if (move.castle) san = move.castle === 'K' ? 'O-O' : 'O-O-O';
      else {
        const captured = !!b[move.to[0]][move.to[1]] || !!move.enPassant;
        const dest = sqName(move.to[0], move.to[1]);
        if (piece[1] === 'P') {
          san = (captured ? FILES[move.from[1]] + 'x' : '') + dest + ((move.to[0] === 0 || move.to[0] === 7) ? '=Q' : '');
        } else {
          let dis = '';
          const rivals = [];
          for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
            if ((r !== move.from[0] || c !== move.from[1]) && b[r][c] === piece &&
                getLegalMovesForPiece(b, r, c, cr, ep).some(m => m.to[0] === move.to[0] && m.to[1] === move.to[1])) rivals.push([r, c]);
          }
          if (rivals.length) {
            const sameFile = rivals.some(([, c]) => c === move.from[1]);
            const sameRank = rivals.some(([r]) => r === move.from[0]);
            if (!sameFile) dis = FILES[move.from[1]];
            else if (!sameRank) dis = String(8 - move.from[0]);
            else dis = sqName(move.from[0], move.from[1]);
          }
          san = piece[1] + dis + (captured ? 'x' : '') + dest;
        }
      }
      const nb = applyMoveToBoard(b, move);
      const opp = piece[0] === 'w' ? 'b' : 'w';
      if (isKingInCheck(nb, opp)) {
        const ncr = nextRights(cr, piece, move);
        const nep = move.doublePawn ? [(move.from[0] + move.to[0]) / 2, move.from[1]] : null;
        san += getAllLegalMoves(nb, opp, ncr, nep).length ? '+' : '#';
      }
      return san;
    }
    function toAlgebraic(move, piece, captured) { return moveToSAN(board, move, castlingRights, enPassantTarget); }

    /* ---------- player roles ---------- */
    function humanColor() {
      if (chessMode === 'bot') return botColor === 'w' ? 'b' : 'w';
      if (chessMode === 'puzzle') return 'w';
      if (chessMode === 'lan') return lanSession ? lanSession.color : null;
      return null; // local: both sides are human
    }
    function actingMode() {
      if (gameOver) return null;
      const hc = humanColor();
      if (chessMode === 'local') return 'move';
      if (!hc) return null;
      if (chessMode === 'lan' && lanMovePending) return premovesEnabled ? 'premove' : null;
      if (turn === hc && !botThinking) return 'move';
      if (turn !== hc && premovesEnabled && chessMode !== 'puzzle') return 'premove';
      return null;
    }

    /* ---------- game flow ---------- */
    function clearPremoves(silent = true) {
      if (!premoves.length) return;
      premoves = [];
      if (!silent) showToast('Premoves cleared');
    }
    function resetChessGame(broadcast = true) {
      board = initStandardBoard();
      turn = 'w';
      selectedSq = null; legalMovesForSelected = []; selectionMode = null;
      moveHistory = [];
      lastMove = null;
      castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
      enPassantTarget = null;
      gameOver = false; gameResultShown = false;
      premoves = []; annotations = { arrows: [], circles: [] };
      botThinking = false; clearTimeout(botTimer); botRequest++;
      hideBoardBanner();
      if (chessMode === 'puzzle' && broadcast) { loadPuzzle(currentPuzzleIdx); return; }
      renderChessBoard();
      updateChessUI();
      if (broadcast && lanDataChannel && lanDataChannel.readyState === 'open') {
        lanDataChannel.send(JSON.stringify({ type: 'reset' }));
      }
      if (chessMode === 'bot' && botColor === 'w') scheduleBotMove();
    }

    function setChessMode(mode) {
      if (mode !== 'lan' && lanSession) endLanSession(true, true);
      chessMode = mode;
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.id === 'cmode-' + mode));
      $('panel-bot').classList.toggle('hidden', mode !== 'bot');
      $('panel-puzzle').classList.toggle('hidden', mode !== 'puzzle');
      const white = $('white-name-input'), black = $('black-name-input');
      if (mode === 'puzzle') {
        flippedBoard = false;
        loadPuzzle(currentPuzzleIdx);
      } else if (mode === 'lan' && lanSession) {
        renderChessBoard(); updateChessUI();
      } else {
        if (mode === 'local') { white.value = store.get('gm_white_name', 'White Player'); black.value = store.get('gm_black_name', 'Black Player'); }
        if (mode === 'bot') { flippedBoard = botColor === 'w'; updateBotName(); renderBotList(); }
        if (mode === 'lan') { setChessSideTab('online'); showToast('Host a room or enter a room code to play online.'); }
        resetChessGame(false);
        if (mode === 'bot' && botColor === 'w') scheduleBotMove();
      }
      playTone(480, 'sine', 0.08);
    }

    function renderBotList() {
      const cur = +$('bot-personality').value;
      $('bot-list').innerHTML = `
        <div class="seg full" style="margin-bottom:4px">
          <button class="${botColor === 'b' ? 'active' : ''}" onclick="setBotSide('w')">Play as White</button>
          <button class="${botColor === 'w' ? 'active' : ''}" onclick="setBotSide('b')">Play as Black</button>
        </div>` + BOTS.map(b => `
        <button class="bot-opt ${b.lvl === cur ? 'active' : ''}" onclick="pickBot(${b.lvl})">
          <span class="face">${b.face}</span><span><b>${b.name}</b><small>${b.desc}</small></span><span class="elo">~${b.elo}</span>
        </button>`).join('');
    }
    function pickBot(lvl) { $('bot-personality').value = String(lvl); updateBotName(); renderBotList(); playTone(520, 'sine', 0.05); }
    function setBotSide(humanSide) {
      botColor = humanSide === 'w' ? 'b' : 'w';
      flippedBoard = humanSide === 'b';
      renderBotList(); updateBotName();
      resetChessGame(false);
      if (botColor === 'w') scheduleBotMove();
    }
    function updateBotName() {
      const white = $('white-name-input'), black = $('black-name-input');
      if (chessMode === 'bot') {
        const b = BOTS.find(x => x.lvl === +$('bot-personality').value) || BOTS[2];
        const you = store.get('gm_lan_name', 'You');
        if (botColor === 'b') { black.value = b.face + ' ' + b.name; white.value = you; }
        else { white.value = b.face + ' ' + b.name; black.value = you; }
      } else if (chessMode === 'local') {
        black.value = 'Black Player';
      }
    }

    function loadPuzzle(idx) {
      const p = DAILY_PUZZLES[idx % DAILY_PUZZLES.length];
      board = fenToBoard(p.fen);
      turn = 'w';
      selectedSq = null; legalMovesForSelected = []; selectionMode = null;
      moveHistory = []; lastMove = null;
      castlingRights = { wK: false, wQ: false, bK: false, bQ: false };
      enPassantTarget = null;
      gameOver = false; gameResultShown = false; premoves = []; annotations = { arrows: [], circles: [] };
      hideBoardBanner();
      $('puzzle-title').textContent = `Puzzle ${idx % DAILY_PUZZLES.length + 1}/${DAILY_PUZZLES.length}: ${p.title}`;
      $('puzzle-desc').textContent = p.desc;
      $('white-name-input').value = 'You (White)';
      $('black-name-input').value = 'Puzzle';
      renderChessBoard(); updateChessUI();
    }
    function loadNextPuzzle() { currentPuzzleIdx = (currentPuzzleIdx + 1) % DAILY_PUZZLES.length; loadPuzzle(currentPuzzleIdx); }
    function showPuzzleHint() { showToast('Hint: ' + DAILY_PUZZLES[currentPuzzleIdx % DAILY_PUZZLES.length].hint, 4500); }

    function executeMove(move, fromRemote = false) {
      // Online: the server checks and confirms the move before this board changes.
      if (!fromRemote && chessMode === 'lan') {
        if (!lanSession) { showToast('Host or join an online room before moving.'); return; }
        if (turn !== lanSession.color) { showToast("It is your opponent's turn."); return; }
        if (lanMovePending) return;
        lanMovePending = true;
        const wireMove = { from: [...move.from], to: [...move.to] };
        postLanAction({ type: 'move', move: wireMove })
          .then(() => { lanMovePending = false; executeMove(move, true); })
          .catch(err => {
            lanMovePending = false;
            showToast('Move was not accepted: ' + err.message);
            selectedSq = null; legalMovesForSelected = [];
            renderChessBoard();
          });
        return;
      }
      const [fr, fc] = move.from, [tr, tc] = move.to;
      const piece = board[fr][fc];
      if (!piece) return;
      const captured = board[tr][tc] || (move.enPassant ? 'x' : '');
      const notation = moveToSAN(board, move, castlingRights, enPassantTarget);

      moveHistory.push({ board: cloneBoard(board), turn, castlingRights: { ...castlingRights }, enPassantTarget, lastMove, notation, move });
      board = applyMoveToBoard(board, move);
      lastMove = move;
      castlingRights = nextRights(castlingRights, piece, move);
      enPassantTarget = move.doublePawn ? [(fr + tr) / 2, fc] : null;
      turn = turn === 'w' ? 'b' : 'w';
      selectedSq = null; legalMovesForSelected = []; selectionMode = null;

      if (!replayingHistory) {
        if (notation.endsWith('#')) playTone(880, 'sine', 0.3);
        else if (notation.endsWith('+')) playTone(700, 'square', 0.08, 0.06);
        else playTone(captured ? 320 : 540, 'triangle', 0.09);
      }

      if (chessMode === 'puzzle') {
        const oppMoves = getAllLegalMoves(board, turn, castlingRights, enPassantTarget);
        if (oppMoves.length === 0 && isKingInCheck(board, turn)) {
          puzzlesSolved++;
          store.set('gm_puzzles_solved', puzzlesSolved);
          $('puzzle-solved-count').textContent = 'Solved: ' + puzzlesSolved;
          showToast('Checkmate! Puzzle solved 🎉');
          if (typeof dailyPuzzleIndex === 'function' && currentPuzzleIdx % DAILY_PUZZLES.length === dailyPuzzleIndex()) markDaily('puzzle', 1);
        } else {
          renderChessBoard();
          showToast('Not quite. Try again, or tap Hint.');
          playTone(200, 'sawtooth', 0.12, 0.06);
          setTimeout(() => undoChessMove(true), 650);
          return;
        }
      }
      if (replayingHistory) return;
      renderChessBoard();
      updateChessUI();
      if (!gameOver && chessMode === 'bot' && turn === botColor) scheduleBotMove();
      maybeRunPremove();
    }

    function maybeRunPremove() {
      if (replayingHistory || !premoves.length || gameOver) return;
      const hc = humanColor();
      if (!hc || turn !== hc) return;
      setTimeout(runPremove, 70);
    }
    function runPremove() {
      const hc = humanColor();
      if (!premoves.length || gameOver || !hc || turn !== hc || botThinking || lanMovePending) return;
      const pm = premoves.shift();
      const piece = board[pm.from[0]][pm.from[1]];
      const legal = piece && piece[0] === hc
        ? getLegalMovesForPiece(board, pm.from[0], pm.from[1], castlingRights, enPassantTarget).find(m => m.to[0] === pm.to[0] && m.to[1] === pm.to[1])
        : null;
      if (!legal) {
        premoves = [];
        showToast('Premove ' + sqName(...pm.from) + '→' + sqName(...pm.to) + ' was illegal, so the queue was cleared');
        playTone(220, 'triangle', 0.1);
        renderChessBoard(); updateChessUI();
        return;
      }
      executeMove(legal);
    }

    /* ---------- bot ---------- */
    let botRequest = 0;
    function scheduleBotMove() {
      clearTimeout(botTimer);
      botThinking = true;
      updateChessUI();
      const req = ++botRequest;
      const level = parseInt($('bot-personality').value, 10) || 3;
      const state = {
        board: board.map(r => r.slice()), turn, castling: { ...castlingRights }, ep: enPassantTarget,
        history: moveHistory.slice(-60).map(h => ({ board: h.board, turn: h.turn, castling: h.castlingRights, ep: h.enPassantTarget }))
      };
      const t0 = performance.now();
      engineThink(state, BOT_SETTINGS[level] || BOT_SETTINGS[3]).then(res => {
        if (req !== botRequest) return; // the game changed while it was thinking
        let mv = null;
        if (res && !res.error) {
          const legal = getAllLegalMoves(board, botColor, castlingRights, enPassantTarget);
          mv = legal.find(m => m.from[0] === res.from[0] && m.from[1] === res.from[1] && m.to[0] === res.to[0] && m.to[1] === res.to[1]) || null;
        }
        if (!mv) mv = chooseBotMove(); // fallback: the old in-page search
        const wait = Math.max(0, 380 - (performance.now() - t0));
        botTimer = setTimeout(() => {
          if (req !== botRequest) return;
          botThinking = false;
          if (mv && chessMode === 'bot' && turn === botColor && !gameOver) executeMove(mv);
          else updateChessUI();
        }, wait);
      });
    }
    function makeBotMove() { if (chessMode === 'bot' && turn === botColor) scheduleBotMove(); }

    const PST = {
      P: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
      N: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
      B: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
      R: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
      Q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
      K: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
      KE: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]
    };
    let evalStyle = 0; // 0 balanced, 1 aggressive, 2 defensive
    // Score from White's point of view.
    function evaluateBoard(b) {
      let score = 0, nonPawn = 0;
      const kings = { w: null, b: null };
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p) continue;
        if (p[1] === 'K') kings[p[0]] = [r, c];
        else if (p[1] !== 'P') nonPawn += PIECE_VAL[p[1]];
      }
      const endgame = nonPawn <= 2600;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p) continue;
        const white = p[0] === 'w';
        const idx = white ? r * 8 + c : (7 - r) * 8 + c;
        const table = p[1] === 'K' ? (endgame ? PST.KE : PST.K) : PST[p[1]];
        let v = PIECE_VAL[p[1]] + table[idx];
        if (evalStyle && p[1] !== 'K') {
          const ek = kings[white ? 'b' : 'w'], ok = kings[white ? 'w' : 'b'];
          if (evalStyle === 1 && ek && p[1] !== 'P') v += (7 - Math.max(Math.abs(ek[0] - r), Math.abs(ek[1] - c))) * 6;
          if (evalStyle === 2 && ok) v += (7 - Math.max(Math.abs(ok[0] - r), Math.abs(ok[1] - c))) * 4;
        }
        score += white ? v : -v;
      }
      return score;
    }
    function orderMoves(b, moves) {
      return moves.map(m => {
        const victim = b[m.to[0]][m.to[1]];
        const attacker = b[m.from[0]][m.from[1]];
        const s = victim ? 10 * PIECE_VAL[victim[1]] - PIECE_VAL[attacker[1]] / 10 : (m.enPassant ? 900 : 0);
        return [s + (attacker[1] === 'P' && (m.to[0] === 0 || m.to[0] === 7) ? 8000 : 0), m];
      }).sort((a, b2) => b2[0] - a[0]).map(x => x[1]);
    }
    const MATE = 1e6;
    let searchNodes = 0, searchDeadline = 0;
    function quiesce(b, color, alpha, beta, depth) {
      searchNodes++;
      const stand = (color === 'w' ? 1 : -1) * evaluateBoard(b);
      if (stand >= beta) return beta;
      if (alpha < stand) alpha = stand;
      if (depth <= 0) return alpha;
      const enemy = color === 'w' ? 'b' : 'w';
      const caps = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        if (b[r][c] && b[r][c][0] === color) {
          for (const m of getPseudoMoves(b, r, c, null, null)) if (b[m.to[0]][m.to[1]]) caps.push(m);
        }
      }
      for (const m of orderMoves(b, caps)) {
        const nb = applyMoveToBoard(b, m);
        if (isKingInCheck(nb, color)) continue;
        const s = -quiesce(nb, enemy, -beta, -alpha, depth - 1);
        if (s >= beta) return beta;
        if (s > alpha) alpha = s;
      }
      return alpha;
    }
    function negamax(b, color, depth, alpha, beta, cr, ep, ply, useQ) {
      searchNodes++;
      const moves = getAllLegalMoves(b, color, cr, ep);
      if (!moves.length) return isKingInCheck(b, color) ? -MATE + ply : 0;
      if (depth <= 0) return useQ ? quiesce(b, color, alpha, beta, 4) : (color === 'w' ? 1 : -1) * evaluateBoard(b);
      const enemy = color === 'w' ? 'b' : 'w';
      let best = -Infinity;
      for (const m of orderMoves(b, moves)) {
        const piece = b[m.from[0]][m.from[1]];
        const nb = applyMoveToBoard(b, m);
        const s = -negamax(nb, enemy, depth - 1, -beta, -alpha, nextRights(cr, piece, m), m.doublePawn ? [(m.from[0] + m.to[0]) / 2, m.from[1]] : null, ply + 1, useQ);
        if (s > best) best = s;
        if (s > alpha) alpha = s;
        if (alpha >= beta) break;
        if (performance.now() > searchDeadline) break;
      }
      return best;
    }
    function chooseBotMove() {
      const color = botColor;
      const moves = getAllLegalMoves(board, color, castlingRights, enPassantTarget);
      if (!moves.length) return null;
      const level = parseInt($('bot-personality').value, 10) || 3;
      if (level === 1) {
        const caps = moves.filter(m => board[m.to[0]][m.to[1]]);
        const pool = caps.length && Math.random() < 0.35 ? caps : moves;
        return pool[Math.floor(Math.random() * pool.length)];
      }
      evalStyle = level === 4 ? 1 : level === 5 ? 2 : 0;
      const depth = level === 2 ? 1 : level === 6 ? 3 : 2;
      const noise = level === 2 ? 40 : level === 6 ? 0 : 12;
      const useQ = level >= 5;
      searchNodes = 0;
      searchDeadline = performance.now() + (level === 6 ? 2600 : 1500);
      const enemy = color === 'w' ? 'b' : 'w';
      let best = null, bestScore = -Infinity;
      for (const m of orderMoves(board, moves)) {
        const piece = board[m.from[0]][m.from[1]];
        const nb = applyMoveToBoard(board, m);
        let s = -negamax(nb, enemy, depth - 1, -Infinity, Infinity, nextRights(castlingRights, piece, m), m.doublePawn ? [(m.from[0] + m.to[0]) / 2, m.from[1]] : null, 1, useQ);
        if (level === 4 && isKingInCheck(nb, enemy)) s += 35;
        s += Math.random() * noise;
        if (s > bestScore) { bestScore = s; best = m; }
      }
      evalStyle = 0;
      return best || moves[0];
    }

    /* ---------- interaction ---------- */
    function virtualBoard() {
      if (!premoves.length) return board;
      let vb = cloneBoard(board);
      for (const pm of premoves) {
        const p = vb[pm.from[0]][pm.from[1]];
        if (!p) continue;
        vb[pm.to[0]][pm.to[1]] = p; vb[pm.from[0]][pm.from[1]] = '';
        if (p[1] === 'K' && Math.abs(pm.to[1] - pm.from[1]) === 2) {
          const row = pm.from[0];
          if (pm.to[1] === 6) { vb[row][5] = vb[row][7]; vb[row][7] = ''; } else { vb[row][3] = vb[row][0]; vb[row][0] = ''; }
        }
      }
      return vb;
    }
    // Squares a piece could reach if the position changes: used for premoves.
    function premoveTargets(vb, r, c) {
      const p = vb[r][c];
      if (!p) return [];
      const color = p[0], type = p[1], out = [];
      const add = (nr, nc) => { if (inBounds(nr, nc) && !(vb[nr][nc] && vb[nr][nc][0] === color && vb[nr][nc][1] === 'K')) out.push({ from: [r, c], to: [nr, nc] }); };
      if (type === 'P') {
        const dir = color === 'w' ? -1 : 1, start = color === 'w' ? 6 : 1;
        add(r + dir, c); add(r + dir, c - 1); add(r + dir, c + 1);
        if (r === start) add(r + 2 * dir, c);
      } else if (type === 'N') KNIGHT_D.forEach(([a, b2]) => add(r + a, c + b2));
      else if (type === 'K') {
        KING_D.forEach(([a, b2]) => add(r + a, c + b2));
        const home = color === 'w' ? 7 : 0;
        if (r === home && c === 4) { add(home, 6); add(home, 2); }
      } else {
        const dirs = type === 'B' ? DIAG_D : type === 'R' ? ORTHO_D : DIAG_D.concat(ORTHO_D);
        for (const [dr, dc] of dirs) { let nr = r + dr, nc = c + dc; while (inBounds(nr, nc)) { add(nr, nc); nr += dr; nc += dc; } }
      }
      return out;
    }

    let dragState = null, rightStart = null, dragGhost = null;
    function squareFromPoint(x, y) {
      const rect = $('board').getBoundingClientRect();
      if (x < rect.left || y < rect.top || x >= rect.right || y >= rect.bottom) return null;
      const dc = Math.floor((x - rect.left) / rect.width * 8), dr = Math.floor((y - rect.top) / rect.height * 8);
      return flippedBoard ? [7 - dr, 7 - dc] : [dr, dc];
    }
    function selectSquare(r, c, mode) {
      selectedSq = [r, c];
      selectionMode = mode;
      legalMovesForSelected = mode === 'move'
        ? getLegalMovesForPiece(board, r, c, castlingRights, enPassantTarget)
        : premoveTargets(virtualBoard(), r, c);
      playTone(400, 'sine', 0.04, 0.06);
    }
    function deselect() { selectedSq = null; legalMovesForSelected = []; selectionMode = null; }
    function commitTarget(tgt, mode) {
      if (mode === 'move') { deselect(); executeMove(tgt); return; }
      premoves.push({ from: [...tgt.from], to: [...tgt.to] });
      if (premoves.length > 6) premoves.shift();
      deselect();
      playTone(620, 'triangle', 0.05, 0.07);
      renderChessBoard(); updatePremoveStrip();
      maybeRunPremove();
    }
    function onBoardPointerDown(e) {
      const sq = squareFromPoint(e.clientX, e.clientY);
      if (!sq) return;
      const [r, c] = sq;
      if (e.button === 2) { rightStart = { sq, color: e.shiftKey ? 'red' : (e.altKey || e.ctrlKey) ? 'blue' : 'green' }; e.preventDefault(); return; }
      if (e.button !== 0) return;
      if (annotations.arrows.length || annotations.circles.length) { annotations = { arrows: [], circles: [] }; drawBoardSvg(); }
      const mode = actingMode();
      if (!mode) { if (chessMode === 'bot' && botThinking && !premovesEnabled) showToast('The bot is thinking…'); return; }
      if (selectedSq && selectionMode === mode) {
        const tgt = legalMovesForSelected.find(m => m.to[0] === r && m.to[1] === c);
        if (tgt) { commitTarget(tgt, mode); return; }
      }
      const disp = mode === 'premove' ? virtualBoard() : board;
      const actor = mode === 'premove' ? humanColor() : turn;
      const p = disp[r][c];
      if (p && p[0] === actor) {
        const wasSelected = selectedSq && selectedSq[0] === r && selectedSq[1] === c;
        if (!wasSelected) selectSquare(r, c, mode);
        dragState = { r, c, x: e.clientX, y: e.clientY, started: false, wasSelected, mode, pointerId: e.pointerId };
        renderChessBoard();
      } else {
        if (mode === 'premove' && premoves.length && !selectedSq) { clearPremoves(false); updatePremoveStrip(); }
        deselect();
        renderChessBoard();
      }
    }
    function onBoardPointerMove(e) {
      if (!dragState) return;
      if (!dragState.started) {
        if (Math.hypot(e.clientX - dragState.x, e.clientY - dragState.y) < 6) return;
        dragState.started = true;
        const disp = dragState.mode === 'premove' ? virtualBoard() : board;
        const p = disp[dragState.r][dragState.c];
        dragGhost = document.createElement('span');
        dragGhost.className = 'pc drag-ghost ' + p[0];
        dragGhost.textContent = GLYPH[p[1]] + VS15;
        dragGhost.style.fontSize = ($('board').clientWidth / 8 * 0.8) + 'px';
        document.body.appendChild(dragGhost);
        const orig = document.querySelector(`.sq[data-r="${dragState.r}"][data-c="${dragState.c}"] .pc`);
        if (orig) orig.classList.add('dragging');
      }
      dragGhost.style.left = e.clientX + 'px';
      dragGhost.style.top = e.clientY + 'px';
      e.preventDefault();
    }
    function onBoardPointerUp(e) {
      if (rightStart && e.button === 2) {
        const end = squareFromPoint(e.clientX, e.clientY);
        if (end) {
          const s = rightStart.sq, color = rightStart.color;
          if (s[0] === end[0] && s[1] === end[1]) {
            const i = annotations.circles.findIndex(a => a.sq[0] === s[0] && a.sq[1] === s[1]);
            if (i >= 0) annotations.circles.splice(i, 1); else annotations.circles.push({ sq: s, color });
          } else {
            const i = annotations.arrows.findIndex(a => a.from[0] === s[0] && a.from[1] === s[1] && a.to[0] === end[0] && a.to[1] === end[1]);
            if (i >= 0) annotations.arrows.splice(i, 1); else annotations.arrows.push({ from: s, to: end, color });
          }
          if (selectedSq) { deselect(); renderChessBoard(); } else drawBoardSvg();
        }
        rightStart = null;
        return;
      }
      if (!dragState) return;
      const ds = dragState;
      dragState = null;
      if (dragGhost) { dragGhost.remove(); dragGhost = null; }
      if (ds.started) {
        const end = squareFromPoint(e.clientX, e.clientY);
        const tgt = end && legalMovesForSelected.find(m => m.to[0] === end[0] && m.to[1] === end[1]);
        if (tgt && selectionMode === ds.mode) { commitTarget(tgt, ds.mode); return; }
        if (!end || end[0] !== ds.r || end[1] !== ds.c) deselect();
        renderChessBoard();
      } else if (ds.wasSelected) {
        deselect(); renderChessBoard();
      }
    }
    function clearPlanning() {
      annotations = { arrows: [], circles: [] };
      clearPremoves(true);
      deselect();
      renderChessBoard(); updatePremoveStrip();
    }

    function undoChessMove(silent = false) {
      if (chessMode === 'lan' && lanSession) { showToast('Undo is off in online matches so both boards stay in sync.'); return; }
      if (!moveHistory.length) return;
      clearTimeout(botTimer); botRequest++; botThinking = false;
      let steps = 1;
      if (chessMode === 'bot') steps = turn === botColor ? 1 : 2;
      for (let i = 0; i < steps && moveHistory.length; i++) {
        const prev = moveHistory.pop();
        board = prev.board; turn = prev.turn; castlingRights = prev.castlingRights;
        enPassantTarget = prev.enPassantTarget; lastMove = prev.lastMove;
      }
      gameOver = false; gameResultShown = false; premoves = [];
      hideBoardBanner(); deselect();
      renderChessBoard(); updateChessUI();
      if (!silent) playTone(300, 'sine', 0.08);
      if (chessMode === 'bot' && turn === botColor) scheduleBotMove();
    }
    function flipChessBoard() { flippedBoard = !flippedBoard; renderChessBoard(); updateChessUI(); }

    /* ---------- rendering ---------- */
    function sizeBoard() {
      const b = $('board');
      if (b && b.clientWidth) b.style.setProperty('--bsz', b.clientWidth + 'px');
    }
    function renderChessBoard() {
      const container = $('chess-board');
      if (!container) return;
      const disp = premoves.length ? virtualBoard() : board;
      const inCheck = isKingInCheck(board, turn);
      const pmSquares = new Set();
      premoves.forEach(pm => { pmSquares.add(pm.from.join()); pmSquares.add(pm.to.join()); });
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 64; i++) {
        const dr = Math.floor(i / 8), dc = i % 8;
        const r = flippedBoard ? 7 - dr : dr, c = flippedBoard ? 7 - dc : dc;
        const sq = document.createElement('div');
        sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'l' : 'd');
        sq.dataset.r = r; sq.dataset.c = c;
        if (lastMove && ((lastMove.from[0] === r && lastMove.from[1] === c) || (lastMove.to[0] === r && lastMove.to[1] === c))) sq.classList.add('last');
        if (pmSquares.has(r + ',' + c)) sq.classList.add('premove');
        if (selectedSq && selectedSq[0] === r && selectedSq[1] === c) sq.classList.add(selectionMode === 'premove' ? 'premove-sel' : 'sel');
        if (inCheck && board[r][c] === turn + 'K') sq.classList.add('check');
        const piece = disp[r][c];
        if (piece) {
          const span = document.createElement('span');
          span.className = 'pc ' + piece[0] + (premoves.length && board[r][c] !== piece ? ' ghostly' : '');
          span.textContent = GLYPH[piece[1]] + VS15;
          sq.appendChild(span);
        }
        if (showLegalMoveHints && selectedSq && legalMovesForSelected.some(m => m.to[0] === r && m.to[1] === c)) {
          const h = document.createElement('div');
          h.className = 'hint' + (piece ? ' cap' : '') + (selectionMode === 'premove' ? ' pre' : '');
          sq.appendChild(h);
        }
        if (showBoardCoordinates) {
          if (dc === 0) { const s = document.createElement('span'); s.className = 'coord rank'; s.textContent = String(8 - r); sq.appendChild(s); }
          if (dr === 7) { const s = document.createElement('span'); s.className = 'coord file'; s.textContent = FILES[c]; sq.appendChild(s); }
        }
        frag.appendChild(sq);
      }
      container.replaceChildren(frag);
      drawBoardSvg();
      renderPlayerBars();
    }
    function drawBoardSvg() {
      const svg = $('board-svg');
      if (!svg) return;
      const center = ([r, c]) => flippedBoard ? [7 - c + 0.5, 7 - r + 0.5] : [c + 0.5, r + 0.5];
      const COLORS = { green: 'rgba(34,197,94,.82)', red: 'rgba(239,68,68,.82)', blue: 'rgba(59,130,246,.85)', pre: 'rgba(249,115,22,.8)' };
      const arrow = (from, to, color, dashed) => {
        const [x1, y1] = center(from), [x2, y2] = center(to);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
        const head = 0.42, w = 0.2, hw = 0.4;
        const lx = x2 - ux * head, ly = y2 - uy * head;
        const px = -uy, py = ux;
        const tipx = x2 - ux * 0.06, tipy = y2 - uy * 0.06;
        return `<line x1="${x1 + ux * 0.18}" y1="${y1 + uy * 0.18}" x2="${lx}" y2="${ly}" stroke="${color}" stroke-width="${w}" stroke-linecap="${dashed ? 'butt' : 'round'}" ${dashed ? 'stroke-dasharray="0.22 0.16"' : ''}/>` +
               `<polygon points="${tipx},${tipy} ${lx + px * hw / 2},${ly + py * hw / 2} ${lx - px * hw / 2},${ly - py * hw / 2}" fill="${color}"/>`;
      };
      let html = '';
      premoves.forEach((pm, i) => {
        html += arrow(pm.from, pm.to, COLORS.pre, true);
        const [x, y] = center(pm.to);
        html += `<circle cx="${x + 0.32}" cy="${y - 0.32}" r="0.15" fill="#f97316"/><text x="${x + 0.32}" y="${y - 0.27}" font-size="0.18" text-anchor="middle" fill="#fff" font-weight="800" font-family="Inter,sans-serif">${i + 1}</text>`;
      });
      annotations.circles.forEach(a => { const [x, y] = center(a.sq); html += `<circle cx="${x}" cy="${y}" r="0.44" fill="none" stroke="${COLORS[a.color]}" stroke-width="0.07"/>`; });
      annotations.arrows.forEach(a => { html += arrow(a.from, a.to, COLORS[a.color], false); });
      svg.innerHTML = html;
    }

    function materialInfo() {
      const start = { Q: 1, R: 2, B: 2, N: 2, P: 8 };
      const count = { w: { Q: 0, R: 0, B: 0, N: 0, P: 0 }, b: { Q: 0, R: 0, B: 0, N: 0, P: 0 } };
      let mat = { w: 0, b: 0 };
      for (const row of board) for (const p of row) {
        if (!p || p[1] === 'K') continue;
        count[p[0]][p[1]]++;
        mat[p[0]] += { Q: 9, R: 5, B: 3, N: 3, P: 1 }[p[1]];
      }
      const lost = color => ['Q', 'R', 'B', 'N', 'P'].map(t => GLYPH[t].repeat(Math.max(0, start[t] - count[color][t]))).join('');
      return { whiteTook: lost('b'), blackTook: lost('w'), diff: mat.w - mat.b };
    }
    function renderPlayerBars() {
      const wrap = $('board').parentElement;
      const barW = $('bar-white'), barB = $('bar-black'), boardEl = $('board');
      if (!barW || !barB) return;
      if (flippedBoard) { wrap.insertBefore(barW, boardEl); boardEl.after(barB); }
      else { wrap.insertBefore(barB, boardEl); boardEl.after(barW); }
      const mi = materialInfo();
      $('captures-white').innerHTML = mi.whiteTook + (mi.diff > 0 ? `<span class="adv">+${mi.diff}</span>` : '');
      $('captures-black').innerHTML = mi.blackTook + (mi.diff < 0 ? `<span class="adv">+${-mi.diff}</span>` : '');
      barW.classList.toggle('to-move', !gameOver && turn === 'w');
      barB.classList.toggle('to-move', !gameOver && turn === 'b');
      const tag = (color) => {
        if (gameOver) return '';
        if (chessMode === 'bot' && color === botColor && botThinking) return '<span class="badge accent"><span class="spinner" style="width:12px;height:12px;border-width:2px"></span>Thinking</span>';
        if (turn === color) return '<span class="badge accent"><span class="dot pulse" style="color:var(--accent)"></span>To move</span>';
        return '';
      };
      $('tag-white').innerHTML = tag('w');
      $('tag-black').innerHTML = tag('b');
    }
    function updatePremoveStrip() {
      const box = $('premove-list');
      if (!box) return;
      box.innerHTML = premoves.length
        ? premoves.map((pm, i) => `<span class="pm-pill">${i + 1}. ${sqName(...pm.from)}→${sqName(...pm.to)}</span>`).join('') + `<button class="btn ghost sm" onclick="clearPlanning()">Clear</button>`
        : '';
    }

    function updateChessUI() {
      const badge = $('chess-turn-badge');
      const allLegal = getAllLegalMoves(board, turn, castlingRights, enPassantTarget);
      const inCheck = isKingInCheck(board, turn);
      let result = '';
      if (allLegal.length === 0) {
        gameOver = true;
        if (inCheck) {
          result = `Checkmate · ${turn === 'w' ? 'Black' : 'White'} wins`;
          badge.className = 'badge ok';
          badge.textContent = result;
          if (!gameResultShown && chessMode !== 'puzzle') {
            appendChatMessage('System', `🏆 Checkmate! ${turn === 'w' ? 'Black' : 'White'} wins the match.`);
          }
        } else {
          result = 'Stalemate · draw';
          badge.className = 'badge warn';
          badge.textContent = result;
        }
        premoves = [];
      } else if (isInsufficientMaterial(board)) {
        gameOver = true; result = 'Draw · insufficient material';
        badge.className = 'badge warn'; badge.textContent = result;
      } else {
        const side = turn === 'w' ? 'White' : 'Black';
        badge.className = 'badge' + (inCheck ? ' bad' : '');
        badge.textContent = botThinking ? 'Bot is thinking…' : side + ' to move' + (inCheck ? ' · check!' : '');
      }
      if (gameOver && !gameResultShown && moveHistory.length) {
        gameResultShown = true;
        if (chessMode !== 'puzzle') showBoardBanner(result);
        if (chessMode === 'bot' && result.includes((humanColor() === 'w') ? 'White wins' : 'Black wins')) {
          const wins = store.json('gm_chess_wins', {}), lvl = parseInt($('bot-personality').value, 10) || 3;
          wins[lvl] = (wins[lvl] || 0) + 1; store.setJson('gm_chess_wins', wins);
        }
      }
      // Move list
      const box = $('pgn-log');
      $('move-count-badge').textContent = moveHistory.length;
      if (!moveHistory.length) box.innerHTML = '<div class="muted" style="grid-column:1/-1;padding:12px">No moves yet.</div>';
      else {
        let html = '';
        for (let i = 0; i < moveHistory.length; i += 2) {
          const w = moveHistory[i], b = moveHistory[i + 1];
          html += `<div class="n">${i / 2 + 1}.</div><div class="m ${i === moveHistory.length - 1 ? 'cur' : ''}">${escapeHtml(w.notation || '…')}</div><div class="m ${i + 1 === moveHistory.length - 1 ? 'cur' : ''}">${b ? escapeHtml(b.notation || '…') : ''}</div>`;
        }
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
      }
      $('opening-name').textContent = result;
      renderPlayerBars();
      updatePremoveStrip();
    }
    function isInsufficientMaterial(b) {
      const pcs = [];
      for (const row of b) for (const p of row) if (p && p[1] !== 'K') pcs.push(p[1]);
      return pcs.length === 0 || (pcs.length === 1 && (pcs[0] === 'B' || pcs[0] === 'N'));
    }
    function showBoardBanner(text) {
      const el = $('board-banner');
      const sub = chessMode === 'bot' ? (text.includes((humanColor() === 'w') ? 'White wins' : 'Black wins') ? 'Brilliant, you beat the bot!' : text.includes('wins') ? 'The bot got you this time.' : 'Honours even.') : 'Good game!';
      el.innerHTML = `<div class="card"><div class="eyebrow">Game over</div><div class="h2" style="margin:6px 0 4px">${escapeHtml(text)}</div><div class="muted" style="font-size:13px">${sub}</div>
        <div class="row" style="justify-content:center;margin-top:16px"><button class="btn primary" onclick="resetChessGame()">New game</button><button class="btn" onclick="openReview()">Game review</button><button class="btn ghost" onclick="hideBoardBanner()">Close</button></div></div>`;
      el.classList.remove('hidden');
      playTone(text.includes('wins') ? 880 : 440, 'sine', 0.3);
    }
    function hideBoardBanner() { const el = $('board-banner'); if (el) el.classList.add('hidden'); }

    function setChessSideTab(t) {
      $('ctab-online').classList.toggle('active', t === 'online');
      $('ctab-moves').classList.toggle('active', t === 'moves');
      $('cside-online').classList.toggle('hidden', t !== 'online');
      $('cside-moves').classList.toggle('hidden', t !== 'moves');
    }

    function buildPGN() {
      let out = '';
      for (let i = 0; i < moveHistory.length; i += 2) {
        out += `${i / 2 + 1}. ${moveHistory[i].notation}` + (moveHistory[i + 1] ? ` ${moveHistory[i + 1].notation} ` : ' ');
      }
      const white = $('white-name-input').value, black = $('black-name-input').value;
      const d = new Date();
      const head = `[Event "Neon Nexus"]\n[Date "${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}"]\n[White "${white}"]\n[Black "${black}"]\n\n`;
      return head + out.trim();
    }
    function copyText(text, okMsg) {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
      } else fallbackCopy(text, okMsg);
    }
    function fallbackCopy(text, okMsg) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); showToast(okMsg); } catch (e) { showToast('Copy failed'); }
      ta.remove();
    }
    function copyPGN() { copyText(buildPGN(), 'PGN copied to clipboard'); }

    function setChessDisplayOption(option, enabled) {
      if (option === 'coordinates') { showBoardCoordinates = !!enabled; store.set('gm_board_coordinates', !!enabled); }
      if (option === 'hints') { showLegalMoveHints = !!enabled; store.set('gm_legal_hints', !!enabled); }
      if (option === 'premoves') { premovesEnabled = !!enabled; store.set('gm_premoves', !!enabled); if (!enabled) premoves = []; }
      renderChessBoard(); updatePremoveStrip();
    }

    function initChessInput() {
      const boardEl = $('board');
      boardEl.addEventListener('pointerdown', onBoardPointerDown);
      window.addEventListener('pointermove', onBoardPointerMove, { passive: false });
      window.addEventListener('pointerup', onBoardPointerUp);
      window.addEventListener('pointercancel', () => { dragState = null; if (dragGhost) { dragGhost.remove(); dragGhost = null; } renderChessBoard(); });
      boardEl.addEventListener('contextmenu', e => e.preventDefault());
      ['white', 'black'].forEach(color => {
        $(color + '-name-input').addEventListener('change', e => { if (chessMode === 'local') store.set('gm_' + color + '_name', e.target.value); });
      });
    }
