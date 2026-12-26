'use strict';
/**
 * Live 1v1 duels for the Flag game and Off the Radar.
 * Both players get the same seed (so the same flags or questions), progress is pushed to the
 * server and relayed to the other player over Server-Sent Events.
 */
const crypto = require('node:crypto');
const store = require('./store');
const host = require('./host');
const { banFor } = require('./net');
const { Rooms } = require('./keep');
const { pack, unpack, hold, arrived, openStream, endStreams, adminsWatching } = require('./play');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GAMES = { flags: { rounds: 10, maxScore: 60 }, radar: { rounds: 7, maxScore: 700 } };
const duels = new Rooms('duel', pack, unpack);

const cleanName = v => String(v || 'Player').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
const code5 = () => { let c; do { c = Array.from({ length: 5 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join(''); } while (duels.has(c)); return c; };
const view = d => ({ code: d.code, game: d.game, watching: adminsWatching(d), rounds: GAMES[d.game].rounds, seed: d.seed, state: d.state, startAt: d.startAt, round: d.round,
  players: d.players.map(p => ({ seat: p.seat, name: p.name, score: p.score, index: p.index, done: p.done, connected: d.clients.has(p.token) })) });
function send(res, ev, data) { try { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} }
function broadcast(d, ev = 'state') { const v = view(d); for (const res of d.clients.values()) send(res, ev, v); for (const res of d.spectators) send(res, ev, v); }
// someone left, or was away for more than a minute. A finished duel keeps its result on screen.
function dropPlayer(d, p) {
  clearTimeout(p.timer);
  const c = d.clients.get(p.token); d.clients.delete(p.token); if (c) try { c.end(); } catch {}
  d.players = d.players.filter(x => x !== p);
  if (!d.players.length) { duels.delete(d.code); endStreams(d); return; }
  if (d.state !== 'waiting' && d.state !== 'over') d.state = 'left';
  duels.touch(d); broadcast(d);
}
function startRound(d) {
  d.seed = crypto.randomInt(1, 2 ** 31 - 1); d.round++;
  d.players.forEach(p => { p.score = 0; p.index = 0; p.done = false; });
  d.state = 'countdown'; d.startAt = Date.now() + 4000; duels.touch(d);
  broadcast(d);
}
host.every(10 * 60 * 1000, () => { const now = Date.now(); for (const [c, d] of duels) if (now - d.active > 2 * 3600 * 1000) { for (const r of d.clients.values()) try { r.end(); } catch {} duels.delete(c); } });

function makeHandler({ json, readJson, hitRate }) {
  return async function handleDuel(req, res, url, pathname) {
    if (!pathname.startsWith('/api/duel/')) return false;
    try {
      if (req.method === 'GET' && pathname === '/api/duel/events') {
        const d = duels.get(String(url.searchParams.get('code') || '').toUpperCase());
        const token = String(url.searchParams.get('token') || ''), me = d && d.players.find(p => p.token === token);
        if (!me) return json(res, 404, { ok: false, error: 'Duel not found.' }), true;
        if (url.searchParams.has('check')) return json(res, 200, { ok: true }), true;
        openStream(req, res, () => { if (d.clients.get(token) === res) { d.clients.delete(token); hold(d, me, dropPlayer); broadcast(d); } });
        const old = d.clients.get(token); if (old) { send(old, 'out', {}); try { old.end(); } catch {} }
        d.clients.set(token, res); d.active = Date.now(); arrived(d, me, dropPlayer);
        broadcast(d);
        return true;
      }
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }), true;
      if (hitRate(req, 240, 'duel')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
      const body = await readJson(req);
      if (pathname === '/api/duel/create') {
        if (!GAMES[body.game]) return json(res, 400, { ok: false, error: 'Pick a game.' }), true;
        if (duels.size > 3000) return json(res, 503, { ok: false, error: 'Too many duels right now. Try again soon.' }), true;
        if (require('./play').status.onlineOff) return json(res, 403, { ok: false, error: require('./play').ONLINE_OFF }), true;
        if (await banFor(req)) return json(res, 403, { ok: false, error: 'You have been banned from online play.' }), true;
        const d = { code: code5(), game: body.game, seed: 0, round: 0, state: 'waiting', startAt: 0, players: [], clients: new Map(), spectators: new Set(), active: Date.now(), created: Date.now() };
        { const day = new Date().toISOString().slice(0, 10); await store.hincr('stats:' + day, 'games'); await store.expire('stats:' + day, 60 * 86400); }
        const token = crypto.randomBytes(24).toString('hex');
        d.players.push({ token, seat: 0, name: cleanName(body.name), score: 0, index: 0, done: false });
        duels.set(d.code, d); duels.touch(d);
        return json(res, 200, { ok: true, code: d.code, token, you: 0, view: view(d) }), true;
      }
      const d = duels.get(String(body.code || '').trim().toUpperCase());
      if (pathname === '/api/duel/join') {
        if (!d) return json(res, 404, { ok: false, error: 'No duel with that code. Check it and try again.' }), true;
        if (d.players.length >= 2) return json(res, 409, { ok: false, error: 'That duel already has two players.' }), true;
        if (require('./play').status.onlineOff) return json(res, 403, { ok: false, error: require('./play').ONLINE_OFF }), true;
        if (await banFor(req)) return json(res, 403, { ok: false, error: 'You have been banned from online play.' }), true;
        const token = crypto.randomBytes(24).toString('hex');
        const me = { token, seat: d.players.some(p => p.seat === 0) ? 1 : 0, name: cleanName(body.name), score: 0, index: 0, done: false };
        d.players.push(me); d.players.sort((a, b) => a.seat - b.seat); hold(d, me, dropPlayer);
        d.active = Date.now();
        startRound(d);
        return json(res, 200, { ok: true, code: d.code, token, you: me.seat, view: view(d) }), true;
      }
      const me = d && d.players.find(p => p.token === String(body.token || ''));
      if (!d || !me) return json(res, 404, { ok: false, error: 'Duel not found.' }), true;
      d.active = Date.now();
      if (pathname === '/api/duel/progress') {
        const g = GAMES[d.game];
        const idx = Math.max(0, Math.min(g.rounds, Number(body.index) || 0)), score = Math.max(0, Math.min(g.maxScore, Number(body.score) || 0));
        if (d.state !== 'playing' && !(d.state === 'countdown' && Date.now() >= d.startAt - 500)) return json(res, 409, { ok: false, error: 'Not playing.' }), true;
        if (d.state === 'countdown') d.state = 'playing';
        me.index = Math.max(me.index, idx); me.score = score; me.done = !!body.done || me.index >= g.rounds;
        if (d.players.length === 2 && d.players.every(p => p.done)) d.state = 'over';
        duels.touch(d);
        broadcast(d);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/duel/rematch') {
        if (d.players.length < 2) return json(res, 409, { ok: false, error: 'Waiting for an opponent.' }), true;
        if (d.state !== 'over') return json(res, 409, { ok: false, error: 'Finish this round first.' }), true;
        startRound(d);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/duel/leave') {
        dropPlayer(d, me);
        return json(res, 200, { ok: true }), true;
      }
      return json(res, 404, { ok: false, error: 'Not found' }), true;
    } catch (e) { json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong.' }); return true; }
  };
}
module.exports = { makeHandler, duels, view, broadcast };
