'use strict';
/**
 * Accounts, cloud saves, leaderboards and Off the Radar answer counts.
 * Passwords are hashed with scrypt; sessions are random tokens sent as "Authorization: Bearer ...".
 */
const crypto = require('node:crypto');
const store = require('./store');
const { banFor } = require('./net');

const SESSION_TTL = 90 * 24 * 3600;
const SAVE_LIMIT = 96 * 1024;
const BLOCKED_NAMES = /(admin|moderator|official|support|fuck|shit|cunt|nigg|fag|bitch|whore|slut|rape|nazi|hitler|penis|vagina|porn|sex)/i;

// Score boards: how to read a submitted value, and the most anyone could genuinely reach.
const BOARDS = {
  orbit: { label: 'Orbit Pins level', max: 999 },
  snake: { label: 'Snake score', max: 4000 },
  bricks: { label: 'Brick Breaker score', max: 500000 },
  stack: { label: 'Stack height', max: 2000 },
  flagstreak: { label: 'Flag streak', max: 2000 },
  typing: { label: 'Typing WPM', max: 250 },
  worldtime: { label: 'Fastest world run', lowerIsBetter: true, min: 120, max: 3 * 3600 },
  xp: { label: 'XP', max: 10000000 },
  radar: { label: 'Off the Radar', max: 700, daily: true },
  golf: { label: 'Nimbus Nine today', lowerIsBetter: true, min: 3, max: 30, daily: true }, // three holes, at most ten strokes each
  arenasmash: { label: 'Block Arena best smash', max: 400 },
  arenafast: { label: 'Fastest win vs Hard bot (s)', lowerIsBetter: true, min: 3, max: 3600 },
  arenarank: { label: 'Block Arena peak rating', max: 4000 },
  partywins: { label: 'Party wins', max: 1e9, serverOnly: true } // counted by lib/party.js, never sent in by a browser
};

function scryptHash(password, salt) {
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? reject(e) : resolve(k.toString('hex'))));
}
const cleanUser = v => String(v || '').trim().replace(/\s+/g, ' ');
const userKey = name => 'user:' + name.toLowerCase();
const USERNAME_RE = /^(?=.{3,16}$)[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/;
const SIGNUPS_PER_NETWORK_PER_DAY = 3;
const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

// ----- profile pictures: small square JPEGs, kept under a random id so only people shown the id can open one -----
// shortcut: they live in the same store as everything else (about 12 KB each), move them to file storage past a few thousand
const PIC_MAX = 30 * 1024, PIC_SIDE = 512;
// width and height from a JPEG's own header, or null when it isn't one
function jpegSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 <= b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return null;
}
// gives an account a picture, or takes it away (data = null). Returns the new id.
async function setPic(u, data) {
  if (u.pic) { await store.del('pic:' + u.pic); await store.zrem('pics', u.pic + '|' + u.name); }
  u.pic = data ? crypto.randomBytes(16).toString('hex') : '';
  if (data) { await store.set('pic:' + u.pic, data); await store.zbest('pics', u.pic + '|' + u.name, Date.now()); }
  await store.set(userKey(u.name), u);
  require('./party').update(u);
  return u.pic;
}

async function signIn(name) {
  const u = await store.get(userKey(name)), token = crypto.randomBytes(32).toString('hex');
  await store.set('session:' + token, u.name, SESSION_TTL);
  const tk = 'utok:' + u.name.toLowerCase(); await store.set(tk, [token, ...((await store.get(tk)) || [])].slice(0, 20), SESSION_TTL);
  return { token, name: u.name, pic: u.pic || '' };
}
// the owner's own player account. Nobody can sign up with this name (BLOCKED_NAMES), and its random hash means no password opens it.
async function signInOwner() {
  if (await store.setNew(userKey('Admin'), { name: 'Admin', salt: 'none', hash: crypto.randomBytes(64).toString('hex'), created: Date.now() })) await store.zbest('users:recent', 'Admin', Date.now());
  return signIn('Admin');
}
// sign an account out on every device (used by the admin page)
async function signOutEverywhere(name) {
  const tk = 'utok:' + String(name).toLowerCase();
  const list = (await store.get(tk)) || [];
  for (const t of list) await store.del('session:' + t);
  await store.del(tk);
  return list.length;
}
async function authUser(req) {
  const h = String(req.headers.authorization || '');
  const m = h.match(/^Bearer ([a-f0-9]{64})$/);
  if (!m) return null;
  const name = await store.get('session:' + m[1]);
  return name ? { name, token: m[1] } : null;
}

