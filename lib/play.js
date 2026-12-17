'use strict';
/**
 * Online rooms for 2-player games (Pong, Four in a Row) and a simple "who's online" list.
 * Rooms relay small JSON messages between the two players over Server-Sent Events.
 * The online list shows only usernames/nicknames and what someone is doing, never IP addresses.
 */
const crypto = require('node:crypto');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GAMES = new Set(['pong', 'four']);
const rooms = new Map();
const online = new Map(); // device -> { name, doing, last }
const ONLINE_TTL = 75 * 1000;

const clean = (v, n = 16) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const code5 = () => { let c; do { c = Array.from({ length: 5 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join(''); } while (rooms.has(c)); return c; };
const send = (res, ev, data) => { try { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} };
const view = r => ({ code: r.code, game: r.game, players: r.players.map((p, i) => ({ seat: i, name: p.name, connected: r.clients.has(p.token) })) });
const roomcast = r => { for (const res of r.clients.values()) send(res, 'room', view(r)); };
setInterval(() => {
  const now = Date.now();
  for (const [c, r] of rooms) if (now - r.active > 2 * 3600 * 1000) { for (const res of r.clients.values()) try { res.end(); } catch {} rooms.delete(c); }
  for (const [d, o] of online) if (now - o.last > ONLINE_TTL) online.delete(d);
}, 30 * 1000).unref();

function makeHandler({ json, readJson, hitRate }) {
  return async function handlePlay(req, res, url, pathname) {
    if (!pathname.startsWith('/api/play/') && !pathname.startsWith('/api/online')) return false;
    try {
      // ----- who's online -----
      if (pathname === '/api/online' && req.method === 'POST') {
        if (hitRate(req, 30, 'online')) return json(res, 429, { ok: false }), true;
        const body = await readJson(req);
        const device = /^[a-f0-9]{16,32}$/.test(String(body.device || '')) ? body.device : null;
        if (device) { online.set(device, { name: clean(body.name) || 'Guest', doing: clean(body.doing, 32), last: Date.now() }); if (online.size > 20000) online.clear(); }
        return json(res, 200, { ok: true, count: online.size }), true;
      }
      if (pathname === '/api/online' && req.method === 'GET') {
        const now = Date.now();
        const people = [...online.values()].filter(o => now - o.last < ONLINE_TTL).sort((a, b) => b.last - a.last).slice(0, 100).map(o => ({ name: o.name, doing: o.doing }));
        return json(res, 200, { ok: true, count: people.length, people }), true;
      }
      // ----- game rooms -----
      if (req.method === 'GET' && pathname === '/api/play/events') {
        const r = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
        const token = String(url.searchParams.get('token') || '');
        if (!r || !r.players.some(p => p.token === token)) return json(res, 404, { ok: false, error: 'Room not found.' }), true;
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 2000\n\n');
        const old = r.clients.get(token); if (old) try { old.end(); } catch {}
        r.clients.set(token, res); r.active = Date.now();
        roomcast(r);
        const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000); if (hb.unref) hb.unref();
        req.on('close', () => { clearInterval(hb); if (r.clients.get(token) === res) { r.clients.delete(token); roomcast(r); } });
        return true;
      }
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }), true;
      if (pathname === '/api/play/send') {
        if (hitRate(req, 3000, 'playsend')) return json(res, 429, { ok: false, error: 'Too fast' }), true;
        const body = await readJson(req, 4096);
        const r = rooms.get(String(body.code || '').toUpperCase());
        const me = r && r.players.find(p => p.token === String(body.token || ''));
        if (!r || !me) return json(res, 404, { ok: false, error: 'Room not found.' }), true;
        r.active = Date.now();
        const msg = { from: r.players.indexOf(me), data: body.data };
        for (const p of r.players) if (p !== me) { const c = r.clients.get(p.token); if (c) send(c, 'msg', msg); }
        return json(res, 200, { ok: true }), true;
      }
      if (hitRate(req, 60, 'playroom')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
      const body = await readJson(req);
      if (pathname === '/api/play/create') {
        if (!GAMES.has(body.game)) return json(res, 400, { ok: false, error: 'Unknown game.' }), true;
        if (rooms.size > 3000) return json(res, 503, { ok: false, error: 'Too many rooms right now.' }), true;
        const r = { code: code5(), game: body.game, players: [], clients: new Map(), active: Date.now() };
        const token = crypto.randomBytes(24).toString('hex');
        r.players.push({ token, name: clean(body.name) || 'Player 1' });
        rooms.set(r.code, r);
        return json(res, 200, { ok: true, code: r.code, token, seat: 0, room: view(r) }), true;
      }
      const r = rooms.get(String(body.code || '').trim().toUpperCase());
      if (pathname === '/api/play/join') {
        if (!r) return json(res, 404, { ok: false, error: 'No room with that code.' }), true;
        if (body.game && r.game !== body.game) return json(res, 409, { ok: false, error: `That code is for ${r.game === 'pong' ? 'Pong' : 'Four in a Row'}.` }), true;
        if (r.players.length >= 2) return json(res, 409, { ok: false, error: 'That room is full.' }), true;
        const token = crypto.randomBytes(24).toString('hex');
        r.players.push({ token, name: clean(body.name) || 'Player 2' });
        r.active = Date.now(); roomcast(r);
        return json(res, 200, { ok: true, code: r.code, token, seat: 1, room: view(r) }), true;
      }
      if (pathname === '/api/play/leave') {
        const me = r && r.players.find(p => p.token === String(body.token || ''));
        if (r && me) { const c = r.clients.get(me.token); if (c) try { c.end(); } catch {} r.clients.delete(me.token); r.players = r.players.filter(p => p !== me); if (!r.players.length) rooms.delete(r.code); else roomcast(r); }
        return json(res, 200, { ok: true }), true;
      }
      return json(res, 404, { ok: false, error: 'Not found' }), true;
    } catch (e) { json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong.' }); return true; }
  };
}
module.exports = { makeHandler };
