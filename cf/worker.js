/**
 * Cloudflare entry for LS Arcade.
 * - Pages, games, the arena and pictures are static assets, served by Cloudflare directly.
 * - /api/*, /events and /healthz go to one Durable Object ("hub"). It runs the same request
 *   handler as server.js on Render and keeps who's online in memory. Its own storage holds the
 *   accounts, saves and leaderboards (unless Upstash Redis is set up), and a copy of every online
 *   room (lib/keep.js), because an update ends this object without warning and starts a new one.
 */
import { DurableObject } from 'cloudflare:workers';
import app from '../server.js';
import store from '../lib/store.js';
import host from '../lib/host.js';
import keep from '../lib/keep.js';
import arena from '../lib/arena.js';
import play from '../lib/play.js';
import ai from './ai-file.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/') || pathname === '/events' || pathname === '/healthz') {
      try { return await env.HUB.get(env.HUB.idFromName('hub')).fetch(request); }
      catch (e) { // the hub is restarting: browsers try again
        console.error('hub', e);
        return Response.json({ ok: false, error: 'The site is restarting. Try again in a moment.' }, { status: 503, headers: { 'Retry-After': '2', 'Cache-Control': 'no-store' } });
      }
    }
    if (pathname === ai.PATH) return ai.aiFile(request, env.AI_MODEL);
    return env.ASSETS.fetch(request);
  }
};

// Dashboard variables and secrets (like ADMIN_PASSWORD) reach the shared server code as process.env
function copyEnv(env) { for (const [k, v] of Object.entries(env || {})) if (typeof v === 'string') process.env[k] = v; }

// Block Arena's matches (lib/arena.js), and the quick lane of Undercut and Night Train (fast in lib/play.js)
const SOCKETS = { '/api/arena/ws': arena.connect, '/api/play/ws': play.fast };
function socket(request, connect) {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  const [client, ws] = Object.values(new WebSocketPair());
  ws.accept();
  const seat = connect(new URL(request.url).searchParams, ws);
  ws.addEventListener('message', e => seat.message(e.data));
  ws.addEventListener('close', () => seat.closed()); ws.addEventListener('error', () => seat.closed());
  return new Response(null, { status: 101, webSocket: client });
}

const DROP = new Set(['content-length', 'connection', 'keep-alive', 'transfer-encoding']);

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    copyEnv(env);
    host.restart = () => setTimeout(() => { keep.flush(); ctx.storage.sync().finally(() => ctx.abort('Restarted from the admin page')); }, 600);
    const save = (key, r) => {
      const p = r ? ctx.storage.put(key, r) : ctx.storage.delete(key);
      p.catch(e => console.error('store write failed', key, e));
    };
    ctx.blockConcurrencyWhile(async () => {
      if (!store.useRedis) {
        const records = await ctx.storage.list({ prefix: 's:' });
        store.attach([...records].map(([k, r]) => [k.slice(2), r]), (k, r) => save('s:' + k, r));
      }
      await host.start();
      keep.attach([...await ctx.storage.list({ prefix: 'r:' })].map(([k, r]) => [k.slice(2), r]), (k, r) => save('r:' + k, r));
    });
  }

  fetch(request) {
    copyEnv(this.env);
    const { pathname } = new URL(request.url); if (Object.hasOwn(SOCKETS, pathname)) return socket(request, SOCKETS[pathname]);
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
