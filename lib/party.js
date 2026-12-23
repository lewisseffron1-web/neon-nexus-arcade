'use strict';
/**
 * Parties: up to 8 signed-in friends who stay together from game to game.
 * Every party game runs here, on the server. Each player is sent only their own view of it, so
 * secret words, hands and roles never reach the other browsers. Updates go out over Server-Sent
 * Events; everything a player does comes in as a small POST (see lib/party/README.md).
 */
const crypto = require('node:crypto');
const store = require('./store');
const play = require('./play');
const social = require('./social');
const { banFor } = require('./net');

const GAMES = Object.fromEntries(require('./party/index').map(g => [g.id, g]));
const VERSUS = new Set(['chess', 'four', 'pong', 'arena', 'flags', 'radar']); // two-player games with rooms of their own
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SPEED = Number(process.env.PARTY_SPEED) || 1; // the tests run party games faster
const MAX = 8, HOLD_MS = 60000, HOST_HOLD_MS = 15000;
const POINTS = [10, 7, 5, 4, 3, 2, 1, 1];
const parties = new Map(); // code -> party
const pinged = new Map(); // 'from>to' -> when, so nobody can be flooded with invites

const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
// an avatar is one emoji: a few code points, no letters
const avatarOf = v => { const s = String(v || ''); return s.length <= 14 && /^[^\w\s<>&"'`]+$/.test(s) ? s : '🦊'; };
const colorOf = v => Number.isInteger(v) && v >= 0 && v < 8 ? v : 0;
const levelOf = v => Math.max(1, Math.min(999, Math.floor(Number(v)) || 1));
const code5 = () => { let c; do { c = Array.from({ length: 5 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join(''); } while (parties.has(c)); return c; };
const send = (res, ev, data) => { try { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} };
// admin's blocked words come out as stars in chat
const mask = t => (play.status.words || []).reduce((s, w) => w ? s.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => '*'.repeat(m.length)) : s, t);
const later = (ms, fn) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };

const memberView = m => ({ id: m.id, name: m.name, avatar: m.avatar, pic: m.pic, color: m.color, level: m.level, ready: m.ready, vote: m.vote, points: m.points, wins: m.wins, online: m.online });
const view = p => ({ code: p.code, host: p.host, locked: p.locked, members: p.members.map(memberView), playing: p.game ? p.game.id : null, versus: p.versus, media: p.media ? { ...p.media, age: Date.now() - p.media.at } : null, result: p.result });
function cast(p, ev, data, except) { for (const m of p.members) if (m.res && m.id !== except) send(m.res, ev, data); }
function sync(p) { p.active = Date.now(); cast(p, 'party', view(p)); }
const say = (p, from, text) => { const line = { from, text, at: Date.now() }; p.chat.push(line); if (p.chat.length > 60) p.chat.shift(); cast(p, 'chat', line); };

// ---------- running a game ----------
function gameView(p, id) {
  const g = p.game, inIt = g.ctx.players.some(x => x.id === id);
  return { id: g.id, n: g.n, me: inIt ? id : null, players: g.ctx.players, view: g.mod.view(g.ctx, g.state, inIt ? id : null) };
}
function pushGame(p) {
  if (!p.game || p.game.queued) return;
  p.game.queued = true; // several changes in one go send one update
  queueMicrotask(() => { if (!p.game) return; p.game.queued = false; for (const m of p.members) if (m.res) send(m.res, 'game', gameView(p, m.id)); });
}
function startGame(p, id) {
  const mod = GAMES[id];
  const here = p.members.filter(m => m.online);
  if (here.length < mod.min) return `${mod.name} needs at least ${mod.min} players.`;
  // whoever sat out longest plays first when there are more people than seats
  const seats = [...here].sort((a, b) => a.played - b.played || p.members.indexOf(a) - p.members.indexOf(b)).slice(0, mod.max);
  const players = p.members.filter(m => seats.includes(m)).map(m => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color }));
  seats.forEach(m => { m.played = ++p.turn; });
  const timers = new Set(), g = { id, mod, n: ++p.round, state: null, queued: false, over: false };
  g.ctx = {
    players,
    after(ms, fn) { const t = later(ms / SPEED, () => { timers.delete(t); guard(p, g, fn); }); timers.add(t); return t; },
    cancel(t) { clearTimeout(t); clearInterval(t); timers.delete(t); },
    every(ms, fn) { const t = setInterval(() => guard(p, g, fn), ms / SPEED); if (t.unref) t.unref(); timers.add(t); return t; },
    update() { pushGame(p); },
    event(name, data, { only, except } = {}) { for (const m of p.members) if (m.res && (!only || m.id === only) && m.id !== except) send(m.res, 'fx', { game: id, name, data }); },
    clean: (v, max = 60) => mask(clean(v, max)), // for anything someone typed
    rand: n => crypto.randomInt(n),
    shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
    // groups: best first, each a list of player ids that share the place, e.g. [['a'], ['b', 'c']]
    end(groups, summary = '') { finish(p, g, groups, summary); }
  };
  g.stop = () => { g.over = true; for (const t of timers) { clearTimeout(t); clearInterval(t); } timers.clear(); };
  p.game = g; p.result = null; p.versus = null;
  p.members.forEach(m => { m.ready = false; m.vote = null; });
  try { g.state = mod.start(g.ctx); } catch (e) { console.error('party game failed to start', id, e); g.stop(); p.game = null; sync(p); return 'That game could not start.'; }
  sync(p); pushGame(p);
  const day = new Date().toISOString().slice(0, 10);
  store.hincr('stats:' + day, 'games').then(() => store.expire('stats:' + day, 60 * 86400)).catch(() => {});
  return null;
}
// a crash inside one game ends that game, not the party or the server
function guard(p, g, fn) {
  if (g.over || p.game !== g) return;
  try { fn(); } catch (e) { console.error('party game crashed', g.id, e); finish(p, g, [], 'Something went wrong, so that round doesn’t count.'); }
}
function finish(p, g, groups, summary) {
  if (g.over) return;
  g.stop(); p.game = null;
  const places = [], tie = groups.filter(ids => ids.some(id => p.members.some(m => m.id === id))).length < 2; let place = 0; // a dead heat isn't a win
  for (const ids of groups) {
    const ms = ids.map(id => p.members.find(m => m.id === id)).filter(Boolean);
    for (const m of ms) { const points = POINTS[Math.min(place, POINTS.length - 1)]; m.points += points; if (place === 0 && !tie) m.wins++; places.push({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, place: place + 1, points }); }
    place += ids.length;
  }
  p.result = { game: g.id, n: g.n, places, summary };
  sync(p);
  if (!tie) record(places).catch(() => {});
}
// party wins board, and who beats whom
async function record(places) {
  const winners = places.filter(x => x.place === 1), others = places.filter(x => x.place > 1);
  for (const w of winners) {
    const n = await store.hincr('pwins', w.name.toLowerCase());
    await store.zbest('lb:partywins', w.name, n);
    for (const o of others) await store.hincr(h2hKey(w.name, o.name), w.name.toLowerCase());
  }
}
const h2hKey = (a, b) => 'h2h:' + [a.toLowerCase(), b.toLowerCase()].sort().join('|');

