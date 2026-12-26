'use strict';

/**
 * LS Arcade (formerly Neon Nexus) server
 * - Serves index.html from the same origin.
 * - Creates private 5-character chess rooms.
 * - Uses Server-Sent Events for server -> browser updates and JSON POSTs
 *   for browser -> server actions. It needs no npm packages.
 * - Validates every online chess move against a server-side legal move list.
 *
 * Run locally: node server.js
 * Render: Runtime Node, Start command `node server.js`.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const https = require('node:https');
const dns = require('node:dns');
const zlib = require('node:zlib');
const net = require('node:net');
const host = require('./lib/host');
const keep = require('./lib/keep');

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const SITE = new Map(); // the page and its pieces: address → { raw, type, cache }. On Cloudflare they're static files instead (cf/build.js)
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_LENGTH = 5;
const BODY_LIMIT = 32 * 1024;
const ROOM_IDLE_TTL_MS = 8 * 60 * 60 * 1000;
const rooms = new keep.Rooms('chess', ({ clients, spectators, tokens, ...room }) => room, d => ({
  ...d, clients: new Map(), spectators: new Set(), tokens: new Map(['w', 'b'].filter(c => d.players[c]).map(c => [d.players[c].token, c]))
}));

const json = (res, status, body) => {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store'
  });
  res.end(data);
};

// A text file kept in memory: zipped the first time someone asks, and not sent again to a browser that still has it.
function sendText(req, res, f) {
  f.etag = f.etag || '"' + crypto.createHash('sha1').update(f.raw).digest('hex').slice(0, 16) + '"';
  const head = { 'Content-Type': f.type, 'Cache-Control': f.cache, 'ETag': f.etag, 'Vary': 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
  if (String(req.headers['if-none-match'] || '').replace(/^W\//, '') === f.etag) { res.writeHead(304, head); return res.end(); }
  const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  if (gz) { f.gz = f.gz || zlib.gzipSync(f.raw); head['Content-Encoding'] = 'gzip'; }
  res.writeHead(200, head);
  return res.end(gz ? f.gz : f.raw);
}

function readJson(req, limit = BODY_LIMIT) {
  if (req.bodyText) { // Cloudflare: the body has already been read
    return req.bodyText.then(raw => {
      if (raw.length > limit) throw Object.assign(new Error('Request is too large.'), { status: 413 });
      try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Invalid JSON request.'), { status: 400 }); }
    });
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > limit) {
        reject(Object.assign(new Error('Request is too large.'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(Object.assign(new Error('Invalid JSON request.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function cleanName(value) {
  const name = String(value || 'Player').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  return name || 'Player';
}

function cleanChat(value) {
  return String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 220);
}

function makeToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function makeRoomCode() {
  let code = '';
  for (let i = 0; i < ROOM_LENGTH; i++) code += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
  return code;
}

function createInitialGame() {
  return {
    board: [
      ['bR','bN','bB','bQ','bK','bB','bN','bR'],
      ['bP','bP','bP','bP','bP','bP','bP','bP'],
      ['','','','','','','',''],
      ['','','','','','','',''],
      ['','','','','','','',''],
      ['','','','','','','',''],
      ['wP','wP','wP','wP','wP','wP','wP','wP'],
      ['wR','wN','wB','wQ','wK','wB','wN','wR']
    ],
    turn: 'w',
    rights: { wK: true, wQ: true, bK: true, bQ: true },
    ep: null,
    moves: [],
    finished: false,
    revision: 0
  };
}

const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const cloneBoard = board => board.map(row => row.slice());
const other = color => color === 'w' ? 'b' : 'w';

function applyBoardMove(board, move) {
  const next = cloneBoard(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = next[fr][fc];
  next[tr][tc] = piece;
  next[fr][fc] = '';
  if (move.enPassant) next[fr][tc] = '';
  if (move.castle === 'K') {
    next[tr][5] = next[tr][7];
    next[tr][7] = '';
  } else if (move.castle === 'Q') {
    next[tr][3] = next[tr][0];
    next[tr][0] = '';
  }
  // Match the current arcade chess engine: promotion is automatic to a Queen.
  if (piece === 'wP' && tr === 0) next[tr][tc] = 'wQ';
  if (piece === 'bP' && tr === 7) next[tr][tc] = 'bQ';
  return next;
}

function isSquareAttacked(board, targetR, targetC, byColor) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== byColor) continue;
      const type = piece[1];
      const dr = targetR - r;
      const dc = targetC - c;

      if (type === 'P') {
        const dir = byColor === 'w' ? -1 : 1;
        if (dr === dir && Math.abs(dc) === 1) return true;
      } else if (type === 'N') {
        if ((Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2)) return true;
      } else if (type === 'K') {
        if (Math.max(Math.abs(dr), Math.abs(dc)) === 1) return true;
      } else {
        const diagonal = Math.abs(dr) === Math.abs(dc) && dr !== 0;
        const straight = (dr === 0) !== (dc === 0);
        const canSlide = (type === 'Q' && (diagonal || straight)) || (type === 'B' && diagonal) || (type === 'R' && straight);
        if (!canSlide) continue;
        const stepR = Math.sign(dr);
        const stepC = Math.sign(dc);
        let rr = r + stepR;
        let cc = c + stepC;
        let blocked = false;
        while (rr !== targetR || cc !== targetC) {
          if (board[rr][cc]) { blocked = true; break; }
          rr += stepR;
          cc += stepC;
        }
        if (!blocked) return true;
      }
    }
  }
  return false;
}

function isKingInCheck(state, color) {
  let king = null;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (state.board[r][c] === color + 'K') king = [r, c];
    }
  }
  if (!king) return true;
  return isSquareAttacked(state.board, king[0], king[1], other(color));
}

function pseudoMovesForPiece(state, r, c) {
  const board = state.board;
  const piece = board[r][c];
  if (!piece) return [];
  const color = piece[0];
  const type = piece[1];
  const enemy = other(color);
  const moves = [];
  const add = (tr, tc, extras = {}) => {
    if (!inBounds(tr, tc)) return;
    const target = board[tr][tc];
    if (target && target[0] === color) return;
    if (target && target[1] === 'K') return;
    moves.push({ from: [r, c], to: [tr, tc], ...extras });
  };

  if (type === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const one = r + dir;
    if (inBounds(one, c) && !board[one][c]) {
      add(one, c);
      const two = r + 2 * dir;
      if (r === startRow && !board[two][c]) add(two, c, { doublePawn: true });
    }
    for (const dc of [-1, 1]) {
      const tr = r + dir;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      if (board[tr][tc] && board[tr][tc][0] === enemy) add(tr, tc);
      else if (state.ep && state.ep[0] === tr && state.ep[1] === tc && board[r][tc] === enemy + 'P') {
        add(tr, tc, { enPassant: true });
      }
    }
    return moves;
  }

  if (type === 'N') {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(r + dr, c + dc);
    return moves;
  }

  if (type === 'K') {
    for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) add(r + dr, c + dc);
    if (color === 'w' && r === 7 && c === 4) {
      if (state.rights.wK && !board[7][5] && !board[7][6] && board[7][7] === 'wR') moves.push({ from: [7,4], to: [7,6], castle: 'K' });
      if (state.rights.wQ && !board[7][3] && !board[7][2] && !board[7][1] && board[7][0] === 'wR') moves.push({ from: [7,4], to: [7,2], castle: 'Q' });
    }
    if (color === 'b' && r === 0 && c === 4) {
      if (state.rights.bK && !board[0][5] && !board[0][6] && board[0][7] === 'bR') moves.push({ from: [0,4], to: [0,6], castle: 'K' });
      if (state.rights.bQ && !board[0][3] && !board[0][2] && !board[0][1] && board[0][0] === 'bR') moves.push({ from: [0,4], to: [0,2], castle: 'Q' });
    }
    return moves;
  }

  const directions = [];
  if (type === 'B' || type === 'Q') directions.push([-1,-1],[-1,1],[1,-1],[1,1]);
  if (type === 'R' || type === 'Q') directions.push([-1,0],[1,0],[0,-1],[0,1]);
  for (const [dr, dc] of directions) {
    let tr = r + dr;
    let tc = c + dc;
    while (inBounds(tr, tc)) {
      if (!board[tr][tc]) add(tr, tc);
      else {
        if (board[tr][tc][0] === enemy && board[tr][tc][1] !== 'K') add(tr, tc);
        break;
      }
      tr += dr;
      tc += dc;
    }
  }
  return moves;
}

function legalMovesForPiece(state, r, c) {
  const piece = state.board[r][c];
  if (!piece) return [];
  const color = piece[0];
  const candidates = pseudoMovesForPiece(state, r, c);
  return candidates.filter(move => {
    if (move.castle) {
      if (isKingInCheck(state, color)) return false;
      const midCol = move.castle === 'K' ? 5 : 3;
      const midBoard = cloneBoard(state.board);
      midBoard[r][midCol] = midBoard[r][c];
      midBoard[r][c] = '';
      if (isKingInCheck({ ...state, board: midBoard }, color)) return false;
    }
    const nextBoard = applyBoardMove(state.board, move);
    return !isKingInCheck({ ...state, board: nextBoard }, color);
  });
}

function allLegalMoves(state, color = state.turn) {
  const moves = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (piece && piece[0] === color) moves.push(...legalMovesForPiece(state, r, c));
    }
  }
  return moves;
}

function applyGameMove(state, move) {
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = state.board[fr][fc];
  const captured = state.board[tr][tc];
  const nextBoard = applyBoardMove(state.board, move);
  const rights = { ...state.rights };
  if (piece === 'wK') { rights.wK = false; rights.wQ = false; }
  if (piece === 'bK') { rights.bK = false; rights.bQ = false; }
  if (piece === 'wR' && fr === 7 && fc === 0) rights.wQ = false;
  if (piece === 'wR' && fr === 7 && fc === 7) rights.wK = false;
  if (piece === 'bR' && fr === 0 && fc === 0) rights.bQ = false;
  if (piece === 'bR' && fr === 0 && fc === 7) rights.bK = false;
  if (captured === 'wR' && tr === 7 && tc === 0) rights.wQ = false;
  if (captured === 'wR' && tr === 7 && tc === 7) rights.wK = false;
  if (captured === 'bR' && tr === 0 && tc === 0) rights.bQ = false;
  if (captured === 'bR' && tr === 0 && tc === 7) rights.bK = false;

  state.board = nextBoard;
  state.rights = rights;
  state.ep = piece[1] === 'P' && Math.abs(tr - fr) === 2 ? [(tr + fr) / 2, fc] : null;
  state.turn = other(state.turn);
  state.moves.push(move);
  state.revision += 1;
  if (allLegalMoves(state, state.turn).length === 0) state.finished = true;
}

function roomView(room) {
  const whiteToken = room.players.w && room.players.w.token;
  const blackToken = room.players.b && room.players.b.token;
  return {
    room: room.code,
    players: {
      w: room.players.w ? room.players.w.name : '',
      b: room.players.b ? room.players.b.name : ''
    },
    online: {
      w: !!(whiteToken && room.clients.has(whiteToken)),
      b: !!(blackToken && room.clients.has(blackToken))
    },
    turn: room.game.turn,
    moves: room.game.moves.slice(),
    chat: room.chat.slice(-40),
    revision: room.game.revision,
    finished: room.game.finished,
    watching: room.spectators ? [...room.spectators].filter(s => !s.friend).length : 0
  };
}

function sendEvent(res, eventName, payload) {
  if (res.destroyed || res.writableEnded) return;
  res.write('event: ' + eventName + '\n');
  res.write('data: ' + JSON.stringify(payload) + '\n\n');
}

function broadcast(room, eventName, payload, exceptToken = null) {
  for (const [token, res] of room.clients) {
    if (token !== exceptToken) sendEvent(res, eventName, payload);
  }
  if (room.spectators) for (const res of room.spectators) sendEvent(res, eventName, payload);
}

function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.clients.size === 0 && now - room.lastActive > ROOM_IDLE_TTL_MS) rooms.delete(code);
  }
}

function createRoom(name) {
  cleanupRooms();
  let code;
  do { code = makeRoomCode(); } while (rooms.has(code));
  const token = makeToken();
  const room = {
    code,
    players: { w: { name: cleanName(name), token }, b: null },
    tokens: new Map([[token, 'w']]),
    clients: new Map(),
    chat: [],
    game: createInitialGame(),
    spectators: new Set(),
    created: Date.now(),
    lastActive: Date.now()
  };
  rooms.set(code, room); rooms.touch(room);
  return { room, token };
}

function getAuthenticatedRoom(body) {
  const code = String(body.room || '').trim().toUpperCase();
  const token = String(body.token || '');
  const room = rooms.get(code);
  if (!room) throw Object.assign(new Error('Room not found. It may have expired or the server may have restarted.'), { status: 404 });
  const color = room.tokens.get(token);
  if (!color) throw Object.assign(new Error('This room session is no longer valid. Rejoin using the room code.'), { status: 401 });
  room.lastActive = Date.now();
  return { room, token, color };
}

const { banFor } = require('./lib/net');
async function handleApi(req, res, pathname) {
  const body = await readJson(req);

  if ((pathname === '/api/rooms/create' || pathname === '/api/rooms/join') && require('./lib/play').status.onlineOff) return json(res, 403, { ok: false, error: require('./lib/play').ONLINE_OFF });
  if ((pathname === '/api/rooms/create' || pathname === '/api/rooms/join') && await banFor(req)) return json(res, 403, { ok: false, error: 'You have been banned from online play.' });
  if (pathname === '/api/rooms/create') {
    const { room, token } = createRoom(body.name);
    return json(res, 201, { ok: true, room: room.code, token, color: 'w', view: roomView(room) });
  }

  if (pathname === '/api/rooms/join') {
    const code = String(body.room || '').trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) return json(res, 400, { ok: false, error: 'Enter a valid 5-character room code.' });
    const room = rooms.get(code);
    if (!room) return json(res, 404, { ok: false, error: 'Room not found. Check the code and try again.' });
    if (room.players.b) return json(res, 409, { ok: false, error: 'That room already has two players.' });
    const token = makeToken();
    room.players.b = { name: cleanName(body.name), token };
    room.tokens.set(token, 'b');
    room.lastActive = Date.now(); rooms.touch(room);
    broadcast(room, 'presence', roomView(room));
    return json(res, 200, { ok: true, room: room.code, token, color: 'b', view: roomView(room) });
  }

  if (pathname === '/api/rooms/action') {
    const { room, token, color } = getAuthenticatedRoom(body);
    const action = body.action || {};

    if (action.type === 'ping') {
      room.lastActive = Date.now();
      return json(res, 200, { ok: true, room: room.code, revision: room.game.revision });
    }

    if (action.type === 'move') {
      const last = room.game.moves.at(-1); // sent again because our answer got lost?
      if (last && color !== room.game.turn && String([last.from, last.to]) === String([action.move && action.move.from, action.move && action.move.to])) return json(res, 200, { ok: true, turn: room.game.turn, revision: room.game.revision });
      if (room.game.finished) return json(res, 409, { ok: false, error: 'This game has ended. Start a new game.' });
      if (color !== room.game.turn) return json(res, 409, { ok: false, error: 'It is not your turn.' });
      const from = action.move && action.move.from;
      const to = action.move && action.move.to;
      if (!Array.isArray(from) || !Array.isArray(to) || from.length !== 2 || to.length !== 2 || ![...from, ...to].every(Number.isInteger)) {
        return json(res, 400, { ok: false, error: 'Invalid move format.' });
      }
      const [fr, fc] = from;
      const [tr, tc] = to;
      if (![fr, fc, tr, tc].every(n => n >= 0 && n <= 7) || (fr === tr && fc === tc)) {
        return json(res, 400, { ok: false, error: 'Invalid board square.' });
      }
      const legal = legalMovesForPiece(room.game, fr, fc).find(move => move.to[0] === tr && move.to[1] === tc);
      if (!legal || room.game.board[fr][fc][0] !== color) return json(res, 400, { ok: false, error: 'That is not a legal move for your colour.' });
      applyGameMove(room.game, legal);
      room.lastActive = Date.now(); rooms.touch(room);
      const message = { move: legal, color, turn: room.game.turn, revision: room.game.revision, finished: room.game.finished };
      broadcast(room, 'move', message, token);
      return json(res, 200, { ok: true, turn: room.game.turn, revision: room.game.revision });
    }

    if (action.type === 'reset') {
      const revision = room.game.revision + 1;
      room.game = createInitialGame();
      room.game.revision = revision;
      room.lastActive = Date.now(); rooms.touch(room);
      broadcast(room, 'reset', roomView(room));
      return json(res, 200, { ok: true, revision });
    }

    if (action.type === 'chat') {
      const message = cleanChat(action.text);
      if (!message) return json(res, 400, { ok: false, error: 'Message cannot be empty.' });
      const player = room.players[color];
      const item = { fromColor: color, name: player ? player.name : 'Player', text: message, at: Date.now() };
      room.chat.push(item);
      if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
      room.lastActive = Date.now(); rooms.touch(room);
      broadcast(room, 'chat', item);
      return json(res, 200, { ok: true });
    }

    if (action.type === 'leave') {
      if (room.clients.has(token)) {
        const activeResponse = room.clients.get(token);
        room.clients.delete(token);
        try { activeResponse.end(); } catch {}
      }
      room.tokens.delete(token);
      if (color === 'w') {
        broadcast(room, 'roomClosed', { reason: 'The host left the room.' });
        for (const response of room.clients.values()) {
          try { response.end(); } catch {}
        }
        rooms.delete(room.code);
      } else {
        room.players.b = null;
        room.lastActive = Date.now(); rooms.touch(room);
        broadcast(room, 'presence', roomView(room));
      }
      return json(res, 200, { ok: true });
    }

    return json(res, 400, { ok: false, error: 'Unknown room action.' });
  }

  return json(res, 404, { ok: false, error: 'API route not found.' });
}

function handleEvents(req, res, url) {
  const code = String(url.searchParams.get('room') || '').trim().toUpperCase();
  const token = String(url.searchParams.get('token') || '');
  const room = rooms.get(code);
  if (!room) return json(res, 404, { ok: false, error: 'Room not found.' });
  const color = room.tokens.get(token);
  if (!color) return json(res, 401, { ok: false, error: 'Invalid room session.' });
  if (url.searchParams.has('check')) return json(res, 200, { ok: true });

  const oldResponse = room.clients.get(token);
  if (oldResponse) {
    try { oldResponse.end(); } catch {}
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  res.write('retry: 2500\n: room connected\n\n');
  room.clients.set(token, res);
  room.lastActive = Date.now();
  sendEvent(res, 'snapshot', roomView(room));
  broadcast(room, 'presence', roomView(room), token);

  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) { res.write(': keep-alive\n\n'); rooms.touch(room, 1800e3); } // still here: its copy mustn't look abandoned
  }, 20000);
  if (heartbeat.unref) heartbeat.unref();

  res.on('close', () => {
    clearInterval(heartbeat);
    if (room.clients.get(token) === res) {
      room.clients.delete(token);
      room.lastActive = Date.now();
      if (rooms.has(room.code)) broadcast(room, 'presence', roomView(room), token);
    }
  });
}


/* ---------------------------------------------------------------
   Radio "now playing": reads the song title from a stream's ICY
   metadata (or the BBC's public API) and looks up artwork. Only
   the parsed title is returned, never stream bytes, and private /
   internal addresses are refused so this cannot be used as a proxy.
--------------------------------------------------------------- */
const npCache = new Map();
const npInflight = new Map();
const NP_TTL_MS = 15 * 1000;
const artCache = new Map();
const npRate = new Map();

