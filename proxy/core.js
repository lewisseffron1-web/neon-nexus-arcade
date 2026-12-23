/**
 * Pure helpers for the proxy: which URLs are allowed, and how URLs are written in proxy form.
 * Proxy form: <proxy origin>/p/<host>/<path>   (https upstream)
 *             <proxy origin>/p/http:<host>/<path>   (plain http upstream, only when the entry says http: true)
 * No Workers-only APIs here, so node --test can load it.
 */

// Hosts the proxy never fetches, even if someone adds them to the allowlist by mistake.
const BLOCKED_SUFFIXES = ['localhost', 'local', 'internal', 'intranet', 'lan', 'home', 'corp', 'arpa', 'workers.dev', 'pages.dev', 'cloudflare.com', 'cloudflareclient.com', 'cloudflare-dns.com', 'lsarcade.com'];

export function isSafeHost(host) {
  if (typeof host !== 'string' || host.length > 253) return false;
  host = host.toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(host)) return false;            // also rejects [ipv6], user:pass@, ports
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) return false; // IPv4 literals in any form
  const labels = host.split('.');
  if (labels.some(l => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-'))) return false;
  if (/^[0-9]+$/.test(labels[labels.length - 1])) return false; // numeric TLD = some IP trick
  return !BLOCKED_SUFFIXES.some(s => host === s || host.endsWith('.' + s));
}

// EXTRA_HOSTS="a.example.com, b.example.org" adds exact hosts (with WebSockets) without a code change.
export function buildAllow(list, extra) {
  const out = list.map(e => ({ ...e, host: e.host.toLowerCase() }));
  for (const h of String(extra || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)) out.push({ host: h, ws: true, kind: 'extra' });
  return out.filter(e => isSafeHost(e.host));
}

export function findEntry(host, path, allow) {
  host = String(host || '').toLowerCase();
  if (!isSafeHost(host)) return null;
  for (const e of allow) {
    if (host !== e.host && !(e.sub && host.endsWith('.' + e.host))) continue;
    if (e.paths && !e.paths.some(p => String(path || '/').startsWith(p))) continue;
    return e;
  }
  return null;
}

// '/p/<seg>/rest' -> { url, entry } or { error, status }
export function targetFromPath(pathname, search, allow) {
  const m = /^\/p\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!m) return { status: 404, error: 'Not a proxy address.' };
  let seg = decodeURIComponent(m[1]).toLowerCase(), scheme = 'https:';
  if (seg.startsWith('http:')) { scheme = 'http:'; seg = seg.slice(5); }
  const path = m[2] || '/';
  const entry = findEntry(seg, path, allow);
  if (!entry) return { status: 403, error: 'That site is not on the approved list.' };
  if (scheme === 'http:' && !entry.http) return { status: 403, error: 'That site is only allowed over https.' };
  let url;
  try { url = new URL(scheme + '//' + seg + path + (search || '')); } catch (e) { return { status: 400, error: 'Bad address.' }; }
  if (url.hostname !== seg || url.port || url.username || url.password) return { status: 400, error: 'Bad address.' };
  return { url, entry, seg: (scheme === 'http:' ? 'http:' : '') + seg };
}

export const segOf = u => (u.protocol === 'http:' || u.protocol === 'ws:' ? 'http:' : '') + u.hostname;

// Absolute upstream URL -> proxy URL, or null when the proxy must not carry it (it then stays direct).
export function toProxy(abs, origin, allow) {
  let u;
  try { u = abs instanceof URL ? abs : new URL(abs); } catch (e) { return null; }
  if (!/^(https?|wss?):$/.test(u.protocol) || u.port || u.username) return null;
  const e = findEntry(u.hostname, u.pathname, allow);
  if (!e) return null;
  if ((u.protocol === 'http:' || u.protocol === 'ws:') && !e.http) u = new URL(u.href.replace(/^(http|ws):/, m => m === 'http:' ? 'https:' : 'wss:'));
  const o = /^wss?:$/.test(u.protocol) ? origin.replace(/^http/, 'ws') : origin;
  return o + '/p/' + segOf(u) + u.pathname + u.search + u.hash;
}

// An attribute value (src, href, ...) inside a page fetched from docUrl -> what the browser should load.
export function rewriteUrl(value, docUrl, origin, allow) {
  const v = String(value).trim();
  if (!v || /^(data|blob|javascript|about|mailto|tel|#)/i.test(v)) return value;
  let abs;
  try { abs = new URL(v, docUrl); } catch (e) { return value; }
  return toProxy(abs, origin, allow) || abs.href; // not allowed: absolute, so it loads straight from its site
}

export function rewriteSrcset(value, docUrl, origin, allow) {
  return String(value).split(',').map(part => {
    const m = /^(\s*)(\S+)(.*)$/.exec(part);
    return m ? m[1] + rewriteUrl(m[2], docUrl, origin, allow) + m[3] : part;
  }).join(',');
}

export function rewriteCss(css, docUrl, origin, allow) {
  return String(css)
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (all, q, u) => `url(${q}${rewriteUrl(u, docUrl, origin, allow)}${q})`)
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (all, q, u) => `@import ${q}${rewriteUrl(u, docUrl, origin, allow)}${q}`);
}

// Absolute URLs written inside inline scripts (for example a redirect target), escaped or not.
export function rewriteScriptText(js, origin, allow) {
  return String(js).replace(/(https?:)?(\\?\/\\?\/)([a-z0-9.-]+\.[a-z]{2,})(?=[\\/"'?#:]|$)/gi, (all, proto, slashes, host) => {
    const e = findEntry(host, '/', allow);
    if (!e || e.paths) return all;
    const esc = slashes.includes('\\');
    const seg = (proto === 'http:' && e.http ? 'http:' : '') + host.toLowerCase();
    const out = origin + '/p/' + seg;
    return esc ? out.replace(/\//g, '\\/') : out;
  });
}

// Upstream Set-Cookie -> cookie kept only for that site's part of the proxy (Path=/p/<seg>/...).
export function rewriteSetCookie(sc, seg) {
  const parts = String(sc).split(';').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  let path = '/';
  const keep = [parts[0]];
  for (const p of parts.slice(1)) {
    const [k, ...rest] = p.split('='); const key = k.trim().toLowerCase();
    if (key === 'path') path = rest.join('=').trim() || '/';
    else if (['domain', 'samesite', 'secure', 'partitioned'].includes(key)) continue;
    else keep.push(p);
  }
  if (!path.startsWith('/')) path = '/';
  // the games run in a frame on another site: only partitioned cookies (CHIPS) still work there
  keep.push('Path=/p/' + seg + path, 'Secure', 'SameSite=None', 'Partitioned');
  return keep.join('; ');
}

// Redirect target -> proxy URL if allowed, else the plain URL (the browser goes there directly; the proxy never fetches it).
export function rewriteLocation(loc, from, origin, allow) {
  let abs;
  try { abs = new URL(loc, from); } catch (e) { return null; }
  return toProxy(abs, origin, allow) || (/^https?:$/.test(abs.protocol) ? abs.href : null);
}

// A request that missed the /p/ prefix (a page wrote "/assets/x.js"): find its site from the Referer.
export function recoverFromReferer(pathname, search, referer, origin) {
  if (!referer) return null;
  let r;
  try { r = new URL(referer); } catch (e) { return null; }
  if (r.origin !== origin) return null;
  const m = /^\/p\/([^/]+)\//.exec(r.pathname);
  return m ? origin + '/p/' + m[1] + pathname + (search || '') : null;
}