// ---------- people coming and going ----------
function dropMember(p, m, why) {
  if (!p.members.includes(m)) return;
  clearTimeout(m.timer); clearTimeout(m.hostTimer);
  if (m.res) { send(m.res, 'out', { reason: why || '' }); try { m.res.end(); } catch {} m.res = null; }
  p.members = p.members.filter(x => x !== m);
  if (!p.members.length) { if (p.game) p.game.stop(); parties.delete(p.code); return; }
  if (p.host === m.id) passHost(p);
  if (p.versus && (p.versus.a === m.id || p.versus.b === m.id)) p.versus = null;
  if (p.media && p.media.by === m.id) p.media = null;
  const g = p.game;
  if (g && g.ctx.players.some(x => x.id === m.id)) {
    g.ctx.players = g.ctx.players.filter(x => x.id !== m.id);
    if (g.ctx.players.length < Math.min(2, g.mod.min)) finish(p, g, [], 'Not enough players left.');
    else { guard(p, g, () => g.mod.leave && g.mod.leave(g.ctx, g.state, m.id)); pushGame(p); }
  }
  say(p, null, `${m.name} left`);
  sync(p);
}
function passHost(p) { const next = p.members.find(m => m.online) || p.members[0]; p.host = next.id; say(p, null, `${next.name} is the host now`); }
function offline(p, m, res) {
  if (m.res !== res) return; // a newer tab took over
  m.res = null; m.online = false; m.ready = false;
  m.timer = later(HOLD_MS, () => dropMember(p, m));
  if (p.host === m.id) m.hostTimer = later(HOST_HOLD_MS, () => { if (!m.online && p.host === m.id && p.members.some(x => x.online)) { passHost(p); sync(p); } });
  sync(p);
}
function memberFor(u, name, body) {
  return { pic: u.pic || '', muted: !!u.muted, id: crypto.randomBytes(5).toString('hex'), token: crypto.randomBytes(24).toString('hex'), name, avatar: avatarOf(body.avatar), color: colorOf(body.color), level: levelOf(body.level), ready: false, vote: null, points: 0, wins: 0, played: 0, online: false, res: null, bucket: { n: 0, at: 0 } };
}
// where someone's browsers are, for invites (only devices signed in to that account)
function devicesOf(name) { const n = name.toLowerCase(); return [...play.online].filter(([, o]) => o.user && o.user.toLowerCase() === n && Date.now() - o.last < 75000).map(([d]) => d); }