function isPrivateAddress(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
    return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb');
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n))) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
    (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 198 && (p[1] === 18 || p[1] === 19)) || (p[0] === 192 && p[1] === 0 && p[2] === 0);
}

function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses.length || addresses.some(a => isPrivateAddress(a.address))) {
      return callback(Object.assign(new Error('Address not allowed'), { code: 'EBLOCKED' }));
    }
    if (options && options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

function checkPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  if (!(port === 80 || port === 443 || (port >= 8000 && port <= 9999))) return null;
  if (net.isIP(u.hostname) && isPrivateAddress(u.hostname)) return null;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return null;
  return u;
}

// Cloudflare version: fetch() cannot reach private networks from a Worker, so only the URL checks apply.
async function readIcyTitleFetch(rawUrl) {
  const u = checkPublicUrl(rawUrl);
  if (!u) throw new Error('URL not allowed');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(u, { headers: { 'Icy-MetaData': '1', 'User-Agent': 'NeonNexus/2.0 (now-playing)', 'Accept': '*/*' }, redirect: 'follow', signal: ctl.signal });
    if (r.status !== 200 || !r.body) throw new Error('Stream returned ' + r.status);
    if (!checkPublicUrl(r.url || u.toString())) throw new Error('URL not allowed');
    const metaint = parseInt(r.headers.get('icy-metaint'), 10);
    if (!metaint || metaint > 256 * 1024) return '';
    const reader = r.body.getReader();
    let skip = metaint, metaLen = -1, meta = new Uint8Array(0), total = 0;
    try {
      for (;;) {
        const { value: chunk, done } = await reader.read();
        if (done) return '';
        total += chunk.length;
        if (total > metaint + 8192) return '';
        let off = 0;
        while (off < chunk.length) {
          if (skip > 0) { const n = Math.min(skip, chunk.length - off); skip -= n; off += n; continue; }
          if (metaLen < 0) { metaLen = chunk[off] * 16; off++; if (metaLen === 0) return ''; continue; }
          const part = chunk.subarray(off, off + metaLen - meta.length);
          const joined = new Uint8Array(meta.length + part.length); joined.set(meta); joined.set(part, meta.length); meta = joined;
          off += part.length;
          if (meta.length >= metaLen) {
            const text = new TextDecoder().decode(meta).replace(/\0+$/, '');
            const m = text.match(/StreamTitle='([\s\S]*?)';/);
            return m ? m[1] : '';
          }
        }
      }
    } finally { try { reader.cancel(); } catch {} }
  } finally { clearTimeout(timer); ctl.abort(); }
}

