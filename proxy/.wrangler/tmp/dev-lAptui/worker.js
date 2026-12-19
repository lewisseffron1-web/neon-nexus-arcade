// allowlist.js
var ALLOW = [
  // html5games.com / Famobi games: the play page, game files, pictures and Famobi's own game APIs
  { host: "famobi.com", sub: true, kind: "game" },
  { host: "html5games.com", sub: true, kind: "game" },
  // YouTube: thumbnails and the title lookup only
  { host: "i.ytimg.com", kind: "image" },
  { host: "www.youtube.com", paths: ["/oembed"], kind: "api" },
  { host: "www.youtube-nocookie.com", paths: ["/oembed"], kind: "api" }
];

// shim.js
function shim(C) {
  if (window.__nxProxy) return;
  window.__nxProxy = true;
  const P = location.origin;
  const segM = /^\/p\/([^/]+)\//.exec(location.pathname);
  const SEG = segM ? segM[1] : "";
  const allowed = (host, path) => C.allow.find((e) => (host === e.host || e.sub && host.endsWith("." + e.host)) && (!e.paths || e.paths.some((p) => path.startsWith(p))));
  function wrap(input) {
    if (input == null) return input;
    const s = String(input);
    if (!s || /^(data|blob|javascript|about|mailto|tel):/i.test(s) || s[0] === "#") return input;
    let u;
    try {
      u = new URL(s, document.baseURI);
    } catch (e2) {
      return input;
    }
    const sameHost = u.host === location.host;
    if (sameHost) {
      if (u.pathname.startsWith("/p/") || !SEG) return input;
      return (u.protocol.startsWith("ws") ? u.protocol + "//" + u.host : P) + "/p/" + SEG + u.pathname + u.search + u.hash;
    }
    if (!/^(https?|wss?):$/.test(u.protocol) || u.port) return input;
    const host = u.hostname.toLowerCase(), e = allowed(host, u.pathname);
    if (!e) return input;
    const plain = (u.protocol === "http:" || u.protocol === "ws:") && e.http;
    const base = u.protocol.startsWith("ws") ? P.replace(/^http/, "ws") : P;
    return base + "/p/" + (plain ? "http:" : "") + host + u.pathname + u.search + u.hash;
  }
  window.__nxWrap = wrap;
  const of = window.fetch;
  if (of) window.fetch = function(input, init) {
    if (input instanceof Request) {
      const w = wrap(input.url);
      if (w !== input.url) input = new Request(w, input);
    } else input = wrap(input);
    return of.call(this, input, init);
  };
  const xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(m, url, ...rest) {
    return xo.call(this, m, wrap(url), ...rest);
  };
  const wrapCtor = (name) => {
    const O = window[name];
    if (!O) return;
    const W = function(url, ...rest) {
      return new O(wrap(url), ...rest);
    };
    W.prototype = O.prototype;
    for (const k of Object.getOwnPropertyNames(O)) if (!(k in W)) try {
      W[k] = O[k];
    } catch (e) {
    }
    window[name] = W;
  };
  ["WebSocket", "EventSource", "Worker", "SharedWorker", "Audio"].forEach(wrapCtor);
  if (navigator.sendBeacon) {
    const sb = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => sb(wrap(url), data);
  }
  const wo = window.open;
  window.open = function(url, ...rest) {
    return wo.call(this, url == null ? url : wrap(url), ...rest);
  };
  for (const k of ["pushState", "replaceState"]) {
    const f = history[k];
    history[k] = function(st, t, url) {
      return f.call(this, st, t, url == null ? url : wrap(url));
    };
  }
  const props = [
    ["HTMLScriptElement", "src"],
    ["HTMLImageElement", "src"],
    ["HTMLIFrameElement", "src"],
    ["HTMLMediaElement", "src"],
    ["HTMLSourceElement", "src"],
    ["HTMLLinkElement", "href"],
    ["HTMLEmbedElement", "src"],
    ["HTMLObjectElement", "data"],
    ["HTMLFormElement", "action"],
    ["HTMLInputElement", "src"],
    ["HTMLTrackElement", "src"]
  ];
  for (const [cls, prop] of props) {
    const C2 = window[cls];
    if (!C2) continue;
    const d = Object.getOwnPropertyDescriptor(C2.prototype, prop);
    if (!d || !d.set) continue;
    Object.defineProperty(C2.prototype, prop, { ...d, set(v) {
      d.set.call(this, wrap(v));
    } });
  }
  const URL_ATTRS = /* @__PURE__ */ new Set(["src", "href", "action", "data", "poster"]);
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(n, v) {
    const k = String(n).toLowerCase();
    return sa.call(this, n, URL_ATTRS.has(k) && !(this instanceof HTMLAnchorElement) ? wrap(v) : v);
  };
  if (navigator.serviceWorker) try {
    Object.defineProperty(navigator.serviceWorker, "register", { value: () => Promise.reject(new DOMException("Service workers are off on this proxy", "SecurityError")) });
  } catch (e) {
  }
}

