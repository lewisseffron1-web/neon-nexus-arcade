/**
 * LS Arcade proxy: a separate Cloudflare Worker that fetches approved outside sites (games,
 * pictures, small APIs) for the arcade, so those sites see Cloudflare instead of the visitor.
 * It runs on its own origin on purpose: proxied game code must never share the arcade's origin,
 * where it could read logins in localStorage. Only hosts in allowlist.js (plus EXTRA_HOSTS) are fetched.
 */
import { ALLOW } from './allowlist.js';
import { shim } from './shim.js';
import { buildAllow, targetFromPath, rewriteUrl, rewriteSrcset, rewriteCss, rewriteScriptText, rewriteSetCookie, rewriteLocation, recoverFromReferer } from './core.js';

const MAX_BODY = 1024 * 1024;          // request bodies (game API posts) up to 1 MB
const MAX_CSS = 2 * 1024 * 1024;       // bigger stylesheets pass through unchanged
const METHODS = new Set(['GET', 'HEAD', 'POST', 'OPTIONS']);
// request headers passed on to the site; everything else (cf-*, x-forwarded-*, the arcade's cookies) is dropped
const PASS_REQ = ['accept', 'accept-language', 'cache-control', 'content-type', 'if-match', 'if-modified-since', 'if-none-match', 'if-range', 'pragma', 'range', 'user-agent', 'x-requested-with', 'cookie', 'authorization', 'sec-websocket-protocol', 'sec-websocket-extensions'];
// response headers that would break framing, pin the proxy origin, or leak into other proxied sites
const DROP_RES = ['content-security-policy', 'content-security-policy-report-only', 'x-frame-options', 'strict-transport-security', 'cross-origin-opener-policy',
  'cross-origin-embedder-policy', 'cross-origin-resource-policy', 'clear-site-data', 'service-worker-allowed', 'report-to', 'reporting-endpoints', 'nel', 'alt-svc',
  'set-cookie', 'access-control-allow-origin', 'access-control-allow-credentials', 'public-key-pins', 'expect-ct', 'origin-agent-cluster', 'permissions-policy'];

let cached; // allowlist and shim text, built once per Worker instance
function setup(env) {
  if (cached && cached.extra === env.EXTRA_HOSTS) return cached;
  const allow = buildAllow(ALLOW, env.EXTRA_HOSTS);
  const sites = String(env.SITE_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const cfg = JSON.stringify({ allow: allow.map(({ host, sub, paths, http }) => ({ host, sub, paths, http })) }).replace(/</g, '\\u003c');
  cached = { extra: env.EXTRA_HOSTS, allow, sites, shimTag: `<script>(${shim.toString()})(${cfg});</script>` };
  return cached;
}

const fail = (status, msg, extra) => new Response(msg + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
const originOf = h => { try { return new URL(h).origin; } catch (e) { return null; } };

// Who may use the proxy: pages it serves itself, and the arcade's own pages. Not other sites, not bare scripts.
function callerOk(request, self, sites) {
  if (request.headers.get('sec-fetch-site') === 'same-origin') return true;
  const from = originOf(request.headers.get('origin') || '') || originOf(request.headers.get('referer') || '');
  return !!from && (from === self || sites.includes(from));
}

async function readBody(request) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return { tooBig: true };
  if (!request.body) return { body: null };
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { reader.cancel().catch(() => {}); return { tooBig: true }; }
    chunks.push(value);
  }
  const out = new Uint8Array(size); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return { body: out };
}