// Reads at most one ICY metadata block from a public stream.
function readIcyTitle(rawUrl, redirects = 0) {
  if (host.platform === 'cf') return readIcyTitleFetch(rawUrl);
  return new Promise((resolve, reject) => {
    const u = checkPublicUrl(rawUrl);
    if (!u) return reject(new Error('URL not allowed'));
    const lib = u.protocol === 'https:' ? https : http;
    let settled = false;
    const done = (err, value) => { if (settled) return; settled = true; clearTimeout(timer); try { req.destroy(); } catch {} err ? reject(err) : resolve(value); };
    const req = lib.get(u, {
      lookup: guardedLookup,
      headers: { 'Icy-MetaData': '1', 'User-Agent': 'NeonNexus/2.0 (now-playing)', 'Accept': '*/*' }
    }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 3) {
        res.resume();
        const next = new URL(res.headers.location, u).toString();
        return readIcyTitle(next, redirects + 1).then(v => done(null, v), e => done(e));
      }
      if (res.statusCode !== 200) { res.resume(); return done(new Error('Stream returned ' + res.statusCode)); }
      const metaint = parseInt(res.headers['icy-metaint'], 10);
      if (!metaint || metaint > 256 * 1024) { res.resume(); return done(null, ''); }
      let skip = metaint, metaLen = -1, meta = Buffer.alloc(0), total = 0;
      res.on('data', chunk => {
        total += chunk.length;
        if (total > metaint + 8192) return done(null, '');
        let off = 0;
        while (off < chunk.length && !settled) {
          if (skip > 0) { const n = Math.min(skip, chunk.length - off); skip -= n; off += n; continue; }
          if (metaLen < 0) { metaLen = chunk[off] * 16; off++; if (metaLen === 0) return done(null, ''); continue; }
          const need = metaLen - meta.length;
          meta = Buffer.concat([meta, chunk.subarray(off, off + need)]);
          off += need;
          if (meta.length >= metaLen) {
            const text = meta.toString('utf8').replace(/\0+$/, '');
            const m = text.match(/StreamTitle='([\s\S]*?)';/);
            return done(null, m ? m[1] : '');
          }
        }
      });
      res.on('error', e => done(e));
    });
    req.on('error', e => done(e));
    const timer = setTimeout(() => done(new Error('Stream timed out')), 7000);
  });
}

