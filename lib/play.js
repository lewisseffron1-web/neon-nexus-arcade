'use strict';
/**
 * Online rooms for Pong and Four in a Row (2 players), Nimbus Nine golf and Undercut racing (up to 8), Night Train (up to 4), and a simple "who's online" list.
 * Rooms relay small JSON messages between the players over Server-Sent Events.
 * The online list shows only usernames/nicknames and what someone is doing, never IP addresses.
 */
const crypto = require('node:crypto');
const store = require('./store');
const host = require('./host');
const { Rooms } = require('./keep');
const { clientIp, netTag, wifi, partialIp, banFor } = require('./net');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GAMES = new Map([['pong', 'Pong'], ['four', 'Four in a Row'], ['nimbus', 'Nimbus Nine'], ['undercut', 'Undercut'], ['nighttrain', 'Night Train']]);
const CROWD = { nimbus: 8, undercut: 8, nighttrain: 4 }, crowded = g => Object.hasOwn(CROWD, g); // games for a crowd, where people can join part-way
const ended = r => r.history.some(m => m.data && m.data.t === 'end');
const inPlay = (r, seat) => !ended(r) && r.history.some(m => m.data && (m.data.t === 'done' && m.from === seat || m.data.t === 'go' && Array.isArray(m.data.g) && m.data.g.some(e => e && e.seat === seat)));
// a room as plain data and back again: without its connections and timers (duels too)
const pack = ({ clients, spectators, quick, ...r }) => ({ ...r, players: r.players.map(({ timer, ...p }) => p) });
const unpack = d => ({ ...d, players: [...d.players], clients: new Map(), spectators: new Set(), quick: new Map() });
const rooms = new Rooms('play', pack, unpack);
const online = new Map(); // device -> { name, doing, last }
const ONLINE_TTL = 75 * 1000;

const clean = (v, n = 16) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const code5 = () => { let c; do { c = Array.from({ length: 5 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join(''); } while (rooms.has(c)); return c; };
const send = (res, ev, data) => { try { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} };
const adminsWatching = r => [...r.spectators].filter(s => !s.friend).length; // friends from the party don't set off the "an admin is watching" sign
const view = r => ({ code: r.code, game: r.game, watching: adminsWatching(r), players: r.players.map(p => ({ seat: p.seat, name: p.name, connected: r.clients.has(p.token) })) });
const soFar = r => ({ history: r.history, latest: r.latest });
const roomcast = r => { const v = view(r); for (const res of r.clients.values()) send(res, 'room', v); for (const res of r.spectators) send(res, 'room', v); };
// Someone who drops out keeps their seat for a minute, for as long as the other player is there waiting.
const HOLD_MS = 60000 / (Number(process.env.PARTY_SPEED) || 1);
function hold(r, p, drop) {
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { if (r.players.includes(p) && !r.clients.has(p.token) && r.players.some(o => r.clients.has(o.token))) drop(r, p); }, HOLD_MS);
  if (p.timer && p.timer.unref) p.timer.unref();
}
// p is here now: their seat is safe, and the clock starts for anyone who isn't back yet
function arrived(r, p, drop) { clearTimeout(p.timer); for (const o of r.players) if (!r.clients.has(o.token)) hold(r, o, drop); }
const shut = ws => { try { ws.close(1000, 'bye'); } catch {} };
const endStreams = r => { for (const s of r.spectators) try { s.end(); } catch {} };
function dropPlayer(r, p) {
  clearTimeout(p.timer);
  const c = r.clients.get(p.token); r.clients.delete(p.token); if (c) try { c.end(); } catch {}
  const q = r.quick && r.quick.get(p.token); if (q) { r.quick.delete(p.token); shut(q); }
  r.players = r.players.filter(x => x !== p);
  if (r.players.length) { roomcast(r); rooms.touch(r); } else { rooms.delete(r.code); endStreams(r); }
}
// The quick lane of Undercut and Night Train: where things are right now, many times a second, to the seats named in `to`.
// On Cloudflare 20 messages over a WebSocket count as one request. Everything else still goes through /api/play/send.
// shortcut: only cf/worker.js has WebSockets, a plain node server.js refuses them and browsers go on with posts.
function fast(params, ws) {
  const r = rooms.get(String(params.get('code') || '').toUpperCase()), me = r && crowded(r.game) && r.players.find(p => p.token === String(params.get('token') || ''));
  if (!me) { shut(ws); return { message() {}, closed() {} }; }
  const old = r.quick.get(me.token); r.quick.set(me.token, ws); if (old) shut(old);
  let since = Date.now(), count = 0;
  return {
    message(d) {
      const now = Date.now(); if (now - since > 1000) { since = now; count = 0; }
      if (r.quick.get(me.token) !== ws || ++count > 40 || typeof d !== 'string' || d.length > 8000) return; // floods and junk
      let m; try { m = JSON.parse(d); } catch { return; }
      if (!m || !Array.isArray(m.to) || !m.d || m.d.t !== 's') return;
      r.active = now; const msg = { from: me.seat, data: m.d }, text = JSON.stringify(msg);
      for (const p of r.players) if (p !== me && m.to.includes(p.seat)) { const q = r.quick.get(p.token), c = r.clients.get(p.token); if (q) try { q.send(text); } catch {} else if (c) send(c, 'msg', msg); }
    },
    closed() { if (r.quick.get(me.token) === ws) r.quick.delete(me.token); }
  };
}
function openStream(req, res, onClose) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000); if (hb.unref) hb.unref();
  req.on('close', () => { clearInterval(hb); onClose(); });
}
host.every(30 * 1000, () => {
  const now = Date.now();
  for (const [c, r] of rooms) if (now - r.active > 2 * 3600 * 1000) { for (const res of r.clients.values()) try { res.end(); } catch {} rooms.delete(c); }
  for (const [d, o] of online) if (now - o.last > ONLINE_TTL) online.delete(d);
});

