'use strict';
/**
 * Admin tools for the site owner. Sign in with username "admin" and the password in the
 * ADMIN_PASSWORD environment variable (set in Render, never in the code).
 */
const crypto = require('node:crypto');
const host = require('./host');
const store = require('./store');
const { clientIp, netTag, partialIp } = require('./net');
const social = require('./social');
const play = require('./play');
const duel = require('./duel');
const tiktoks = require('./tiktoks');

const SESSION_MS = 12 * 3600 * 1000;
const sessions = new Map();           // token -> expires
const fails = new Map();              // network -> { n, until }
let startedAt = Date.now();
host.onStart(() => { startedAt = Date.now(); }); // Workers' clock reads 0 while modules load
const log = [];                       // recent admin actions (memory)
function audit(what) { log.unshift({ at: Date.now(), what }); if (log.length > 100) log.pop(); }
const sha = v => crypto.createHash('sha256').update(String(v)).digest();
const day = (d = new Date()) => d.toISOString().slice(0, 10);

function isAdmin(req, url) {
  const t = String(req.headers['x-admin-token'] || (url && url.searchParams.get('admin')) || '');
  const exp = sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}
async function postUrl(target) {
  const u = new URL(target);
  if (u.protocol !== 'https:') throw new Error('The deploy hook must be an https link.');
  const r = await fetch(u, { method: 'POST', signal: AbortSignal.timeout(10000) });
  return r.status;
}
// "Always admin on this network": IPs that sign in as admin by themselves.
// Only on Cloudflare, where the IP comes from Cloudflare (cf-connecting-ip) and can't be faked.
// Elsewhere (Render) the X-Forwarded-For header could be typed by anyone, so this is off.
const trustedIp = req => host.platform === 'cf' ? clientIp(req) : '';
async function autoIps() { return (await store.get('admin:ips')) || []; }
function newSession() { const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, Date.now() + SESSION_MS); return token; }
async function banList() { return (await store.get('ban:index')) || []; }
async function saveBanList(list) { await store.set('ban:index', list.slice(0, 500)); }