async function fetchJsonFrom(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'NeonNexus/2.0', 'Accept': 'application/json' }, signal: AbortSignal.timeout(7000) });
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  const raw = await r.text();
  if (raw.length > 512 * 1024) throw new Error('too large');
  return JSON.parse(raw);
}

async function lookupArtwork(artist, title) {
  const key = (artist + '|' + title).toLowerCase();
  if (artCache.has(key)) return artCache.get(key);
  let art = '';
  try {
    const term = encodeURIComponent((artist + ' ' + title).replace(/\(.*?\)|\[.*?\]|feat\..*$/gi, '').trim());
    const d = await fetchJsonFrom(`https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=1`);
    const r = d && d.results && d.results[0];
    if (r && r.artworkUrl100) art = r.artworkUrl100.replace(/100x100bb/, '600x600bb');
  } catch {}
  if (!art) {
    try {
      const d = await fetchJsonFrom(`https://api.deezer.com/search?q=${encodeURIComponent(artist + ' ' + title)}&limit=1`);
      const r = d && d.data && d.data[0];
      if (r && r.album && r.album.cover_xl) art = r.album.cover_xl;
    } catch {}
  }
  if (artCache.size > 500) artCache.clear();
  artCache.set(key, art);
  return art;
}

function splitStreamTitle(raw) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t || t.length < 3 || /^(-|unknown|advert|ad break|commercial)/i.test(t)) return null;
  const parts = t.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim().slice(0, 120), title: parts.slice(1).join(' - ').trim().slice(0, 160) };
  return { artist: '', title: t.slice(0, 160) };
}