// ---------- what a member can do ----------
function act(p, m, body) {
  const host = p.host === m.id, need = () => { if (!host) throw Object.assign(new Error('Only the host can do that.'), { status: 403 }); };
  const other = id => { const x = p.members.find(y => y.id === id); if (!x) throw Object.assign(new Error('They’ve left the party.'), { status: 404 }); return x; };
  switch (body.t) {
    case 'g': { const g = p.game; if (g && g.ctx.players.some(x => x.id === m.id)) guard(p, g, () => g.mod.act(g.ctx, g.state, m.id, body.d && typeof body.d === 'object' ? body.d : {})); return; }
    case 'chat': { if (m.muted) throw Object.assign(new Error('An admin has muted you, so you can’t use the chat.'), { status: 403 }); const text = mask(clean(body.text, 200)); if (!text) return; const g = p.game; if (g && g.mod.chat) { let used = false; guard(p, g, () => { used = g.mod.chat(g.ctx, g.state, g.ctx.players.some(x => x.id === m.id) ? m.id : null, text); }); // null: someone watching, who mustn't give answers away
        if (used) return; } return say(p, m.id, text); }
    case 'react': return cast(p, 'fx', { name: 'react', from: m.id, data: avatarOf(body.e) });
    case 'sound': return cast(p, 'fx', { name: 'sound', from: m.id, data: clean(body.id, 40) });
    case 'ready': m.ready = !!body.on; return sync(p);
    case 'vote': m.vote = GAMES[body.game] || VERSUS.has(body.game) ? body.game : null; return sync(p);
    case 'look': m.avatar = avatarOf(body.avatar); m.color = colorOf(body.color); m.level = levelOf(body.level); return sync(p);
    case 'start': { need(); if (p.game) throw Object.assign(new Error('A game is already on.'), { status: 409 }); if (!GAMES[body.game]) throw Object.assign(new Error('Unknown game.'), { status: 400 }); const err = startGame(p, body.game); if (err) throw Object.assign(new Error(err), { status: 409 }); return; }
    case 'stop': need(); if (p.game) finish(p, p.game, [], 'The host ended the game.'); else { p.result = null; p.versus = null; sync(p); } return;
    case 'versus': need(); if (p.game) throw Object.assign(new Error('A game is already on.'), { status: 409 }); if (!VERSUS.has(body.game) || body.a === body.b) throw Object.assign(new Error('Pick two different players.'), { status: 400 }); p.versus = { n: ++p.round, game: body.game, a: other(body.a).id, b: other(body.b).id, code: null, winner: null }; p.result = null; p.members.forEach(x => { x.vote = null; }); return sync(p);
    case 'vcode': if (p.versus && p.versus.a === m.id && p.versus.n === body.n) { p.versus.code = clean(body.room, 5).toUpperCase(); sync(p); } return;
    case 'vcancel': if (p.versus && !p.versus.winner && p.versus.n === body.n && [p.versus.a, p.versus.b].includes(m.id)) { p.versus = null; say(p, null, `${m.name} called off the game`); sync(p); } return;
    case 'vresult': { const v = p.versus; if (!v || v.winner || v.n !== body.n || ![v.a, v.b].includes(m.id)) return; if (body.winner !== 'draw' && ![v.a, v.b].includes(body.winner)) return; v.winner = body.winner; if (v.winner !== 'draw') { const w = other(v.winner); w.points += 5; w.wins++; } return sync(p); }
    case 'media': // listen or watch together: whoever starts it is in charge of it
      if (body.stop) { if (p.media && (p.media.by === m.id || host)) { p.media = null; sync(p); } return; }
      if (!['radio', 'video'].includes(body.kind) || typeof body.src !== 'string' || !body.src || body.src.length > 600) return;
      if (p.media && p.media.by !== m.id && !host && p.members.some(x => x.id === p.media.by && x.online)) throw Object.assign(new Error('Someone else is sharing. Ask them to stop first.'), { status: 409 });
      p.media = { by: m.id, kind: body.kind, src: body.src, title: clean(body.title, 80), pos: Math.max(0, Number(body.pos) || 0), playing: body.playing !== false, at: Date.now() };
      return cast(p, 'party', view(p));
    case 'lock': need(); p.locked = !!body.on; return sync(p);
    case 'host': need(); p.host = other(body.id).id; return sync(p);
    case 'kick': { need(); const x = other(body.id); if (x === m) return; p.kicked.add(x.name.toLowerCase()); return dropMember(p, x, 'The host removed you from the party.'); }
    case 'reset': need(); p.members.forEach(x => { x.points = 0; x.wins = 0; }); p.result = null; return sync(p);
  }
}