// site-wide announcement and maintenance mode, set from the admin page
const status = { announce: '', announceUntil: 0, announceStyle: 'full', announceId: 0, maintenance: false, maintenanceMsg: '', off: {}, signupsOff: false, onlineOff: false, picsOff: false, words: [] };
// keep admin settings across restarts (and redeploys when Upstash is set up)
host.onStart(() => store.get('admin:status').then(s => { if (s && typeof s === 'object') Object.assign(status, s); }).catch(() => {}));
function saveStatus() { return store.set('admin:status', status).catch(() => {}); }
function siteStatus() { const on = status.announceUntil > Date.now(); return { announce: on ? status.announce : '', announceStyle: status.announceStyle, announceId: on ? status.announceId : 0, maintenance: status.maintenance, maintenanceMsg: status.maintenanceMsg, off: status.off || {}, signupsOff: !!status.signupsOff, onlineOff: !!status.onlineOff }; }
// names containing a word the admin blocked
function nameBlocked(n) { const s = String(n || '').toLowerCase().replace(/[\s_.-]/g, ''); return (status.words || []).some(w => w && s.includes(w)); }
// one-off things the admin sends to one device (a message, refresh, go home); picked up on the next online ping
const inbox = new Map(); // device -> [{ type, text }]
function sendTo(device, cmd) { const q = inbox.get(device) || []; q.push(cmd); inbox.set(device, q.slice(-5)); }
const ONLINE_OFF = 'Online play is switched off right now.';
function makeHandler({ json, readJson, hitRate, chessRooms, roomView }) {
  return async function handlePlay(req, res, url, pathname) {
    if (!pathname.startsWith('/api/play/') && !pathname.startsWith('/api/online') && pathname !== '/api/status') return false;
    try {
      // ----- who's online -----
      if (pathname === '/api/online' && req.method === 'POST') {
        if (hitRate(req, 120, 'online')) return json(res, 429, { ok: false }), true;
        const body = await readJson(req);
        const device = /^[a-f0-9]{16,32}$/.test(String(body.device || '')) ? body.device : null;
        const ip = clientIp(req);
        if (device) {
          const day = new Date().toISOString().slice(0, 10);
          if (!online.has(device) && await store.setNew('seen:' + day + ':' + device, 1)) { await store.expire('seen:' + day + ':' + device, 2 * 86400); await store.hincr('stats:' + day, 'visitors'); await store.expire('stats:' + day, 60 * 86400); }
          const nm = clean(body.name) || 'Guest';
          const signedIn = await require('./social').authUser(req); // checked, so invites reach the real account
          online.set(device, { name: nameBlocked(nm) ? 'Guest' : nm, doing: clean(body.doing, 32), last: Date.now(), net: netTag(ip), ip: partialIp(ip), account: !!body.account, user: signedIn ? signedIn.name : null });
          if (online.size > 20000) online.clear();
        }
        const banned = await banFor(req, body.account ? body.name : null);
        const cmds = device ? inbox.get(device) : null; if (cmds) inbox.delete(device);
        return json(res, 200, { ok: true, count: online.size, status: siteStatus(), banned: banned ? (banned.reason || true) : false, cmds: cmds || undefined }), true;
      }
      if (pathname === '/api/status' && req.method === 'GET') return json(res, 200, { ok: true, ...siteStatus() }), true;
      if (pathname === '/api/online' && req.method === 'GET') {
        const now = Date.now();
        const people = [...online.values()].filter(o => now - o.last < ONLINE_TTL).sort((a, b) => b.last - a.last).slice(0, 100).map(o => ({ name: o.user || o.name, doing: o.doing, account: !!o.user }));
        return json(res, 200, { ok: true, count: people.length, people }), true;
      }
      // ----- game rooms -----
      if (req.method === 'GET' && pathname === '/api/play/events') {
        const r = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
        const token = String(url.searchParams.get('token') || ''), me = r && r.players.find(p => p.token === token);
        if (!me) return json(res, 404, { ok: false, error: 'Room not found.' }), true;
        if (url.searchParams.has('check')) return json(res, 200, { ok: true }), true; // a browser that lost its connection asks if it can come back
        openStream(req, res, () => { if (r.clients.get(token) === res) { r.clients.delete(token); hold(r, me, dropPlayer); roomcast(r); } });
        const old = r.clients.get(token); if (old) { send(old, 'out', {}); try { old.end(); } catch {} }
        r.clients.set(token, res); r.active = Date.now(); arrived(r, me, dropPlayer);
        roomcast(r);
        send(res, 'init', soFar(r)); // everything that happened, so a refresh or a dropped connection catches up
        return true;
      }
      // the rest of a party can watch the one on one being played in it
      if (req.method === 'GET' && pathname === '/api/play/watch') {
        if (hitRate(req, 60, 'watch')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const p = require('./party').parties.get(String(url.searchParams.get('party') || '').toUpperCase());
        const v = p && p.members.some(m => m.token === String(url.searchParams.get('token') || '')) && p.versus;
        const duel = require('./duel'), kind = v && (v.game === 'chess' ? chessRooms : GAMES.has(v.game) ? rooms : duel.duels), r = kind && kind.get(v.code);
        if (!r) return json(res, 404, { ok: false, error: 'That game has ended.' }), true;
        if (url.searchParams.has('check')) return json(res, 200, { ok: true }), true;
        openStream(req, res, () => r.spectators.delete(res));
        res.friend = true; r.spectators.add(res);
        if (kind === chessRooms) send(res, 'snapshot', roomView(r)); else if (kind === rooms) send(res, 'init', { room: view(r), ...soFar(r) }); else send(res, 'state', duel.view(r));
        return true;
      }
      // races started on the same Wi-Fi: the same public address means the same home, school or office
      if (req.method === 'GET' && pathname === '/api/play/near') {
        if (hitRate(req, 240, 'near')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const net = wifi(clientIp(req)), game = url.searchParams.get('game'), list = status.onlineOff ? [] : [...rooms.values()].filter(r => r.net === net && r.game === game && crowded(game) && r.clients.size && r.players.length < CROWD[game]);
        return json(res, 200, { ok: true, rooms: list.slice(0, 12).map(r => ({ code: r.code, players: r.players.map(p => p.name), racing: r.history.some(m => m.data && m.data.t === 'go') && !ended(r) })) }), true;
      }
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }), true;
      if (pathname === '/api/play/send') {
        if (hitRate(req, 3000, 'playsend')) return json(res, 429, { ok: false, error: 'Too fast' }), true;
        const body = await readJson(req, 4096);
        const r = rooms.get(String(body.code || '').toUpperCase());
        const me = r && r.players.find(p => p.token === String(body.token || ''));
        if (!r || !me) return json(res, 404, { ok: false, error: 'Room not found.' }), true;
        r.active = Date.now();
        const id = typeof body.id === 'string' ? body.id.slice(0, 12) : undefined; // sent again because the answer got lost: it counts once
        if (id && me.last === id) return json(res, 200, { ok: true }), true;
        if (id) me.last = id;
        const msg = { from: me.seat, data: body.data, id };
        if (body.data && body.data.t === 'rtc') { // two browsers setting up a direct line: only for the one it's addressed to, and not worth remembering
          const to = r.players.find(p => p.seat === body.data.to && p !== me), c = to && r.clients.get(to.token); if (c) send(c, 'msg', msg);
          return json(res, 200, { ok: true }), true;
        }
        for (const p of r.players) if (p !== me) { const c = r.clients.get(p.token); if (c) send(c, 'msg', msg); }
        for (const s of r.spectators) send(s, 'msg', msg);
        const t = body.data && body.data.t;
        if (t === 'reset') r.history = []; // a new game: the old moves don't matter any more
        if (t !== 's' && t !== 'p') { r.history.push(msg); if (r.history.length > 300) r.history.shift(); rooms.touch(r); }
        else {
          const key = t === 's' ? 'state' : 'paddle' + msg.from, score = m => m ? m.data.sc + '' + m.data.over : '';
          if (score(r.latest[key]) !== score(msg)) rooms.touch(r); // Pong's score is worth saving, where the ball is isn't
          r.latest[key] = msg;
        }
        return json(res, 200, { ok: true }), true;
      }
      if (hitRate(req, 60, 'playroom')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
      const body = await readJson(req);
      if ((pathname === '/api/play/create' || pathname === '/api/play/join') && status.onlineOff) return json(res, 403, { ok: false, error: ONLINE_OFF }), true;
      if ((pathname === '/api/play/create' || pathname === '/api/play/join') && await banFor(req)) return json(res, 403, { ok: false, error: 'You have been banned from online play.' }), true;
      if (pathname === '/api/play/create') {
        if (!GAMES.has(body.game)) return json(res, 400, { ok: false, error: 'Unknown game.' }), true;
        if (rooms.size > 3000) return json(res, 503, { ok: false, error: 'Too many rooms right now.' }), true;
        const r = { code: code5(), game: body.game, net: wifi(clientIp(req)), players: [], clients: new Map(), spectators: new Set(), quick: new Map(), history: [], latest: {}, active: Date.now(), created: Date.now() };
        { const day = new Date().toISOString().slice(0, 10); await store.hincr('stats:' + day, 'games'); await store.expire('stats:' + day, 60 * 86400); }
        const token = crypto.randomBytes(24).toString('hex');
        r.players.push({ token, seat: 0, name: clean(body.name) || 'Player 1' });
        rooms.set(r.code, r); rooms.touch(r);
        return json(res, 200, { ok: true, code: r.code, token, seat: 0, room: view(r) }), true;
      }
      const r = rooms.get(String(body.code || '').trim().toUpperCase());
      if (pathname === '/api/play/join') {
        if (!r) return json(res, 404, { ok: false, error: 'No room with that code.' }), true;
        if (body.game && r.game !== body.game) return json(res, 409, { ok: false, error: `That code is for ${GAMES.get(r.game)}.` }), true;
        const crowd = crowded(r.game);
        if (r.players.length >= (crowd ? CROWD[r.game] : 2)) return json(res, 409, { ok: false, error: 'That room is full.' }), true;
        const token = crypto.randomBytes(24).toString('hex');
        // golf scores and racing cars belong to a seat, so take the lowest free one that isn't in the game being played
        const used = s => r.players.some(p => p.seat === s) || crowd && inPlay(r, s);
        let seat = 0; while (used(seat)) seat++;
        if (crowd && seat >= CROWD[r.game]) return json(res, 409, { ok: false, error: 'That game is full. Join when they start the next one.' }), true;
        const me = { token, seat, name: clean(body.name) || 'Player 2' };
        r.players.push(me); r.players.sort((a, b) => a.seat - b.seat); hold(r, me, dropPlayer);
        if (!crowd) { r.history = []; r.latest = {}; } // a new opponent means a new game, but golfers and racers can join part-way
        r.active = Date.now(); rooms.touch(r); roomcast(r); for (const c of r.clients.values()) send(c, 'init', soFar(r));
        return json(res, 200, { ok: true, code: r.code, token, seat: me.seat, room: view(r) }), true;
      }
      if (pathname === '/api/play/leave') {
        const me = r && r.players.find(p => p.token === String(body.token || ''));
        if (me) dropPlayer(r, me);
        return json(res, 200, { ok: true }), true;
      }
      return json(res, 404, { ok: false, error: 'Not found' }), true;
    } catch (e) { json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong.' }); return true; }
  };
}
module.exports = { GAMES, makeHandler, fast, rooms, online, status, view, roomcast, saveStatus, nameBlocked, sendTo, ONLINE_OFF, pack, unpack, hold, arrived, openStream, endStreams, adminsWatching };