async function resolveNowPlaying(params) {
  const bbc = params.get('bbc');
  if (bbc) {
    if (!/^bbc_[a-z0-9_]{2,40}$/.test(bbc)) throw Object.assign(new Error('Unknown BBC service'), { status: 400 });
    const d = await fetchJsonFrom(`https://rms.api.bbc.co.uk/v2/services/${bbc}/segments/latest?experience=domestic&offset=0&limit=1`);
    const seg = d && d.data && d.data[0];
    if (!seg || !seg.titles || (seg.offset && seg.offset.now_playing === false)) return { ok: true, title: '', artist: '' };
    const artwork = seg.image_url ? seg.image_url.replace('{recipe}', '480x480') : '';
    return { ok: true, artist: seg.titles.primary || '', title: seg.titles.secondary || seg.titles.primary || '', artwork };
  }
  const url = params.get('url');
  if (!url || url.length > 600) throw Object.assign(new Error('Missing stream URL'), { status: 400 });
  const raw = await readIcyTitle(url);
  const parsed = splitStreamTitle(raw);
  if (!parsed) return { ok: true, title: '', artist: '' };
  const artwork = parsed.artist ? await lookupArtwork(parsed.artist, parsed.title) : '';
  return { ok: true, ...parsed, artwork };
}

async function handleNowPlaying(req, res, url) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const bucket = npRate.get(ip) || { count: 0, reset: now + 60000 };
  if (now > bucket.reset) { bucket.count = 0; bucket.reset = now + 60000; }
  bucket.count++;
  npRate.set(ip, bucket);
  if (npRate.size > 5000) npRate.clear();
  if (bucket.count > 90) return json(res, 429, { ok: false, error: 'Too many requests' });

  const key = url.searchParams.get('bbc') ? 'bbc:' + url.searchParams.get('bbc') : 'url:' + url.searchParams.get('url');
  const cached = npCache.get(key);
  if (cached && now - cached.at < NP_TTL_MS) return json(res, 200, cached.data);
  try {
    let p = npInflight.get(key);
    if (!p) { p = resolveNowPlaying(url.searchParams); npInflight.set(key, p); }
    const data = await p.finally(() => npInflight.delete(key));
    if (npCache.size > 1000) npCache.clear();
    npCache.set(key, { at: Date.now(), data });
    return json(res, 200, data);
  } catch (error) {
    return json(res, error.status || 200, { ok: false, error: error.message || 'No track info' });
  }
}


