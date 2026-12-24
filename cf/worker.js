/**
 * Cloudflare entry for LS Arcade.
 * - Pages, games, the arena and pictures are static assets, served by Cloudflare directly.
 * - /api/*, /events and /healthz go to one Durable Object ("hub"). It runs the same request
 *   handler as server.js on Render, keeps rooms, duels and who's online in memory, and keeps
 *   accounts, saves and leaderboards in its own storage (or in Upstash Redis when that is set up).
 */
import { DurableObject } from 'cloudflare:workers';
import app from '../server.js';
import store from '../lib/store.js';
import host from '../lib/host.js';
import play from '../lib/play.js';
import ai from './ai-file.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/') || pathname === '/events' || pathname === '/healthz') {
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(request);
    }
    if (pathname === ai.PATH) return ai.aiFile(request, env.AI_MODEL);
    return env.ASSETS.fetch(request);
  }
};

// Dashboard variables and secrets (like ADMIN_PASSWORD) reach the shared server code as process.env
function copyEnv(env) { for (const [k, v] of Object.entries(env || {})) if (typeof v === 'string') process.env[k] = v; }

// Block Arena online 1v1: two players per room, every message passed straight to the other one.
// WebSockets cost far fewer free-plan requests than 20 HTTP posts a second.
// shortcut: Cloudflare only (local node server.js has no WebSocket), rooms live in memory and end on a redeploy.
const arenaRooms = new Map(); // code -> { socks: [ws], names: [], watchers: [ws], map }
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function arenaSocket(request) {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  const url = new URL(request.url);
  const [client, ws] = Object.values(new WebSocketPair());
  ws.accept();
  const fail = msg => { ws.send(JSON.stringify({ t: 'error', error: msg })); ws.close(1000, 'bye'); return new Response(null, { status: 101, webSocket: client }); };
  if (play.status.onlineOff) return fail(play.ONLINE_OFF);
  const name = String(url.searchParams.get('name') || '').replace(/[^\w ]/g, '').trim().slice(0, 16) || 'Player';
  let code = String(url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  let room;
  if (!code) {
    if (arenaRooms.size > 500) return fail('Too many rooms right now.');
    do { code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (arenaRooms.has(code));
    room = { socks: [], names: [], watchers: [], map: 0 }; arenaRooms.set(code, room);
  } else {
    room = arenaRooms.get(code);
    if (!room) return fail('No room with that code.');
    if (url.searchParams.get('watch') === '1') return arenaWatch(ws, client, room, code, fail);
    if (room.socks.length >= 2) return fail('That room is full.');
  }
  const seat = room.socks.length;
  room.socks.push(ws); room.names.push(name);
  const other = () => room.socks.find(s => s !== ws);
  ws.send(JSON.stringify({ t: 'hello', code, seat, names: room.names }));
  const o = other(); if (o) o.send(JSON.stringify({ t: 'join', name }));
  const toWatchers = d => { for (const w of room.watchers) try { w.send(d); } catch (err) {} };
  toWatchers(JSON.stringify({ t: 'names', names: room.names }));
  let windowStart = Date.now(), count = 0;
  ws.addEventListener('message', e => {
    const now = Date.now(); if (now - windowStart > 1000) { windowStart = now; count = 0; }
    if (++count > 80 || typeof e.data !== 'string' || e.data.length > 2048) return; // drop floods and junk
    const to = other(); if (to) try { to.send(e.data); } catch (err) {}
    if (e.data.startsWith('{"t":"map"')) try { room.map = JSON.parse(e.data).m | 0; } catch (err) {}
    if (room.watchers.length) toWatchers(`{"t":"w","s":${room.socks.indexOf(ws)},"m":${e.data}}`);
  });
  const gone = () => {
    const i = room.socks.indexOf(ws); if (i < 0) return;
    room.socks.splice(i, 1); room.names.splice(i, 1);
    const to = other(); if (to) try { to.send(JSON.stringify({ t: 'leave' })); } catch (err) {}
    toWatchers(JSON.stringify({ t: 'leave' }));
    if (!room.socks.length) { for (const w of room.watchers) try { w.close(1000, 'match over'); } catch (err) {} arenaRooms.delete(code); }
  };
  ws.addEventListener('close', gone); ws.addEventListener('error', gone);
  return new Response(null, { status: 101, webSocket: client });
}

// Spectators get every message from both fighters (tagged with their seat) and send nothing on.
function arenaWatch(ws, client, room, code, fail) {
  if (room.watchers.length >= 8) return fail('That match has enough people watching.');
  room.watchers.push(ws);
  ws.send(JSON.stringify({ t: 'hello', code, watch: true, names: room.names, map: room.map }));
  const gone = () => { const i = room.watchers.indexOf(ws); if (i >= 0) room.watchers.splice(i, 1); };
  ws.addEventListener('close', gone); ws.addEventListener('error', gone);
  return new Response(null, { status: 101, webSocket: client });
}

const DROP = new Set(['content-length', 'connection', 'keep-alive', 'transfer-encoding']);

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    copyEnv(env);
    host.restart = () => setTimeout(() => ctx.abort('Restarted from the admin page'), 600);
    ctx.blockConcurrencyWhile(async () => {
      if (!store.useRedis) {
        const records = await ctx.storage.list({ prefix: 's:' });
        store.attach([...records].map(([k, r]) => [k.slice(2), r]), (k, r) => {
          const p = r ? ctx.storage.put('s:' + k, r) : ctx.storage.delete('s:' + k);
          p.catch(e => console.error('store write failed', k, e));
        });
      }
      await host.start();
    });
  }

  fetch(request) {
    copyEnv(this.env);
    if (new URL(request.url).pathname === '/api/arena/ws') return arenaSocket(request);
    return new Promise(resolve => {
      const url = new URL(request.url);
      const ip = request.headers.get('cf-connecting-ip') || '';
      const headers = {};
      for (const [k, v] of request.headers) headers[k] = v;
      headers['x-forwarded-for'] = ip;

      const closers = [];
      let closed = false;
      const fireClose = () => { if (closed) return; closed = true; for (const fn of closers.splice(0)) { try { fn(); } catch (e) { console.error(e); } } };
      const onClose = (ev, fn) => { if (ev === 'close') { if (closed) fn(); else closers.push(fn); } };

      const req = {
        method: request.method,
        url: url.pathname + url.search,
        headers,
        socket: { remoteAddress: ip },
        bodyText: request.method === 'GET' || request.method === 'HEAD' ? Promise.resolve('') : request.text(),
        on(ev, fn) { onClose(ev, fn); return req; },
        once(ev, fn) { onClose(ev, fn); return req; },
        destroy() {}
      };

      const enc = new TextEncoder();
      let status = 200, writer = null, done = false;
      const head = new Headers();
      const finish = body => {
        if (done) return; done = true;
        resolve(new Response([101, 204, 205, 304].includes(status) ? null : body, { status, headers: head }));
      };
      const stream = () => {
        if (writer) return;
        const ts = new TransformStream();
        writer = ts.writable.getWriter();
        writer.closed.then(fireClose, fireClose);
        finish(ts.readable);
      };
      const toBytes = c => typeof c === 'string' ? enc.encode(c) : c instanceof Uint8Array ? c : new Uint8Array(c);
      const res = {
        headersSent: false, destroyed: false, writableEnded: false,
        get statusCode() { return status; }, set statusCode(v) { status = v; },
        writeHead(s, h) { status = s; if (h) for (const [k, v] of Object.entries(h)) if (!DROP.has(k.toLowerCase()) && v != null) head.set(k, String(v)); res.headersSent = true; return res; },
        setHeader(k, v) { if (!DROP.has(k.toLowerCase())) head.set(k, String(v)); },
        getHeader(k) { return head.get(k); },
        flushHeaders() { res.headersSent = true; stream(); },
        write(chunk) {
          if (res.destroyed || res.writableEnded) return false;
          res.headersSent = true; stream();
          writer.write(toBytes(chunk)).catch(() => { res.destroyed = true; fireClose(); });
          return true;
        },
        end(chunk) {
          if (res.writableEnded) return res;
          res.writableEnded = true; res.headersSent = true;
          if (writer) {
            if (chunk != null && !res.destroyed) writer.write(toBytes(chunk)).catch(() => {});
            writer.close().catch(() => {});
          } else {
            finish(chunk == null ? null : toBytes(chunk));
            fireClose();
          }
          return res;
        },
        on(ev, fn) { onClose(ev, fn); return res; },
        once(ev, fn) { onClose(ev, fn); return res; },
        destroy() { res.destroyed = true; if (writer) writer.abort().catch(() => {}); fireClose(); }
      };

      Promise.resolve(app.handler(req, res)).catch(e => {
        console.error('Request error:', e);
        if (!done) { status = 500; head.set('Content-Type', 'application/json'); finish(JSON.stringify({ ok: false, error: 'Internal server error.' })); }
      });
    });
  }
}