function makeHandler({ json, readJson, hitRate }) {
  const fail = (res, status, error) => { json(res, status, { ok: false, error }); return true; };
  return async function handleParty(req, res, url, pathname) {
    if (!pathname.startsWith('/api/party/')) return false;
    try {
      if (req.method === 'GET' && pathname === '/api/party/events') {
        const p = parties.get(String(url.searchParams.get('code') || '').toUpperCase());
        const m = p && p.members.find(x => x.token === String(url.searchParams.get('token') || ''));
        if (!m) return fail(res, 404, 'That party has ended.');
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 2000\n\n');
        clearTimeout(m.timer); clearTimeout(m.hostTimer);
        const old = m.res; m.res = res; m.online = true; if (old) { send(old, 'out', { reason: 'You opened this party in another tab.' }); try { old.end(); } catch {} }
        send(res, 'chatlog', p.chat);
        sync(p);
        if (p.game) send(res, 'game', gameView(p, m.id));
        const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000); if (hb.unref) hb.unref();
        req.on('close', () => { clearInterval(hb); offline(p, m, res); });
        return true;
      }
      if (req.method === 'GET' && pathname === '/api/party/games') return json(res, 200, { ok: true, games: Object.values(GAMES).map(({ id, name, min, max }) => ({ id, name, min, max })) }), true;
      if (req.method === 'GET' && pathname === '/api/party/record') {
        const a = await social.authUser(req), other = clean(url.searchParams.get('with'), 16);
        if (!a) return fail(res, 401, 'Sign in first.');
        const h = await store.hgetall(h2hKey(a.name, other));
        return json(res, 200, { ok: true, you: h[a.name.toLowerCase()] || 0, them: h[other.toLowerCase()] || 0 }), true;
      }
      if (req.method !== 'POST') return fail(res, 405, 'Method not allowed');
      const body = await readJson(req, 8192);
      if (pathname === '/api/party/act') {
        const p = parties.get(String(body.code || '').toUpperCase());
        const m = p && p.members.find(x => x.token === String(body.token || ''));
        if (!m) return fail(res, 404, 'That party has ended.');
        // limited per person, not per network, so a room full of friends on one wifi can all play
        const now = Date.now(); if (now - m.bucket.at > 1000) { m.bucket.at = now; m.bucket.n = 0; }
        if (++m.bucket.n > 25) return fail(res, 429, 'Slow down a little.');
        act(p, m, body);
        return json(res, 200, { ok: true }), true;
      }
      if (hitRate(req, 120, 'party')) return fail(res, 429, 'Too many requests. Wait a minute and try again.');
      if (pathname === '/api/party/leave') {
        const p = parties.get(String(body.code || '').toUpperCase());
        const m = p && p.members.find(x => x.token === String(body.token || ''));
        if (m) dropMember(p, m);
        return json(res, 200, { ok: true }), true;
      }
      const a = await social.authUser(req);
      if (!a) return fail(res, 401, 'Sign in to play with friends.');
      if (play.status.onlineOff) return fail(res, 403, play.ONLINE_OFF);
      if (await banFor(req, a.name)) return fail(res, 403, 'You have been banned from online play.');
      const u = (await store.get(social.userKey(a.name))) || {};
      if (pathname === '/api/party/create') {
        if (parties.size > 1000) return fail(res, 503, 'Too many parties right now. Try again soon.');
        const p = { code: code5(), host: null, locked: false, members: [], chat: [], kicked: new Set(), game: null, versus: null, media: null, result: null, round: 0, turn: 0, active: Date.now(), created: Date.now() };
        const m = memberFor(u, a.name, body); p.members.push(m); p.host = m.id; parties.set(p.code, p);
        m.timer = later(HOLD_MS, () => dropMember(p, m)); // never connected
        return json(res, 200, { ok: true, code: p.code, token: m.token, id: m.id, party: view(p) }), true;
      }
      if (pathname === '/api/party/join') {
        const p = parties.get(clean(body.code, 5).toUpperCase());
        if (!p) return fail(res, 404, 'No party with that code. It may have ended.');
        let m = p.members.find(x => x.name === a.name); // coming back after a refresh keeps your seat and points
        if (!m) {
          if (p.kicked.has(a.name.toLowerCase())) return fail(res, 403, 'The host removed you from this party.');
          if (p.locked) return fail(res, 403, 'This party is locked. Ask the host to unlock it.');
          if (p.members.length >= MAX) return fail(res, 409, 'That party is full.');
          m = memberFor(u, a.name, body);
          while (p.members.some(x => x.color === m.color)) m.color = (m.color + 1) % 8; // everyone gets their own colour
          p.members.push(m); m.timer = later(HOLD_MS, () => dropMember(p, m));
          say(p, null, `${m.name} joined`);
        }
        sync(p);
        return json(res, 200, { ok: true, code: p.code, token: m.token, id: m.id, party: view(p) }), true;
      }
      if (pathname === '/api/party/invite' || pathname === '/api/party/ask') {
        const devices = devicesOf(clean(body.name, 16));
        if (!devices.length) return fail(res, 404, 'They’re not online right now. Send them the link instead.');
        const invite = pathname.endsWith('invite');
        const p = invite ? parties.get(String(body.code || '').toUpperCase()) : null;
        if (invite && !(p && p.members.some(x => x.name === a.name))) return fail(res, 404, 'That party has ended.');
        const pair = (a.name + '>' + body.name).toLowerCase(), last = pinged.get(pair) || 0;
        if (Date.now() - last < 20000) return fail(res, 429, 'You just asked them. Give them a moment.');
        if (pinged.size > 5000) pinged.clear();
        pinged.set(pair, Date.now());
        for (const d of devices) play.sendTo(d, invite ? { type: 'party-invite', code: p.code, from: a.name } : { type: 'party-ask', from: a.name });
        return json(res, 200, { ok: true }), true;
      }
      return fail(res, 404, 'Not found');
    } catch (e) { return fail(res, e.status || 500, e.status ? e.message : 'Something went wrong.'); }
  };
}
// the admin page can close a party
function close(code) { const p = parties.get(code); if (!p) return false; for (const m of [...p.members]) dropMember(p, m, 'An admin closed this party.'); return true; }
// an account's picture or mute changed: show it straight away wherever they're playing
function update(u) { for (const p of parties.values()) { const m = p.members.find(x => x.name === u.name); if (m) { m.pic = u.pic || ''; m.muted = !!u.muted; sync(p); } } }
// the admin page can take one person out of their party
function remove(name) { const k = name.toLowerCase(); let n = 0; for (const p of [...parties.values()]) { const m = p.members.find(x => x.name.toLowerCase() === k); if (m) { p.kicked.add(k); dropMember(p, m, 'An admin removed you from the party.'); n++; } } return n; }
module.exports = { makeHandler, parties, close, update, remove, devicesOf, GAMES };