// ---------- Music catalogue (Deezer: charts, search and 30-second previews) ----------
const musicCache = new Map();
const MUSIC_TTL_MS = 10 * 60 * 1000;
function hitRate(req, limit, name = 'api') {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const key = name + '|' + ip;
  const bucket = npRate.get(key) || { count: 0, reset: now + 60000 };
  if (now > bucket.reset) { bucket.count = 0; bucket.reset = now + 60000; }
  bucket.count++;
  npRate.set(key, bucket);
  if (npRate.size > 5000) npRate.clear();
  return bucket.count > limit;
}
function slimDeezerTrack(t) {
  if (!t || !t.preview) return null;
  return {
    id: 'dz-' + t.id, title: t.title_short || t.title || '', version: t.title_version || '',
    artist: (t.artist && t.artist.name) || '', artistId: t.artist && t.artist.id,
    album: (t.album && t.album.title) || '',
    cover: (t.album && (t.album.cover_xl || t.album.cover_big || t.album.cover_medium)) || '',
    preview: t.preview, duration: t.duration || 0, explicit: !!t.explicit_lyrics
  };
}
async function handleMusic(req, res, url) {
  if (hitRate(req, 120)) return json(res, 429, { ok: false, error: 'Too many requests' });
  const mode = url.searchParams.get('mode') || 'chart';
  const q = String(url.searchParams.get('q') || '').slice(0, 120).trim();
  const id = String(url.searchParams.get('id') || '').replace(/\D/g, '').slice(0, 15);
  let api;
  if (mode === 'chart') api = 'https://api.deezer.com/chart/0/tracks?limit=60';
  else if (mode === 'search' && q) api = 'https://api.deezer.com/search?limit=50&q=' + encodeURIComponent(q);
  else if (mode === 'artist' && id) api = 'https://api.deezer.com/artist/' + id + '/top?limit=50';
  else if (mode === 'artists' && q) api = 'https://api.deezer.com/search/artist?limit=8&q=' + encodeURIComponent(q);
  else if (mode === 'apple') api = 'https://itunes.apple.com/search?media=music&entity=song&limit=50&term=' + encodeURIComponent(q || 'top hits');
  else return json(res, 400, { ok: false, error: 'Bad request' });
  const hit = musicCache.get(api);
  if (hit && Date.now() - hit.at < MUSIC_TTL_MS) return json(res, 200, hit.data);
  try {
    const d = await fetchJsonFrom(api);
    let data;
    if (mode === 'apple') data = { ok: true, tracks: (d.results || []).filter(r => r.previewUrl).map(r => ({ id: 'it-' + r.trackId, title: r.trackName, version: '', artist: r.artistName, album: r.collectionName || '', cover: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb'), preview: r.previewUrl, duration: Math.round((r.trackTimeMillis || 0) / 1000), explicit: r.trackExplicitness === 'explicit' })) };
    else if (mode === 'artists') data = { ok: true, artists: (d.data || []).map(a => ({ id: a.id, name: a.name, picture: a.picture_xl || a.picture_big || a.picture_medium || '', fans: a.nb_fan || 0 })) };
    else data = { ok: true, tracks: (d.data || []).map(slimDeezerTrack).filter(Boolean) };
    if (musicCache.size > 500) musicCache.clear();
    musicCache.set(api, { at: Date.now(), data });
    return json(res, 200, data);
  } catch (error) {
    return json(res, 502, { ok: false, error: 'Music catalogue unavailable' });
  }
}

// Optional: with a free YouTube Data API key in YT_API_KEY, "Full song" finds videos reliably.
const videoCache = new Map();
async function handleMusicVideo(req, res, url) {
  if (hitRate(req, 120)) return json(res, 429, { ok: false, error: 'Too many requests' });
  const key = process.env.YT_API_KEY;
  if (!key) return json(res, 200, { ok: false, error: 'No video search configured' });
  const q = String(url.searchParams.get('q') || '').slice(0, 150).trim();
  if (!q) return json(res, 400, { ok: false, error: 'Bad request' });
  const hit = videoCache.get(q.toLowerCase());
  if (hit) return json(res, 200, hit);
  try {
    const d = await fetchJsonFrom('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(key));
    const data = { ok: true, videos: (d.items || []).filter(i => i.id && i.id.videoId).map(i => ({ id: i.id.videoId, title: decodeEntities(i.snippet.title), author: decodeEntities(i.snippet.channelTitle), seconds: 0 })) };
    if (videoCache.size > 3000) videoCache.clear();
    videoCache.set(q.toLowerCase(), data);
    return json(res, 200, data);
  } catch (error) {
    return json(res, 502, { ok: false, error: 'Video search unavailable' });
  }
}

const social = require('./lib/social').makeHandler({ json, readJson, hitRate });
const duel = require('./lib/duel').makeHandler({ json, readJson, hitRate });
const play = require('./lib/play').makeHandler({ json, readJson, hitRate, chessRooms: rooms, roomView });
const likes = require('./lib/likes').makeHandler({ json, readJson, hitRate });
const tiktoks = require('./lib/tiktoks').makeHandler({ json, readJson, hitRate });
const party = require('./lib/party').makeHandler({ json, readJson, hitRate });
const admin = require('./lib/admin').makeHandler({ json, readJson, hitRate, chessRooms: rooms, roomView, sendEvent, broadcast });

// ----- self-hosted open-source games (oss/<game>/...) -----
// They run in a sandboxed frame with no access to the site's storage or logins. A small script is
// added to each game page so games that save scores still work: saves go to the parent page.
const OSS_ROOT = path.join(__dirname, 'oss');
let H5_CATALOG = null;
const ARENA_FILES = { ...Object.fromEntries(
  ['hud_heart_full','hud_heart_half','hud_heart_empty','hud_heart_gold','hud_heart_gold_half','hud_food_full','hud_food_half','hud_food_empty','hud_armor_full','hud_armor_half','hud_armor_empty','hud_xp_back','hud_xp_fill','grass_block_top','grass_block_side','grass_block_side_overlay','dirt','stone','cobblestone','oak_log','oak_log_top','oak_leaves','oak_planks','basalt_side','gravel','mossy_cobblestone','sand','short_grass','cobweb','water_still','steve-wide','golden_apple','totem','splash_potion','potion_overlay','cobweb_icon','steak','shield_base','armor_netherite','armor_diamond','leggings_netherite','leggings_diamond','elytra_wings','elytra','netherite_helmet','netherite_chestplate','netherite_leggings','netherite_boots','diamond_helmet','diamond_chestplate','diamond_leggings','diamond_boots']
    .map(name => ['textures/' + name + '.png', 'image/png'])
), 'index.html': 'text/html; charset=utf-8', 'arena.js': 'text/javascript; charset=utf-8', 'arena.css': 'text/css; charset=utf-8', 'arena.wasm': 'application/wasm', 'thumb.jpg': 'image/jpeg' };
const NIMBUS_FILES = { 'index.html': 'text/html; charset=utf-8', 'draw.js': 'text/javascript; charset=utf-8', 'nimbus.js': 'text/javascript; charset=utf-8', 'nimbus.css': 'text/css; charset=utf-8', 'nimbus.wasm': 'application/wasm', 'kit.bin': 'application/octet-stream', 'thumb.jpg': 'image/jpeg' };
const UNDERCUT_FILES = { 'index.html': 'text/html; charset=utf-8', 'undercut.css': 'text/css; charset=utf-8', 'thumb.jpg': 'image/jpeg', ...Object.fromEntries([...['main', 'three', 'track', 'sim', 'bots', 'race', 'net', 'world', 'light', 'scenery', 'cars', 'fx', 'hud', 'audio', 'ghost', 'ticker'].map(n => [n + '.js', 'text/javascript; charset=utf-8']), ...['formula', 'gt', 'scenery'].map(n => [`models/${n}.glb`, 'model/gltf-binary']), ...['condensed', 'sans'].map(n => [`fonts/${n}.woff2`, 'font/woff2'])]) };
const NIGHTTRAIN_FILES = { 'index.html': 'text/html; charset=utf-8', 'nighttrain.css': 'text/css; charset=utf-8', 'thumb.jpg': 'image/jpeg', ...Object.fromEntries([...['main', 'sim', 'bots', 'crew', 'net', 'draw', 'art', 'land', 'audio'].map(n => [n + '.js', 'text/javascript; charset=utf-8']), ...['poller', 'hammersmith'].map(n => [`fonts/${n}.woff2`, 'font/woff2'])]) };
const AI_FILES = { 'index.html': 'text/html; charset=utf-8', 'ai.js': 'text/javascript; charset=utf-8', 'chat.js': 'text/javascript; charset=utf-8', 'ai.css': 'text/css; charset=utf-8', 'wllama-4.1.0.js': 'text/javascript; charset=utf-8', 'wllama-4.1.0.wasm': 'application/wasm', 'wllama-licence.txt': 'text/plain; charset=utf-8' };
// On Cloudflare the model comes from cf/ai-file.js. Here the browser is sent on to Hugging Face, which blocks workers.dev sites but not this server.
const AI_MODEL = { path: require('./cf/ai-file.js').PATH, from: 'https://huggingface.co/unsloth/gemma-4-E2B-it-qat-GGUF/resolve/66a399f68ddd113b06dff02fca9523e55465d11d/gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf' };
// The AI page may only talk to this site and to Hugging Face, where its model is downloaded from. COOP and COEP let it use every processor core.
const AI_HEADERS = { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' blob: https://huggingface.co https://*.hf.co; frame-ancestors 'none'; base-uri 'self'; form-action 'none'", 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
const OSS_TYPES = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.bmp': 'image/bmp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.eot': 'application/vnd.ms-fontobject', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.tmx': 'application/xml', '.fnt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.glsl': 'text/plain; charset=utf-8', '.obj': 'text/plain; charset=utf-8', '.mtl': 'text/plain; charset=utf-8' };
const OSS_CSP = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; frame-src 'none'; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'none'";
const OSS_SHIM = `<script>(function(){var slug=(location.pathname.split('/')[2]||'');var d={};try{var m=/[#&]nxs=([^&]*)/.exec(location.hash);if(m){d=JSON.parse(decodeURIComponent(m[1]))||{};history.replaceState(null,'',location.pathname+location.search);}}catch(e){}var t=null;function save(){clearTimeout(t);t=setTimeout(function(){try{parent.postMessage({nxOss:slug,data:d},'*')}catch(e){}},300)}function mk(o,persist){return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(o,k)?o[k]:null},setItem:function(k,v){o[String(k)]=String(v);if(persist)save()},removeItem:function(k){delete o[String(k)];if(persist)save()},clear:function(){for(var k in o)delete o[k];if(persist)save()},key:function(i){return Object.keys(o)[i]||null},get length(){return Object.keys(o).length}}}var L=mk(d,true),S=mk({},false);try{Object.defineProperty(window,'localStorage',{value:L,configurable:true})}catch(e){}try{Object.defineProperty(window,'sessionStorage',{value:S,configurable:true})}catch(e){}var ck='';try{Object.defineProperty(document,'cookie',{get:function(){return ck},set:function(v){var p=String(v).split(';')[0];var n=p.split('=')[0].trim();var rest=ck.split('; ').filter(function(x){return x&&x.split('=')[0]!==n});rest.push(p.trim());ck=rest.join('; ')},configurable:true})}catch(e){}try{var OI=window.Image;var NI=function(w,h){var i=arguments.length>1?new OI(w,h):arguments.length?new OI(w):new OI();i.crossOrigin='anonymous';return i};NI.prototype=OI.prototype;window.Image=NI;var ce=document.createElement;document.createElement=function(t){var e=ce.apply(document,arguments);if(/^(img|video)$/i.test(String(t)))e.crossOrigin='anonymous';return e}}catch(e){}})();</script>`;
function serveOssGame(req, res, pathname) {
  const notFound = () => { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); };
  let file = path.normalize(path.join(OSS_ROOT, pathname.slice(5)));
  if (!file.startsWith(OSS_ROOT + path.sep) || /[\\/]\./.test(file.slice(OSS_ROOT.length))) return notFound();
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); try { st = fs.statSync(file); err = null; } catch (e) { err = e; } }
    if (err || !st.isFile()) return notFound();
    const ext = path.extname(file).toLowerCase();
    const type = OSS_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': OSS_CSP, 'Referrer-Policy': 'no-referrer', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400' };
    if (ext === '.html' || ext === '.htm') {
      return fs.readFile(file, 'utf8', (e2, html) => {
        if (e2) return notFound();
        const at = html.search(/<head[^>]*>/i);
        const out = at >= 0 ? html.replace(/<head[^>]*>/i, m => m + OSS_SHIM) : OSS_SHIM + html;
        res.writeHead(200, headers); res.end(out);
      });
    }
    headers['Content-Length'] = st.size;
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
}

// Set MOVED_TO (e.g. https://ls-arcade.lewisseffron1.workers.dev) and the old address shows a
// "we've moved" page with the new link instead of the site.
const MOVED_TO = /^https:\/\/[a-z0-9.-]+$/i.test(process.env.MOVED_TO || '') ? process.env.MOVED_TO : '';
const MOVED_HTML = MOVED_TO ? require('./lib/moved').movedPage(MOVED_TO) : '';

async function handler(req, res) {
  if (MOVED_TO && req.url !== '/healthz') {
    if (/^\/(api\/|events)/.test(String(req.url))) return json(res, 410, { ok: false, error: 'This site has moved to ' + MOVED_TO, moved: MOVED_TO });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'" });
    return res.end(req.method === 'HEAD' ? undefined : MOVED_HTML);
  }
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && pathname === '/healthz') {
      return json(res, 200, { ok: true, service: 'neon-nexus-room-server', rooms: rooms.size });
    }
    if (req.method === 'GET' && pathname === '/events') return handleEvents(req, res, url);
    if (req.method === 'GET' && pathname === '/api/radio/nowplaying') return await handleNowPlaying(req, res, url);
    if (req.method === 'GET' && pathname === '/api/music') return await handleMusic(req, res, url);
    if (req.method === 'GET' && pathname === '/api/music/video') return await handleMusicVideo(req, res, url);
    if (req.method === 'GET' && pathname === '/api/music/caps') return json(res, 200, { ok: true, video: !!process.env.YT_API_KEY });
    if (req.method === 'GET' && (pathname === '/sw.js' || pathname === '/manifest.webmanifest' || /^\/icons\/[a-z0-9-]+\.png$/.test(pathname))) {
      const file = path.join(__dirname, pathname === '/sw.js' ? 'sw.js' : pathname === '/manifest.webmanifest' ? 'manifest.webmanifest' : path.join('icons', path.basename(pathname)));
      const type = pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : pathname.endsWith('.png') ? 'image/png' : 'application/manifest+json';
      return fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': pathname === '/sw.js' ? 'no-cache' : 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' });
        res.end(data);
      });
    }
    if (req.method === 'GET' && /^\/flags\/[a-z]{2}\.svg$/.test(pathname)) {
      const file = path.join(__dirname, 'flags', path.basename(pathname));
      return fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=2592000', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Content-Type-Options': 'nosniff' });
        res.end(data);
      });
    }

    const own = (req.method === 'GET' || req.method === 'HEAD') && /^\/(arena|nimbus|undercut|nighttrain|ai)(\/|$)/.exec(pathname);
    if (own) {
      // the games made for this site and the AI page (arena/web, nimbus/web, undercut/web, nighttrain/web, ai/web). Only these files are served.
      const game = own[1];
      if (pathname === '/' + game) { res.writeHead(301, { Location: `/${game}/` }); return res.end(); }
      const name = pathname.slice(game.length + 2) || 'index.html';
      if (pathname === AI_MODEL.path) { res.writeHead(302, { Location: AI_MODEL.from }); return res.end(); }
      const files = { arena: ARENA_FILES, nimbus: NIMBUS_FILES, undercut: UNDERCUT_FILES, nighttrain: NIGHTTRAIN_FILES, ai: AI_FILES }[game], type = Object.hasOwn(files, name) && files[name];
      if (!type) return json(res, 404, { ok: false, error: 'Not found.' });
      return fs.readFile(path.join(__dirname, game, 'web', name), (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
        const head = { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'none'", ...(game === 'ai' && AI_HEADERS) };
        const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) && name !== 'index.html' && !/\.(jpg|woff2)$/.test(name);
        const body = gz ? zlib.gzipSync(data) : data;
        if (gz) { head['Content-Encoding'] = 'gzip'; head['Vary'] = 'Accept-Encoding'; }
        res.writeHead(200, head);
        res.end(req.method === 'HEAD' ? undefined : body);
      });
    }
    if (req.method === 'GET' && pathname === '/games/html5games.json') {
      // the html5games.com (Famobi) catalogue: read once, kept zipped in memory
      if (!H5_CATALOG) {
        try { H5_CATALOG = { raw: fs.readFileSync(path.join(__dirname, 'catalog', 'html5games.json')), type: 'application/json; charset=utf-8', cache: 'public, max-age=3600' }; }
        catch (e) { return json(res, 404, { ok: false, error: 'Catalogue missing.' }); }
      }
      return sendText(req, res, H5_CATALOG);
    }
    if (req.method === 'OPTIONS' && pathname.startsWith('/oss/')) {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': String(req.headers['access-control-request-headers'] || '').replace(/[^\w, -]/g, '').slice(0, 200), 'Access-Control-Max-Age': '86400' });
      return res.end();
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/oss/')) return serveOssGame(req, res, pathname);
    if (await admin(req, res, url, pathname)) return;
    if (await social(req, res, url, pathname)) return;
    if (await duel(req, res, url, pathname)) return;
    if (await play(req, res, url, pathname)) return;
    if (await party(req, res, url, pathname)) return;
    if (await likes(req, res, url, pathname)) return;
    if (await tiktoks(req, res, url, pathname)) return;
    if (req.method === 'POST' && pathname.startsWith('/api/')) {
      return await handleApi(req, res, pathname);
    }

    if (req.method === 'GET' && SITE.has(pathname)) return sendText(req, res, SITE.get(pathname));

    if (req.method === 'GET' && pathname === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    return json(res, 404, { ok: false, error: 'Not found.' });
  } catch (error) {
    if (res.headersSent) {
      try { res.end(); } catch {}
    } else {
      json(res, error.status || 500, { ok: false, error: error.message || 'Internal server error.' });
    }
    if (!error.status) console.error('Request error:', error);
  }
}