function corsFor(request, sites) {
  const o = request.headers.get('origin');
  return o && sites.includes(o) ? { 'Access-Control-Allow-Origin': o, 'Vary': 'Origin' } : {};
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const self = url.origin;
    const { allow, sites, shimTag } = setup(env);

    if (url.pathname === '/healthz') return fail(200, 'ok');
    if (url.pathname === '/' || url.pathname === '/robots.txt') return fail(200, 'User-agent: *\nDisallow: /', { 'Content-Type': 'text/plain' });
    if (!METHODS.has(request.method)) return fail(405, 'Method not allowed.');
    if (request.headers.get('service-worker') === 'script') return fail(403, 'Service workers are off on this proxy.');

    if (!url.pathname.startsWith('/p/')) {
      // a page asked for "/x.js": send it to the same site's folder
      const to = recoverFromReferer(url.pathname, url.search, request.headers.get('referer'), self);
      return to ? Response.redirect(to, 307) : fail(404, 'Not found.');
    }
    if (!callerOk(request, self, sites)) return fail(403, 'This proxy only works inside LS Arcade.');

    if (env.RATE_LIMIT) {
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      const { success } = await env.RATE_LIMIT.limit({ key: ip });
      if (!success) return fail(429, 'Too many requests. Wait a minute and try again.', { 'Retry-After': '60' });
    }

    const t = targetFromPath(url.pathname, url.search, allow);
    if (t.error) return fail(t.status, t.error);
    const target = t.url;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...corsFor(request, sites), 'Access-Control-Allow-Methods': 'GET, HEAD, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    }

    // Headers for the site: only safe ones, and Origin/Referer as if the request came from the site itself.
    const headers = new Headers();
    for (const k of PASS_REQ) { const v = request.headers.get(k); if (v) headers.set(k, v); }
    const ref = request.headers.get('referer');
    if (ref && originOf(ref) === self) {
      const back = /^\/p\/([^/]+)(\/.*)?$/.exec(new URL(ref).pathname);
      if (back) {
        const seg = decodeURIComponent(back[1]);
        const up = (seg.startsWith('http:') ? 'http://' + seg.slice(5) : 'https://' + seg) + (back[2] || '/');
        headers.set('referer', up);
        if (request.headers.get('origin')) headers.set('origin', new URL(up).origin);
      }
    }

    if ((request.headers.get('upgrade') || '').toLowerCase() === 'websocket') {
      if (!t.entry.ws) return fail(403, 'WebSockets are not allowed for that site.');
      headers.set('upgrade', 'websocket');
      try { return await fetch(target.href, { headers }); } // the Workers runtime carries the socket both ways
      catch (e) { console.error('websocket upstream failed', target.host, e && e.message); return fail(502, 'The site did not answer.'); }
    }

    let body = null;
    if (request.method === 'POST') {
      const b = await readBody(request);
      if (b.tooBig) return fail(413, 'Request too big.');
      body = b.body;
    }

    let res;
    try {
      res = await fetch(target.href, { method: request.method, headers, body, redirect: 'manual' });
    } catch (e) {
      console.error('upstream failed', target.host, e && e.message);
      return fail(502, 'The site did not answer.');
    }

    const out = new Headers();
    for (const [k, v] of res.headers) if (!DROP_RES.includes(k.toLowerCase())) out.append(k, v);
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) { const c = rewriteSetCookie(sc, t.seg); if (c) out.append('Set-Cookie', c); }
    for (const [k, v] of Object.entries(corsFor(request, sites))) out.set(k, v);
    out.set('X-Content-Type-Options', 'nosniff');
    out.set('Referrer-Policy', 'same-origin'); // keeps the Referer we need to place "/x.js" requests

    const loc = res.headers.get('location');
    if (loc) {
      // Never followed here: each hop comes back to the proxy and is checked again, or leaves the proxy if not approved.
      const to = rewriteLocation(loc, target, self, allow);
      if (to) out.set('Location', to); else out.delete('Location');
    }

    const type = (res.headers.get('content-type') || '').toLowerCase();
    const plain = { status: res.status, statusText: res.statusText, headers: out };
    if (!res.body || request.method === 'HEAD' || [204, 304].includes(res.status)) return new Response(res.body, plain);

    if (type.includes('text/html')) {
      out.delete('content-length'); out.delete('etag');
      // only the arcade may frame these pages
      out.set('Content-Security-Policy', 'frame-ancestors ' + [self, ...sites].join(' '));
      return htmlRewriter(target, self, allow, shimTag).transform(new Response(res.body, plain));
    }
    if (type.includes('text/css') && Number(res.headers.get('content-length') || 0) <= MAX_CSS) {
      const css = await res.text();
      if (css.length <= MAX_CSS) { out.delete('content-length'); out.delete('etag'); return new Response(rewriteCss(css, target, self, allow), plain); }
      return new Response(css, plain);
    }
    return new Response(res.body, plain); // scripts, pictures, sound, fonts: streamed through untouched
  }
};

function htmlRewriter(docUrl, self, allow, shimTag) {
  let base = docUrl, shimmed = false;
  const fix = v => rewriteUrl(v, base, self, allow);
  const attr = name => ({ element(el) { const v = el.getAttribute(name); if (v != null) el.setAttribute(name, fix(v)); } });
  const shimFirst = how => ({ element(el) { if (!shimmed) { shimmed = true; el[how](shimTag, { html: true }); } } });
  // buffer a text node, then rewrite it whole
  const textOf = fn => { let buf = ''; return { text(chunk) { buf += chunk.text; if (chunk.lastInTextNode) { chunk.replace(fn(buf), { html: true }); buf = ''; } else chunk.remove(); } }; };
  return new HTMLRewriter()
    .on('head', shimFirst('prepend'))
    .on('body', shimFirst('prepend'))
    .on('script', shimFirst('before'))
    .on('base[href]', { element(el) { try { base = new URL(el.getAttribute('href'), docUrl); } catch (e) {} el.setAttribute('href', fix(el.getAttribute('href'))); } })
    .on('meta[http-equiv]', { element(el) {
      const h = (el.getAttribute('http-equiv') || '').toLowerCase();
      if (h === 'content-security-policy') el.remove();
      if (h === 'refresh') { const c = el.getAttribute('content') || ''; el.setAttribute('content', c.replace(/(url=)(.+)$/i, (m, a, u) => a + fix(u.replace(/^['"]|['"]$/g, '')))); }
    } })
    .on('[integrity]', { element(el) { el.removeAttribute('integrity'); } }) // rewritten files no longer match their hash
    .on('[src]', attr('src'))
    .on('[href]:not(base)', attr('href'))
    .on('[action]', attr('action'))
    .on('[poster]', attr('poster'))
    .on('object[data]', attr('data'))
    .on('[background]', attr('background'))
    .on('[srcset]', { element(el) { el.setAttribute('srcset', rewriteSrcset(el.getAttribute('srcset'), base, self, allow)); } })
    .on('[style]', { element(el) { el.setAttribute('style', rewriteCss(el.getAttribute('style'), base, self, allow)); } })
    .on('style', textOf(t => rewriteCss(t, base, self, allow)))
    .on('script:not([src])', textOf(t => rewriteScriptText(t, self, allow)));
}