function makeHandler({ json, readJson, hitRate, chessRooms, roomView, sendEvent }) {
  return async function handleAdmin(req, res, url, pathname) {
    if (!pathname.startsWith('/api/admin/')) return false;
    try {
      if (pathname === '/api/admin/login' && req.method === 'POST') {
        if (hitRate(req, 10, 'adminlogin')) return json(res, 429, { ok: false, error: 'Too many attempts.' }), true;
        const pass = process.env.ADMIN_PASSWORD || '';
        if (pass.length < 12) return json(res, 503, { ok: false, error: 'Admin login isn’t set up yet. Add ADMIN_PASSWORD (12+ characters) ' + (host.platform === 'cf' ? 'as a secret on the Cloudflare Worker.' : 'in Render → Environment.') }), true;
        const net = netTag(clientIp(req));
        const f = fails.get(net);
        if (f && f.until > Date.now()) return json(res, 429, { ok: false, error: 'Too many wrong attempts. Try again in 15 minutes.' }), true;
        const body = await readJson(req);
        const okUser = String(body.username || '').trim().toLowerCase() === 'admin';
        // Ignore capitals and spaces, so "Lewis S 2010", "lewis s 2010 " and "lewiss2010" all work.
        const norm = v => String(v || '').toLowerCase().replace(/\s+/g, '');
        const okPass = crypto.timingSafeEqual(sha(norm(body.password)), sha(norm(pass)));
        if (!okUser || !okPass) {
          const g = f || { n: 0, until: 0 }; g.n++; if (g.n >= 5) { g.until = Date.now() + 15 * 60000; g.n = 0; } fails.set(net, g);
          return json(res, 401, { ok: false, error: 'Wrong admin username or password.' }), true;
        }
        fails.delete(net);
        const token = newSession();
        audit('Signed in from ' + net);
        return json(res, 200, { ok: true, token }), true;
      }
      if (pathname === '/api/admin/auto' && req.method === 'POST') {
        const ip = trustedIp(req);
        if (!ip || !(await autoIps()).includes(ip)) return json(res, 200, { ok: false }), true;
        audit('Signed in automatically on a saved network (' + partialIp(ip) + ')');
        return json(res, 200, { ok: true, token: newSession() }), true;
      }
      if (!isAdmin(req, url)) return json(res, 401, { ok: false, error: 'Admin sign-in needed.' }), true;
      // the admin is a player too: a normal account for parties, scores and saves (it gives no admin powers itself)
      if (pathname === '/api/admin/player' && req.method === 'POST') return json(res, 200, { ok: true, ...(await social.signInOwner()) }), true;
      if (pathname === '/api/admin/auto-add' && req.method === 'POST') {
        const ip = trustedIp(req);
        if (!ip) return json(res, 400, { ok: false, error: 'This only works on the Cloudflare site, where your IP can’t be faked.' }), true;
        const list = await autoIps();
        if (!list.includes(ip)) { list.push(ip); await store.set('admin:ips', list.slice(-10)); audit('Saved ' + partialIp(ip) + ' as an always-admin network'); }
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/auto-remove' && req.method === 'POST') {
        const body = await readJson(req); const list = await autoIps();
        const k = Number(body.index);
        if (Number.isInteger(k) && k >= 0 && k < list.length) { audit('Removed always-admin network ' + partialIp(list[k])); list.splice(k, 1); await store.set('admin:ips', list); }
        return json(res, 200, { ok: true }), true;
      }
      // ----- watch a live game -----
      if (req.method === 'GET' && pathname === '/api/admin/spectate') {
        const kind = url.searchParams.get('kind'), code = String(url.searchParams.get('code') || '').toUpperCase();
        const room = kind === 'play' ? play.rooms.get(code) : kind === 'duel' ? duel.duels.get(code) : kind === 'chess' ? chessRooms.get(code) : null;
        if (!room) return json(res, 404, { ok: false, error: 'That game has ended.' }), true;
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 3000\n\n');
        room.spectators.add(res);
        if (kind === 'play') { sendEvent(res, 'init', { room: play.view(room), history: room.history, latest: room.latest }); play.roomcast(room); }
        else if (kind === 'duel') duel.broadcast(room);
        else { sendEvent(res, 'snapshot', roomView(room)); for (const c of room.clients.values()) sendEvent(c, 'presence', roomView(room)); }
        const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000); if (hb.unref) hb.unref();
        req.on('close', () => {
          clearInterval(hb); room.spectators.delete(res);
          if (kind === 'play') play.roomcast(room); else if (kind === 'duel') duel.broadcast(room); else for (const c of room.clients.values()) sendEvent(c, 'presence', roomView(room));
        });
        return true;
      }
      // ----- dashboard -----
      if (req.method === 'GET' && pathname === '/api/admin/overview') {
        const now = Date.now();
        const people = [...play.online.entries()].filter(([, o]) => now - o.last < 75000).sort((a, b) => b[1].last - a[1].last)
          .map(([device, o]) => ({ device, name: o.name, doing: o.doing, net: o.net, ip: o.ip, account: o.account, seen: o.last }));
        const roomsOut = [];
        for (const r of chessRooms.values()) roomsOut.push({ kind: 'chess', code: r.code, game: 'Chess', players: [r.players.w && r.players.w.name, r.players.b && r.players.b.name].filter(Boolean), watching: r.spectators ? r.spectators.size : 0, since: r.created || r.lastActive });
        for (const r of play.rooms.values()) roomsOut.push({ kind: 'play', code: r.code, game: r.game === 'pong' ? 'Pong' : 'Four in a Row', players: r.players.map(p => p.name), watching: r.spectators.size, since: r.created });
        for (const d of duel.duels.values()) roomsOut.push({ kind: 'duel', code: d.code, game: d.game === 'flags' ? 'Flag duel' : 'Radar duel', players: d.players.map(p => p.name + ' (' + p.score + ')'), watching: d.spectators.size, since: d.created, state: d.state });
        for (const p of require('./party').parties.values()) roomsOut.push({ kind: 'party', code: p.code, game: p.game ? 'Party: ' + p.game.mod.name : 'Party lobby', players: p.members.map(m => m.name), watching: 0, since: p.created });
        const stats = [];
        for (let i = 6; i >= 0; i--) { const d = new Date(now - i * 86400000); const h = await store.hgetall('stats:' + day(d)); stats.push({ day: day(d), visitors: h.visitors || 0, signups: h.signups || 0, games: h.games || 0 }); }
        const recent = (await store.ztop('users:recent', 40)).map(([name, at]) => ({ name, at }));
        return json(res, 200, { ok: true, people, rooms: roomsOut, stats, accounts: await store.zcount('users:recent'), recent, bans: await banList(), status: play.status, boards: Object.entries(social.BOARDS).map(([k, b]) => ({ key: k, label: b.label, daily: !!b.daily })),
          server: { uptime: now - startedAt, storage: store.mode, memoryMb: process.memoryUsage ? Math.round(process.memoryUsage().rss / 1048576) : 0, node: host.platform === 'cf' ? 'Cloudflare Workers' : process.version, deployHook: !!(process.env.DEPLOY_HOOK || process.env.RENDER_DEPLOY_HOOK), ytKey: !!process.env.YT_API_KEY },
          log: log.slice(0, 30), autoIps: (await autoIps()).map(partialIp), autoHere: (await autoIps()).includes(trustedIp(req)), autoAvailable: !!trustedIp(req), pics: (await store.ztop('pics', 60)).map(([k, at]) => ({ id: k.slice(0, 32), name: k.slice(33), at })), picCount: await store.zcount('pics') }), true;
      }
      if (req.method === 'GET' && pathname === '/api/admin/user') {
        const name = social.cleanUser(url.searchParams.get('name'));
        const u = social.USERNAME_RE.test(name) ? await store.get(social.userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No account with that name.' }), true;
        const save = await store.get('save:' + u.name.toLowerCase());
        const d = (save && save.data) || {};
        const pick = k => d[k] != null ? d[k] : null;
        const summary = { snake: pick('gm_snake_best'), orbit: pick('gm_orbit_level'), world: pick('gm_world_best'), puzzles: pick('gm_puzzles_solved'), typing30: pick('gm_type_best_30') };
        const ban = await store.get('ban:user:' + u.name.toLowerCase());
        return json(res, 200, { ok: true, name: u.name, created: u.created, lastSave: save ? save.at : null, keys: Object.keys(d).length, summary, banned: ban || null, pic: u.pic || '', noPic: !!u.noPic, muted: !!u.muted }), true;
      }
      if (req.method === 'GET' && pathname === '/api/admin/accounts.csv') {
        const rows = await store.ztop('users:recent', 10000);
        const q = v => '"' + String(v).replace(/"/g, '""') + '"';
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="nexus-accounts.csv"', 'Cache-Control': 'no-store' });
        res.end('username,joined\n' + rows.map(([n, at]) => q(n) + ',' + q(new Date(at).toISOString())).join('\n') + '\n');
        return true;
      }
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }), true;
      const body = await readJson(req);
      if (pathname === '/api/admin/logout') { sessions.delete(String(req.headers['x-admin-token'] || '')); return json(res, 200, { ok: true }), true; }
      if (pathname === '/api/admin/ban') {
        const kind = body.kind === 'user' ? 'user' : 'net';
        const value = kind === 'user' ? social.cleanUser(body.value).toLowerCase() : String(body.value || '').toUpperCase();
        if (kind === 'net' ? !/^NET-[A-F0-9]{6}$/.test(value) : !value) return json(res, 400, { ok: false, error: 'Nothing to ban.' }), true;
        const hours = Math.max(0, Math.min(24 * 365, Number(body.hours) || 0));
        const entry = { kind, value, reason: String(body.reason || '').slice(0, 120), at: Date.now(), until: hours ? Date.now() + hours * 3600000 : 0 };
        await store.set('ban:' + kind + ':' + value, entry);
        const list = (await banList()).filter(b => !(b.kind === kind && b.value === value)); list.unshift(entry); await saveBanList(list);
        if (kind === 'user') { await social.signOutEverywhere(value); require('./party').remove(value); }
        audit(`Banned ${kind} ${value}${hours ? ' for ' + hours + 'h' : ''}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/unban') {
        const kind = body.kind === 'user' ? 'user' : 'net', value = String(body.value || '');
        await store.del('ban:' + kind + ':' + value);
        await saveBanList((await banList()).filter(b => !(b.kind === kind && b.value === value)));
        audit(`Unbanned ${kind} ${value}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/announce') {
        const text = String(body.text || '').replace(/[<>]/g, '').trim().slice(0, 200), minutes = Math.max(1, Math.min(7 * 1440, Number(body.minutes) || 60));
        play.status.announce = text; play.status.announceUntil = text ? Date.now() + minutes * 60000 : 0;
        play.status.announceStyle = body.style === 'bar' ? 'bar' : 'full'; play.status.announceId = Date.now();
        play.saveStatus();
        audit(text ? `${play.status.announceStyle === 'full' ? 'Full-screen announcement' : 'Announcement'}: "${text}" for ${minutes} min` : 'Cleared the announcement');
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/maintenance') {
        play.status.maintenance = !!body.on; play.status.maintenanceMsg = String(body.message || '').replace(/[<>]/g, '').slice(0, 200);
        play.saveStatus();
        audit(body.on ? 'Turned maintenance mode on' : 'Turned maintenance mode off');
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/delete-user') {
        const name = social.cleanUser(body.name);
        const u = social.USERNAME_RE.test(name) ? await store.get(social.userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No account with that name.' }), true;
        await social.setPic(u, null); await store.del(social.userKey(name)); await store.del('save:' + u.name.toLowerCase()); await store.zrem('users:recent', u.name);
        for (const b of Object.keys(social.BOARDS)) if (!social.BOARDS[b].daily) await store.zrem('lb:' + b, u.name);
        await social.signOutEverywhere(u.name); require('./party').remove(u.name);
        await tiktoks.remove(t => t.by === u.name);
        audit(`Deleted account ${u.name}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/reset-password') {
        const name = social.cleanUser(body.name);
        const u = social.USERNAME_RE.test(name) ? await store.get(social.userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No account with that name.' }), true;
        const temp = crypto.randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 10) + '7!';
        u.salt = crypto.randomBytes(16).toString('hex'); u.hash = await social.scryptHash(temp, u.salt);
        await store.set(social.userKey(name), u);
        await social.signOutEverywhere(u.name);
        audit(`Reset the password for ${u.name}`);
        return json(res, 200, { ok: true, password: temp }), true;
      }
      if (pathname === '/api/admin/lb-remove') {
        const b = social.BOARDS[body.board]; if (!b) return json(res, 400, { ok: false, error: 'Unknown board.' }), true;
        const key = 'lb:' + body.board + (b.daily ? ':' + (Number(body.day) || Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000) + 1) : '');
        const name = social.cleanUser(body.name);
        const u = await store.get(social.userKey(name));
        await store.zrem(key, u ? u.name : name);
        audit(`Removed ${name} from the ${body.board} leaderboard`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/kick') {
        const code = String(body.code || '').toUpperCase();
        if (body.kind === 'party') {
          if (!require('./party').close(code)) return json(res, 404, { ok: false, error: 'That party has already ended.' }), true;
          audit(`Closed party ${code}`);
          return json(res, 200, { ok: true }), true;
        }
        const map = body.kind === 'play' ? play.rooms : body.kind === 'duel' ? duel.duels : body.kind === 'chess' ? chessRooms : null;
        const r = map && map.get(code);
        if (!r) return json(res, 404, { ok: false, error: 'That game has already ended.' }), true;
        for (const c of r.clients.values()) { try { sendEvent(c, 'closed', { reason: 'An admin closed this game.' }); c.end(); } catch {} }
        for (const c of r.spectators) { try { c.end(); } catch {} }
        map.delete(code);
        audit(`Closed ${body.kind} room ${code}`);
        return json(res, 200, { ok: true }), true;
      }
      // ----- one person: message, refresh their page, send them home -----
      if (pathname === '/api/admin/send') {
        const device = String(body.device || ''), o = play.online.get(device);
        if (!o) return json(res, 404, { ok: false, error: 'They have gone offline.' }), true;
        const type = ['msg', 'reload', 'home'].includes(body.type) ? body.type : null;
        if (!type) return json(res, 400, { ok: false, error: 'Unknown action.' }), true;
        const text = String(body.text || '').replace(/[<>]/g, '').trim().slice(0, 200);
        if (type === 'msg' && !text) return json(res, 400, { ok: false, error: 'Type a message first.' }), true;
        play.sendTo(device, { type, text });
        audit(type === 'msg' ? `Messaged ${o.name}: "${text}"` : type === 'reload' ? `Refreshed ${o.name}'s page` : `Sent ${o.name} to the home page`);
        return json(res, 200, { ok: true }), true;
      }
      // ----- site switches: turn sections, sign-ups and online play on or off -----
      if (pathname === '/api/admin/switches') {
        const TABS = ['chess', 'arcade', 'games', 'radar', 'world', 'music', 'video', 'tiktok', 'sounds'];
        if (body.off && typeof body.off === 'object') { const off = {}; for (const t of TABS) if (body.off[t]) off[t] = true; play.status.off = off; }
        if ('signupsOff' in body) play.status.signupsOff = !!body.signupsOff;
        if ('picsOff' in body) play.status.picsOff = !!body.picsOff;
        if ('onlineOff' in body) play.status.onlineOff = !!body.onlineOff;
        play.saveStatus();
        const offList = Object.keys(play.status.off || {});
        audit(`Site switches: ${offList.length ? offList.join(', ') + ' off' : 'all sections on'}${play.status.signupsOff ? ', sign-ups paused' : ''}${play.status.onlineOff ? ', online play off' : ''}${play.status.picsOff ? ', new pictures paused' : ''}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/words') {
        const words = [...new Set(String(body.words || '').toLowerCase().split(/[\n,]+/).map(w => w.replace(/[\s_.-]/g, '')).filter(w => w.length >= 2))].slice(0, 200);
        play.status.words = words; play.saveStatus();
        audit(`Blocked words list now has ${words.length} word${words.length === 1 ? '' : 's'}`);
        return json(res, 200, { ok: true, count: words.length }), true;
      }
      // ----- one account: picture, mute, out of their party -----
      if (['/api/admin/pic-remove', '/api/admin/pic-block', '/api/admin/mute', '/api/admin/party-remove'].includes(pathname)) {
        const name = social.cleanUser(body.name), what = pathname.slice(11);
        const u = social.USERNAME_RE.test(name) ? await store.get(social.userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No account with that name.' }), true;
        if (what === 'party-remove') {
          if (!require('./party').remove(u.name)) return json(res, 404, { ok: false, error: `${u.name} isn’t in a party.` }), true;
          audit(`Removed ${u.name} from their party`);
        } else if (what === 'mute') {
          u.muted = !!body.on; await store.set(social.userKey(u.name), u); require('./party').update(u);
          audit(`${u.muted ? 'Muted' : 'Unmuted'} ${u.name}`);
        } else {
          const had = !!u.pic, block = what === 'pic-block';
          if (block) u.noPic = !!body.on;
          if (!block || body.on) await social.setPic(u, null); else await store.set(social.userKey(u.name), u);
          if (had) for (const d of require('./party').devicesOf(u.name)) play.sendTo(d, { type: 'pic', text: 'An admin removed your picture because it isn’t right for this site.' });
          audit(!block ? `Removed ${u.name}'s picture` : body.on ? `Stopped ${u.name} from using a picture` : `Let ${u.name} use a picture again`);
        }
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/tiktok-remove') {
        if (!(await tiktoks.remove(t => t.id === String(body.id)))) return json(res, 404, { ok: false, error: 'That TikTok has already gone.' }), true;
        audit(`Removed TikTok ${String(body.id)}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/reload-all') {
        const on = [...play.online].filter(([, o]) => Date.now() - o.last < 75000);
        for (const [d] of on) play.sendTo(d, { type: 'reload' });
        audit(`Refreshed the page for everyone online (${on.length})`);
        return json(res, 200, { ok: true, count: on.length }), true;
      }
      if (pathname === '/api/admin/signout-user') {
        const name = social.cleanUser(body.name);
        const u = social.USERNAME_RE.test(name) ? await store.get(social.userKey(name)) : null;
        if (!u) return json(res, 404, { ok: false, error: 'No account with that name.' }), true;
        const n = await social.signOutEverywhere(u.name);
        audit(`Signed ${u.name} out everywhere`);
        return json(res, 200, { ok: true, count: n }), true;
      }
      if (pathname === '/api/admin/lb-reset') {
        const b = social.BOARDS[body.board]; if (!b) return json(res, 400, { ok: false, error: 'Unknown board.' }), true;
        const key = 'lb:' + body.board + (b.daily ? ':' + (Number(body.day) || Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000) + 1) : '');
        await store.del(key);
        audit(`Reset the ${b.label} leaderboard${b.daily ? ' for today' : ''}`);
        return json(res, 200, { ok: true }), true;
      }
      if (pathname === '/api/admin/close-all') {
        let n = 0;
        for (const map of [play.rooms, duel.duels, chessRooms]) for (const [code, r] of map) {
          for (const c of r.clients.values()) { try { sendEvent(c, 'closed', { reason: 'An admin closed this game.' }); c.end(); } catch {} }
          for (const c of r.spectators || []) { try { c.end(); } catch {} }
          map.delete(code); n++;
        }
        for (const code of [...require('./party').parties.keys()]) { require('./party').close(code); n++; }
        audit(`Closed all ${n} online game${n === 1 ? '' : 's'}`);
        return json(res, 200, { ok: true, count: n }), true;
      }
      if (pathname === '/api/admin/redeploy') {
        const hook = process.env.DEPLOY_HOOK || process.env.RENDER_DEPLOY_HOOK;
        if (!hook) return json(res, 400, { ok: false, error: host.platform === 'cf' ? 'Add a Cloudflare deploy hook link as the DEPLOY_HOOK variable on the Worker first.' : 'Add your Render Deploy Hook link as RENDER_DEPLOY_HOOK in Render → Environment first.' }), true;
        const code = await postUrl(hook);
        audit('Started a redeploy');
        return json(res, 200, { ok: code >= 200 && code < 300, status: code, error: code >= 300 ? 'The deploy hook answered ' + code : undefined }), true;
      }
      if (pathname === '/api/admin/restart') {
        audit('Restarted the server');
        json(res, 200, { ok: true });
        host.restart(); // Render starts it again straight away; Cloudflare resets the Durable Object
        return true;
      }
      return json(res, 404, { ok: false, error: 'Unknown admin action.' }), true;
    } catch (e) { json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong: ' + e.message }); return true; }
  };
}
module.exports = { makeHandler };