host.every(30 * 60 * 1000, cleanupRooms);
module.exports = { handler, rooms, OSS_SHIM, OSS_CSP, AI_FILES, AI_HEADERS };

// On Cloudflare, cf/worker.js imports the handler; everything below is for Node only.
if (host.platform === 'node') {
const site = require('./src/build.js').build();
for (const [url, raw] of Object.entries({ '/': site.page, '/index.html': site.page, '/ls-arcade.html': site.single })) SITE.set(url, { raw, type: 'text/html; charset=utf-8', cache: 'no-cache' });
for (const f of ['room', 'peer']) SITE.set(`/${f}.js`, { raw: fs.readFileSync(path.join(__dirname, `src/js-${f}.js`), 'utf8'), type: 'text/javascript; charset=utf-8', cache: 'no-cache' }); // for the games that are pages of their own
for (const [url, raw] of Object.entries(site.files)) SITE.set(url, { raw, type: url.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8', cache: 'public, max-age=31536000, immutable' });

// the admin's settings first, then the rooms (a party game needs the blocked words); visitors wait until both are there
const ready = host.start().then(() => keep.folder(path.join(require('./lib/store').dir, 'rooms')));
const server = http.createServer((req, res) => ready.then(() => handler(req, res)));
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, HOST, () => console.log(`LS Arcade server listening on http://${HOST}:${PORT}`));

process.on('SIGTERM', () => {
  console.log('Shutting down room server…');
  keep.flush();
  for (const room of rooms.values()) {
    for (const response of room.clients.values()) {
      try { response.end(); } catch {}
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
});
}