// days since 1 Jan 2026 in UTC (the page uses the player's local date, so accept today ±1)
function serverDay() { return Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000) + 1; }

function makeHandler({ json, readJson, hitRate }) {
  const failed = new Map(); // name -> { count, until }
  return async function handleSocial(req, res, url, pathname) {
    if (!pathname.startsWith('/api/account/') && pathname !== '/api/save' && pathname !== '/api/score' && pathname !== '/api/leaderboard' && !pathname.startsWith('/api/radar/') && !pathname.startsWith('/api/arena/')) return false;
    try {
      // ----- accounts -----
      // A small question the server checks before an account can be made (stops scripted sign-ups).
      if (req.method === 'GET' && pathname === '/api/account/challenge') {
        if (hitRate(req, 30, 'challenge')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const a = crypto.randomInt(2, 13), b = crypto.randomInt(2, 13), mul = crypto.randomInt(2) === 1;
        const id = crypto.randomBytes(12).toString('hex');
        await store.set('ch:' + id, String(mul ? a * b : a + b), 600);
        return json(res, 200, { ok: true, id, question: `What is ${a} ${mul ? '×' : '+'} ${b}?` }), true;
      }
      if (req.method === 'POST' && (pathname === '/api/account/signup' || pathname === '/api/account/login')) {
        if (hitRate(req, 15, 'auth')) return json(res, 429, { ok: false, error: 'Too many attempts. Wait a minute and try again.' }), true;
        const body = await readJson(req);
        const name = cleanUser(body.username), password = String(body.password || '');
        const ban = await banFor(req, name);
        if (ban) return json(res, 403, { ok: false, error: 'This account or network has been banned' + (ban.reason ? ': ' + ban.reason : '.') }), true;
        if (pathname.endsWith('signup')) {
          const site = require('./play');
          if (site.status.signupsOff) return json(res, 403, { ok: false, error: 'New sign-ups are paused right now. Try again later.' }), true;
          if (site.nameBlocked(name)) return json(res, 400, { ok: false, error: 'Please choose a different username.' }), true;
          if (body.website) return json(res, 400, { ok: false, error: 'Sign-up failed.' }), true; // hidden field only bots fill in
          if (!USERNAME_RE.test(name)) return json(res, 400, { ok: false, error: 'Usernames are 3 to 16 letters, numbers, _ or single spaces.' }), true;
          if (BLOCKED_NAMES.test(name.replace(/ /g, ''))) return json(res, 400, { ok: false, error: 'Please choose a different username.' }), true;
          if (password.length < 8 || password.length > 72) return json(res, 400, { ok: false, error: 'Passwords need 8 to 72 characters.' }), true;
          if (password.toLowerCase() === name.toLowerCase() || /^(password|12345678|qwerty)/i.test(password)) return json(res, 400, { ok: false, error: 'Pick a harder password.' }), true;
          const ch = body.challenge || {};
          const want = /^[a-f0-9]{24}$/.test(String(ch.id || '')) ? await store.get('ch:' + ch.id) : null;
          if (want) await store.del('ch:' + ch.id);
          if (!want || String(ch.answer || '').trim() !== want) return json(res, 400, { ok: false, error: 'The answer to the question was wrong. Here is a new one.', challenge: true }), true;
          const day = new Date().toISOString().slice(0, 10);
          const netKey = 'su:' + crypto.createHash('sha256').update(clientIp(req)).digest('hex').slice(0, 20) + ':' + day;
          if (((await store.hgetall(netKey)).n || 0) >= SIGNUPS_PER_NETWORK_PER_DAY) return json(res, 429, { ok: false, error: 'Too many new accounts from this network today. Try again tomorrow.' }), true;
          const salt = crypto.randomBytes(16).toString('hex');
          const hash = await scryptHash(password, salt);
          const created = await store.setNew(userKey(name), { name, salt, hash, created: Date.now() });
          if (!created) return json(res, 409, { ok: false, error: 'That username is taken.' }), true;
          await store.hincr(netKey, 'n'); await store.expire(netKey, 2 * 86400);
          await store.zbest('users:recent', name, Date.now());
          await store.hincr('stats:' + new Date().toISOString().slice(0, 10), 'signups'); await store.expire('stats:' + new Date().toISOString().slice(0, 10), 60 * 86400);
        } else {
          const lock = failed.get(name.toLowerCase());
          if (lock && lock.until > Date.now()) return json(res, 429, { ok: false, error: 'Too many wrong passwords. Try again in a few minutes.' }), true;
          const u = await store.get(userKey(name));
          const hash = u ? await scryptHash(password, u.salt) : await scryptHash(password, 'no-such-user-salt');
          if (!u || !crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(u.hash, 'hex'))) {
            const f = failed.get(name.toLowerCase()) || { count: 0, until: 0 };
            f.count++; if (f.count >= 6) { f.until = Date.now() + 5 * 60000; f.count = 0; }
            failed.set(name.toLowerCase(), f); if (failed.size > 5000) failed.clear();
            return json(res, 401, { ok: false, error: 'Wrong username or password.' }), true;
          }
          failed.delete(name.toLowerCase());
        }
        return json(res, 200, { ok: true, ...(await signIn(name)) }), true;
      }
      if (req.method === 'POST' && pathname === '/api/account/logout') {
        const a = await authUser(req); if (a) await store.del('session:' + a.token);
        return json(res, 200, { ok: true }), true;
      }
      if (req.method === 'GET' && pathname === '/api/account/exists') {
        if (hitRate(req, 40, 'exists')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const name = cleanUser(url.searchParams.get('name'));
        const u = USERNAME_RE.test(name) ? await store.get(userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No player with that username.' }), true;
        return json(res, 200, { ok: true, name: u.name }), true;
      }
      if (req.method === 'GET' && pathname === '/api/account/me') {
        const a = await authUser(req);
        if (!a) return json(res, 401, { ok: false, error: 'Not signed in.' }), true;
        return json(res, 200, { ok: true, name: a.name, storage: store.mode, pic: ((await store.get(userKey(a.name))) || {}).pic || '' }), true;
      }
      if (req.method === 'GET' && /^\/api\/account\/pic\/[a-f0-9]{32}$/.test(pathname)) {
        const data = await store.get('pic:' + pathname.slice(-32));
        if (!data) return json(res, 404, { ok: false, error: 'No picture.' }), true;
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
        res.end(Buffer.from(data, 'base64'));
        return true;
      }
      if (req.method === 'POST' && pathname === '/api/account/pic') {
        const a = await authUser(req);
        if (!a) return json(res, 401, { ok: false, error: 'Sign in first.' }), true;
        if (hitRate(req, 30, 'pic')) return json(res, 429, { ok: false, error: 'Too many changes. Wait a minute and try again.' }), true;
        const body = await readJson(req, PIC_MAX * 1.4), data = body.data ? String(body.data) : null;
        const u = await store.get(userKey(a.name));
        if (!u) return json(res, 401, { ok: false, error: 'Sign in first.' }), true;
        if (data) {
          if (await banFor(req, a.name)) return json(res, 403, { ok: false, error: 'Banned.' }), true;
          if (u.noPic) return json(res, 403, { ok: false, error: 'An admin has stopped this account from using a picture.' }), true;
          if (require('./play').status.picsOff) return json(res, 403, { ok: false, error: 'New pictures are paused right now.' }), true;
          const raw = Buffer.from(data, 'base64'), size = jpegSize(raw);
          if (!size || raw.length > PIC_MAX || !size[0] || !size[1] || Math.max(...size) > PIC_SIDE) return json(res, 400, { ok: false, error: 'That picture can’t be used.' }), true;
          return json(res, 200, { ok: true, pic: await setPic(u, raw.toString('base64')) }), true;
        }
        return json(res, 200, { ok: true, pic: await setPic(u, null) }), true;
      }
      // ----- cloud save -----
      if (pathname === '/api/save') {
        const a = await authUser(req);
        if (!a) return json(res, 401, { ok: false, error: 'Sign in to sync your progress.' }), true;
        if (req.method === 'GET') return json(res, 200, { ok: true, save: (await store.get('save:' + a.name.toLowerCase())) || null }), true;
        if (req.method === 'PUT' || req.method === 'POST') {
          if (hitRate(req, 60, 'save')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
          const body = await readJson(req, SAVE_LIMIT + 1024);
          const data = body && typeof body.data === 'object' && body.data ? body.data : null;
          if (!data) return json(res, 400, { ok: false, error: 'Nothing to save.' }), true;
          const clean = {};
          for (const [k, v] of Object.entries(data)) if (/^(gm_|nx_)[a-z0-9_]{1,40}$/i.test(k) && typeof v === 'string' && v.length <= 20000) clean[k] = v;
          if (JSON.stringify(clean).length > SAVE_LIMIT) return json(res, 413, { ok: false, error: 'Save is too large.' }), true;
          await store.set('save:' + a.name.toLowerCase(), { at: Date.now(), data: clean });
          return json(res, 200, { ok: true, at: Date.now() }), true;
        }
      }
      // ----- leaderboards -----
      if (req.method === 'POST' && pathname === '/api/score') {
        const a = await authUser(req);
        if (!a) return json(res, 401, { ok: false, error: 'Sign in to join the leaderboards.' }), true;
        if (await banFor(req, a.name)) return json(res, 403, { ok: false, error: 'Banned.' }), true;
        if (hitRate(req, 120, 'score')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const body = await readJson(req);
        const b = BOARDS[body.board];
        const v = Number(body.value);
        if (!b || b.serverOnly || !isFinite(v)) return json(res, 400, { ok: false, error: 'Unknown board.' }), true;
        if (v < (b.min || 0) || v > b.max) return json(res, 400, { ok: false, error: 'That score is outside the allowed range.' }), true;
        let key = 'lb:' + body.board;
        if (b.daily) { const d = Number(body.day); const sd = serverDay(); if (!(d >= sd - 1 && d <= sd + 1)) return json(res, 400, { ok: false, error: 'Wrong day.' }), true; key += ':' + d; }
        await store.zbest(key, a.name, b.lowerIsBetter ? -v : v);
        if (b.daily) await store.expire(key, 40 * 86400);
        return json(res, 200, { ok: true }), true;
      }
      if (req.method === 'GET' && pathname === '/api/leaderboard') {
        const board = String(url.searchParams.get('board') || '');
        const b = BOARDS[board];
        if (!b) return json(res, 400, { ok: false, error: 'Unknown board.' }), true;
        let key = 'lb:' + board;
        if (b.daily) key += ':' + (Number(url.searchParams.get('day')) || serverDay());
        const top = (await store.ztop(key, 25)).map(([name, s], i, all) => ({ rank: all.findIndex(r => r[1] === s) + 1, name, value: b.lowerIsBetter ? -s : s }));
        const a = await authUser(req);
        let me = null;
        if (a) { const r = await store.zrank(key, a.name); if (r) me = { rank: r.rank, name: a.name, value: b.lowerIsBetter ? -r.score : r.score }; }
        const friends = [];
        const names = String(url.searchParams.get('names') || '').split(',').map(cleanUser).filter(n => USERNAME_RE.test(n)).slice(0, 50);
        for (const n of names) { const u = await store.get(userKey(n)); if (!u) continue; const r = await store.zrank(key, u.name); if (r) friends.push({ rank: r.rank, name: u.name, value: b.lowerIsBetter ? -r.score : r.score }); }
        return json(res, 200, { ok: true, board, label: b.label, lowerIsBetter: !!b.lowerIsBetter, top, me, friends, players: await store.zcount(key) }), true;
      }
      // ----- Block Arena: public profiles (settings + kit slot layout), one per account -----
      if (pathname === '/api/arena/profiles' && req.method === 'GET') {
        const index = (await store.get('aprof:index')) || [];
        return json(res, 200, { ok: true, profiles: index.slice(0, 200) }), true;
      }
      if (pathname === '/api/arena/profile' && req.method === 'GET') {
        const name = cleanUser(url.searchParams.get('name'));
        const p = USERNAME_RE.test(name) ? await store.get('aprof:' + name.toLowerCase()) : null;
        if (!p) return json(res, 404, { ok: false, error: 'No profile by that name.' }), true;
        return json(res, 200, { ok: true, profile: p }), true;
      }
      if (pathname === '/api/arena/profile' && (req.method === 'POST' || req.method === 'DELETE')) {
        const a = await authUser(req);
        if (!a) return json(res, 401, { ok: false, error: 'Sign in on the main site to share a profile.' }), true;
        if (hitRate(req, 20, 'aprof')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        let index = ((await store.get('aprof:index')) || []).filter(e => e.name.toLowerCase() !== a.name.toLowerCase());
        if (req.method === 'DELETE') {
          await store.del('aprof:' + a.name.toLowerCase()); await store.set('aprof:index', index);
          return json(res, 200, { ok: true }), true;
        }
        if (await banFor(req, a.name)) return json(res, 403, { ok: false, error: 'Banned.' }), true;
        const body = await readJson(req, 16 * 1024);
        const settings = {};
        for (const [k, v] of Object.entries(body && typeof body.settings === 'object' && body.settings ? body.settings : {}).slice(0, 60)) {
          if (/^[a-zA-Z]{1,24}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)))) settings[k] = v;
        }
        const binds = {};
        for (const [k, v] of Object.entries(body && typeof body.binds === 'object' && body.binds ? body.binds : {}).slice(0, 40)) {
          if (/^[a-zA-Z0-9]{1,16}$/.test(k) && typeof v === 'string' && /^[A-Za-z0-9]{0,24}$/.test(v)) binds[k] = v;
        }
        // kit layouts: per kit, 41 slots of [item id, packed enchantments]
        const layouts = {};
        for (const kit of ['mace', 'sword']) {
          const l = body && body.layouts && body.layouts[kit];
          if (Array.isArray(l) && l.length === 41 && l.every(e => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < 256 && Number.isInteger(e[1]) && e[1] >= 0 && e[1] < 2 ** 32)) layouts[kit] = l;
        }
        const p = { name: a.name, at: Date.now(), settings, binds, layouts };
        await store.set('aprof:' + a.name.toLowerCase(), p);
        index.unshift({ name: a.name, at: p.at }); index = index.slice(0, 500);
        await store.set('aprof:index', index);
        return json(res, 200, { ok: true }), true;
      }
      // ----- Off the Radar: count what people answer, so rarity comes from real players -----
      if (req.method === 'POST' && pathname === '/api/radar/answer') {
        if (hitRate(req, 60, 'radar')) return json(res, 429, { ok: false, error: 'Too many requests' }), true;
        const body = await readJson(req);
        const day = Number(body.day), q = Number(body.q), sd = serverDay();
        const answer = String(body.answer || '').trim().slice(0, 48);
        if (!(day >= sd - 1 && day <= sd + 1) || !Number.isInteger(q) || q < 0 || q > 500 || !/^[\p{L}\p{N} .,'&+#\-/:!()]{1,48}$/u.test(answer)) return json(res, 400, { ok: false, error: 'Bad answer.' }), true;
        // one counted answer per question per device per day (people on one school or home network share an IP)
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
        const device = /^[a-f0-9]{16,32}$/.test(String(body.device || '')) ? body.device : 'nodevice';
        const voter = crypto.createHash('sha256').update(ip + '|' + device + '|' + day + '|' + q).digest('hex').slice(0, 24);
        if (!(await store.setNew('rv:' + voter, 1))) return json(res, 200, { ok: true, counted: false }), true;
        await store.expire('rv:' + voter, 3 * 86400);
        const key = 'radar:' + day + ':' + q;
        await store.hincr(key, answer); await store.hincr(key, '__total');
        await store.expire(key, 40 * 86400);
        return json(res, 200, { ok: true, counted: true }), true;
      }
      if (req.method === 'GET' && pathname === '/api/radar/stats') {
        const day = Number(url.searchParams.get('day')) || serverDay();
        const qs = String(url.searchParams.get('qs') || '').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 500).slice(0, 10);
        const out = {};
        for (const q of qs) { const h = await store.hgetall('radar:' + day + ':' + q); const total = h.__total || 0; delete h.__total; out[q] = { total, counts: h }; }
        return json(res, 200, { ok: true, day, stats: out }), true;
      }
      return false;
    } catch (e) {
      json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong. Try again.' });
      return true;
    }
  };
}
module.exports = { makeHandler, signInOwner, setPic, BOARDS, signOutEverywhere, authUser, userKey, cleanUser, USERNAME_RE, scryptHash };