// core.js
var BLOCKED_SUFFIXES = ["localhost", "local", "internal", "intranet", "lan", "home", "corp", "arpa", "workers.dev", "pages.dev", "cloudflare.com", "cloudflareclient.com", "cloudflare-dns.com", "lsarcade.com"];
function isSafeHost(host) {
  if (typeof host !== "string" || host.length > 253) return false;
  host = host.toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(host)) return false;
  if (!host.includes(".") || host.startsWith(".") || host.endsWith(".") || host.includes("..")) return false;
  if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) return false;
  const labels = host.split(".");
  if (labels.some((l) => !l || l.length > 63 || l.startsWith("-") || l.endsWith("-"))) return false;
  if (/^[0-9]+$/.test(labels[labels.length - 1])) return false;
  return !BLOCKED_SUFFIXES.some((s) => host === s || host.endsWith("." + s));
}
function buildAllow(list, extra) {
  const out = list.map((e) => ({ ...e, host: e.host.toLowerCase() }));
  for (const h of String(extra || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) out.push({ host: h, ws: true, kind: "extra" });
  return out.filter((e) => isSafeHost(e.host));
}
function findEntry(host, path, allow) {
  host = String(host || "").toLowerCase();
  if (!isSafeHost(host)) return null;
  for (const e of allow) {
    if (host !== e.host && !(e.sub && host.endsWith("." + e.host))) continue;
    if (e.paths && !e.paths.some((p) => String(path || "/").startsWith(p))) continue;
    return e;
  }
  return null;
}
function targetFromPath(pathname, search, allow) {
  const m = /^\/p\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!m) return { status: 404, error: "Not a proxy address." };
  let seg = decodeURIComponent(m[1]).toLowerCase(), scheme = "https:";
  if (seg.startsWith("http:")) {
    scheme = "http:";
    seg = seg.slice(5);
  }
  const path = m[2] || "/";
  const entry = findEntry(seg, path, allow);
  if (!entry) return { status: 403, error: "That site is not on the approved list." };
  if (scheme === "http:" && !entry.http) return { status: 403, error: "That site is only allowed over https." };
  let url;
  try {
    url = new URL(scheme + "//" + seg + path + (search || ""));
  } catch (e) {
    return { status: 400, error: "Bad address." };
  }
  if (url.hostname !== seg || url.port || url.username || url.password) return { status: 400, error: "Bad address." };
  return { url, entry, seg: (scheme === "http:" ? "http:" : "") + seg };
}
var segOf = (u) => (u.protocol === "http:" || u.protocol === "ws:" ? "http:" : "") + u.hostname;
function toProxy(abs, origin, allow) {
  let u;
  try {
    u = abs instanceof URL ? abs : new URL(abs);
  } catch (e2) {
    return null;
  }
  if (!/^(https?|wss?):$/.test(u.protocol) || u.port || u.username) return null;
  const e = findEntry(u.hostname, u.pathname, allow);
  if (!e) return null;
  if ((u.protocol === "http:" || u.protocol === "ws:") && !e.http) u = new URL(u.href.replace(/^(http|ws):/, (m) => m === "http:" ? "https:" : "wss:"));
  const o = /^wss?:$/.test(u.protocol) ? origin.replace(/^http/, "ws") : origin;
  return o + "/p/" + segOf(u) + u.pathname + u.search + u.hash;
}
function rewriteUrl(value, docUrl, origin, allow) {
  const v = String(value).trim();
  if (!v || /^(data|blob|javascript|about|mailto|tel|#)/i.test(v)) return value;
  let abs;
  try {
    abs = new URL(v, docUrl);
  } catch (e) {
    return value;
  }
  return toProxy(abs, origin, allow) || abs.href;
}
function rewriteSrcset(value, docUrl, origin, allow) {
  return String(value).split(",").map((part) => {
    const m = /^(\s*)(\S+)(.*)$/.exec(part);
    return m ? m[1] + rewriteUrl(m[2], docUrl, origin, allow) + m[3] : part;
  }).join(",");
}
function rewriteCss(css, docUrl, origin, allow) {
  return String(css).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (all, q, u) => `url(${q}${rewriteUrl(u, docUrl, origin, allow)}${q})`).replace(/@import\s+(['"])([^'"]+)\1/gi, (all, q, u) => `@import ${q}${rewriteUrl(u, docUrl, origin, allow)}${q}`);
}
function rewriteScriptText(js, origin, allow) {
  return String(js).replace(/(https?:)?(\\?\/\\?\/)([a-z0-9.-]+\.[a-z]{2,})(?=[\\/"'?#:]|$)/gi, (all, proto, slashes, host) => {
    const e = findEntry(host, "/", allow);
    if (!e || e.paths) return all;
    const esc = slashes.includes("\\");
    const seg = (proto === "http:" && e.http ? "http:" : "") + host.toLowerCase();
    const out = origin + "/p/" + seg;
    return esc ? out.replace(/\//g, "\\/") : out;
  });
}
function rewriteSetCookie(sc, seg) {
  const parts = String(sc).split(";").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  let path = "/";
  const keep = [parts[0]];
  for (const p of parts.slice(1)) {
    const [k, ...rest] = p.split("=");
    const key = k.trim().toLowerCase();
    if (key === "path") path = rest.join("=").trim() || "/";
    else if (["domain", "samesite", "secure", "partitioned"].includes(key)) continue;
    else keep.push(p);
  }
  if (!path.startsWith("/")) path = "/";
  keep.push("Path=/p/" + seg + path, "Secure", "SameSite=None", "Partitioned");
  return keep.join("; ");
}
function rewriteLocation(loc, from, origin, allow) {
  let abs;
  try {
    abs = new URL(loc, from);
  } catch (e) {
    return null;
  }
  return toProxy(abs, origin, allow) || (/^https?:$/.test(abs.protocol) ? abs.href : null);
}
function recoverFromReferer(pathname, search, referer, origin) {
  if (!referer) return null;
  let r;
  try {
    r = new URL(referer);
  } catch (e) {
    return null;
  }
  if (r.origin !== origin) return null;
  const m = /^\/p\/([^/]+)\//.exec(r.pathname);
  return m ? origin + "/p/" + m[1] + pathname + (search || "") : null;
}

// worker.js
var MAX_BODY = 1024 * 1024;
var MAX_CSS = 2 * 1024 * 1024;
var METHODS = /* @__PURE__ */ new Set(["GET", "HEAD", "POST", "OPTIONS"]);
var PASS_REQ = ["accept", "accept-language", "cache-control", "content-type", "if-match", "if-modified-since", "if-none-match", "if-range", "pragma", "range", "user-agent", "x-requested-with", "cookie", "authorization", "sec-websocket-protocol", "sec-websocket-extensions"];
var DROP_RES = [
  "content-security-policy",
  "content-security-policy-report-only",
  "x-frame-options",
  "strict-transport-security",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy",
  "clear-site-data",
  "service-worker-allowed",
  "report-to",
  "reporting-endpoints",
  "nel",
  "alt-svc",
  "set-cookie",
  "access-control-allow-origin",
  "access-control-allow-credentials",
  "public-key-pins",
  "expect-ct",
  "origin-agent-cluster",
  "permissions-policy"
];
var cached;
function setup(env) {
  if (cached && cached.extra === env.EXTRA_HOSTS) return cached;
  const allow = buildAllow(ALLOW, env.EXTRA_HOSTS);
  const sites = String(env.SITE_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const cfg = JSON.stringify({ allow: allow.map(({ host, sub, paths, http }) => ({ host, sub, paths, http })) }).replace(/</g, "\\u003c");
  cached = { extra: env.EXTRA_HOSTS, allow, sites, shimTag: `<script>(${shim.toString()})(${cfg});<\/script>` };
  return cached;
}
var fail = (status, msg, extra) => new Response(msg + "\n", { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
var originOf = (h) => {
  try {
    return new URL(h).origin;
  } catch (e) {
    return null;
  }
};
function callerOk(request, self, sites) {
  if (request.headers.get("sec-fetch-site") === "same-origin") return true;
  const from = originOf(request.headers.get("origin") || "") || originOf(request.headers.get("referer") || "");
  return !!from && (from === self || sites.includes(from));
}
async function readBody(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) return { tooBig: true };
  if (!request.body) return { body: null };
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      reader.cancel().catch(() => {
      });
      return { tooBig: true };
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return { body: out };
}
function corsFor(request, sites) {
  const o = request.headers.get("origin");
  return o && sites.includes(o) ? { "Access-Control-Allow-Origin": o, "Vary": "Origin" } : {};
}
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const self = url.origin;
    const { allow, sites, shimTag } = setup(env);
    if (url.pathname === "/healthz") return fail(200, "ok");
    if (url.pathname === "/" || url.pathname === "/robots.txt") return fail(200, "User-agent: *\nDisallow: /", { "Content-Type": "text/plain" });
    if (!METHODS.has(request.method)) return fail(405, "Method not allowed.");
    if (request.headers.get("service-worker") === "script") return fail(403, "Service workers are off on this proxy.");
    if (!url.pathname.startsWith("/p/")) {
      const to = recoverFromReferer(url.pathname, url.search, request.headers.get("referer"), self);
      return to ? Response.redirect(to, 307) : fail(404, "Not found.");
    }
    if (!callerOk(request, self, sites)) return fail(403, "This proxy only works inside LS Arcade.");
    if (env.RATE_LIMIT) {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const { success } = await env.RATE_LIMIT.limit({ key: ip });
      if (!success) return fail(429, "Too many requests. Wait a minute and try again.", { "Retry-After": "60" });
    }
    const t = targetFromPath(url.pathname, url.search, allow);
    if (t.error) return fail(t.status, t.error);
    const target = t.url;
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...corsFor(request, sites), "Access-Control-Allow-Methods": "GET, HEAD, POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
    }
    const headers = new Headers();
    for (const k of PASS_REQ) {
      const v = request.headers.get(k);
      if (v) headers.set(k, v);
    }
    const ref = request.headers.get("referer");
    if (ref && originOf(ref) === self) {
      const back = /^\/p\/([^/]+)(\/.*)?$/.exec(new URL(ref).pathname);
      if (back) {
        const seg = decodeURIComponent(back[1]);
        const up = (seg.startsWith("http:") ? "http://" + seg.slice(5) : "https://" + seg) + (back[2] || "/");
        headers.set("referer", up);
        if (request.headers.get("origin")) headers.set("origin", new URL(up).origin);
      }
    }
    if ((request.headers.get("upgrade") || "").toLowerCase() === "websocket") {
      if (!t.entry.ws) return fail(403, "WebSockets are not allowed for that site.");
      headers.set("upgrade", "websocket");
      try {
        return await fetch(target.href, { headers });
      } catch (e) {
        return fail(502, "The site did not answer.");
      }
    }
    let body = null;
    if (request.method === "POST") {
      const b = await readBody(request);
      if (b.tooBig) return fail(413, "Request too big.");
      body = b.body;
    }
    let res;
    try {
      res = await fetch(target.href, { method: request.method, headers, body, redirect: "manual" });
    } catch (e) {
      return fail(502, "The site did not answer.");
    }
    const out = new Headers();
    for (const [k, v] of res.headers) if (!DROP_RES.includes(k.toLowerCase())) out.append(k, v);
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const c = rewriteSetCookie(sc, t.seg);
      if (c) out.append("Set-Cookie", c);
    }
    for (const [k, v] of Object.entries(corsFor(request, sites))) out.set(k, v);
    out.set("X-Content-Type-Options", "nosniff");
    out.set("Referrer-Policy", "same-origin");
    const loc = res.headers.get("location");
    if (loc) {
      const to = rewriteLocation(loc, target, self, allow);
      if (to) out.set("Location", to);
      else out.delete("Location");
    }
    const type = (res.headers.get("content-type") || "").toLowerCase();
    const plain = { status: res.status, statusText: res.statusText, headers: out };
    if (!res.body || request.method === "HEAD" || [204, 304].includes(res.status)) return new Response(res.body, plain);
    if (type.includes("text/html")) {
      out.delete("content-length");
      out.delete("etag");
      out.set("Content-Security-Policy", "frame-ancestors " + [self, ...sites].join(" "));
      return htmlRewriter(target, self, allow, shimTag).transform(new Response(res.body, plain));
    }
    if (type.includes("text/css") && Number(res.headers.get("content-length") || 0) <= MAX_CSS) {
      const css = await res.text();
      if (css.length <= MAX_CSS) {
        out.delete("content-length");
        out.delete("etag");
        return new Response(rewriteCss(css, target, self, allow), plain);
      }
      return new Response(css, plain);
    }
    return new Response(res.body, plain);
  }
};
function htmlRewriter(docUrl, self, allow, shimTag) {
  let base = docUrl, shimmed = false;
  const fix = (v) => rewriteUrl(v, base, self, allow);
  const attr = (name) => ({ element(el) {
    const v = el.getAttribute(name);
    if (v != null) el.setAttribute(name, fix(v));
  } });
  const shimFirst = (how) => ({ element(el) {
    if (!shimmed) {
      shimmed = true;
      el[how](shimTag, { html: true });
    }
  } });
  const textOf = (fn) => {
    let buf = "";
    return { text(chunk) {
      buf += chunk.text;
      if (chunk.lastInTextNode) {
        chunk.replace(fn(buf), { html: true });
        buf = "";
      } else chunk.remove();
    } };
  };
  return new HTMLRewriter().on("head", shimFirst("prepend")).on("body", shimFirst("prepend")).on("script", shimFirst("before")).on("base[href]", { element(el) {
    try {
      base = new URL(el.getAttribute("href"), docUrl);
    } catch (e) {
    }
    el.setAttribute("href", fix(el.getAttribute("href")));
  } }).on("meta[http-equiv]", { element(el) {
    const h = (el.getAttribute("http-equiv") || "").toLowerCase();
    if (h === "content-security-policy") el.remove();
    if (h === "refresh") {
      const c = el.getAttribute("content") || "";
      el.setAttribute("content", c.replace(/(url=)(.+)$/i, (m, a, u) => a + fix(u.replace(/^['"]|['"]$/g, ""))));
    }
  } }).on("[integrity]", { element(el) {
    el.removeAttribute("integrity");
  } }).on("[src]", attr("src")).on("[href]:not(base)", attr("href")).on("[action]", attr("action")).on("[poster]", attr("poster")).on("object[data]", attr("data")).on("[background]", attr("background")).on("[srcset]", { element(el) {
    el.setAttribute("srcset", rewriteSrcset(el.getAttribute("srcset"), base, self, allow));
  } }).on("[style]", { element(el) {
    el.setAttribute("style", rewriteCss(el.getAttribute("style"), base, self, allow));
  } }).on("style", textOf((t) => rewriteCss(t, base, self, allow))).on("script:not([src])", textOf((t) => rewriteScriptText(t, self, allow)));
}

// ../../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
};
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
var jsonError = async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
};
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-nfAIem/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}

// .wrangler/tmp/bundle-nfAIem/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  };
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      };
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = (request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    };
    #dispatcher = (type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    };
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
