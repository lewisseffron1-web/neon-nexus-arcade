/**
 * Runs first in every page the proxy serves (put inline into <head>).
 * Pages build many URLs while they run; this sends the ones for approved hosts through the proxy too.
 * Hosts that are not approved are left alone, so they load directly and keep working.
 * Must stay self-contained: it is sent to the browser as source text.
 */
export function shim(C) {
  if (window.__nxProxy) return;
  window.__nxProxy = true;
  const P = location.origin;
  const segM = /^\/p\/([^/]+)\//.exec(location.pathname);
  const SEG = segM ? segM[1] : '';
  const allowed = (host, path) => C.allow.find(e => (host === e.host || (e.sub && host.endsWith('.' + e.host))) && (!e.paths || e.paths.some(p => path.startsWith(p))));

  function wrap(input) {
    if (input == null) return input;
    const s = String(input);
    if (!s || /^(data|blob|javascript|about|mailto|tel):/i.test(s) || s[0] === '#') return input;
    let u;
    try { u = new URL(s, document.baseURI); } catch (e) { return input; }
    const sameHost = u.host === location.host;
    if (sameHost) {
      if (u.pathname.startsWith('/p/') || !SEG) return input;
      return (u.protocol.startsWith('ws') ? u.protocol + '//' + u.host : P) + '/p/' + SEG + u.pathname + u.search + u.hash; // "/x.js" -> this site's folder
    }
    if (!/^(https?|wss?):$/.test(u.protocol) || u.port) return input;
    const host = u.hostname.toLowerCase(), e = allowed(host, u.pathname);
    if (!e) return input; // not approved: goes direct
    const plain = (u.protocol === 'http:' || u.protocol === 'ws:') && e.http;
    const base = u.protocol.startsWith('ws') ? P.replace(/^http/, 'ws') : P;
    return base + '/p/' + (plain ? 'http:' : '') + host + u.pathname + u.search + u.hash;
  }
  window.__nxWrap = wrap;

  const of = window.fetch;
  if (of) window.fetch = function (input, init) {
    if (input instanceof Request) { const w = wrap(input.url); if (w !== input.url) input = new Request(w, input); }
    else input = wrap(input);
    return of.call(this, input, init);
  };
  const xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, url, ...rest) { return xo.call(this, m, wrap(url), ...rest); };
  const wrapCtor = name => {
    const O = window[name]; if (!O) return;
    const W = function (url, ...rest) { return new O(wrap(url), ...rest); };
    W.prototype = O.prototype;
    for (const k of Object.getOwnPropertyNames(O)) if (!(k in W)) try { W[k] = O[k]; } catch (e) {}
    window[name] = W;
  };
  ['WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'Audio'].forEach(wrapCtor);
  if (navigator.sendBeacon) { const sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (url, data) => sb(wrap(url), data); }
  const wo = window.open; window.open = function (url, ...rest) { return wo.call(this, url == null ? url : wrap(url), ...rest); };
  for (const k of ['pushState', 'replaceState']) { const f = history[k]; history[k] = function (st, t, url) { return f.call(this, st, t, url == null ? url : wrap(url)); }; }

  // element.src = '...' and setAttribute('src', '...')
  const props = [['HTMLScriptElement', 'src'], ['HTMLImageElement', 'src'], ['HTMLIFrameElement', 'src'], ['HTMLMediaElement', 'src'],
    ['HTMLSourceElement', 'src'], ['HTMLLinkElement', 'href'], ['HTMLEmbedElement', 'src'], ['HTMLObjectElement', 'data'], ['HTMLFormElement', 'action'], ['HTMLInputElement', 'src'], ['HTMLTrackElement', 'src']];
  for (const [cls, prop] of props) {
    const C2 = window[cls]; if (!C2) continue;
    const d = Object.getOwnPropertyDescriptor(C2.prototype, prop); if (!d || !d.set) continue;
    Object.defineProperty(C2.prototype, prop, { ...d, set(v) { d.set.call(this, wrap(v)); } });
  }
  // HTML strings (innerHTML, insertAdjacentHTML, document.write): approved absolute URLs inside them
  const wrapHtml = h => typeof h !== 'string' ? h : h.replace(/(https?:)?\/\/([a-z0-9.-]+\.[a-z]{2,})(\/[^\s"'<>)]*)?/gi, m => {
    const w = wrap(m.startsWith('//') ? location.protocol + m : m);
    return w === m || w === location.protocol + m ? m : w;
  });
  for (const [obj, prop] of [[Element.prototype, 'innerHTML'], [Element.prototype, 'outerHTML'], [window.ShadowRoot && ShadowRoot.prototype, 'innerHTML']]) {
    const d = obj && Object.getOwnPropertyDescriptor(obj, prop); if (!d || !d.set) continue;
    Object.defineProperty(obj, prop, { ...d, set(v) { d.set.call(this, wrapHtml(v)); } });
  }
  const iah = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (pos, h) { return iah.call(this, pos, wrapHtml(h)); };
  // el.style.backgroundImage = 'url(https://...)' and friends
  const CSD = window.CSSStyleDeclaration && CSSStyleDeclaration.prototype;
  if (CSD) {
    // newer browsers keep these on CSSStyleProperties, older ones on CSSStyleDeclaration
    for (const proto of [window.CSSStyleProperties && CSSStyleProperties.prototype, CSD]) if (proto) {
      for (const prop of ['background', 'backgroundImage', 'background-image', 'cssText', 'borderImage', 'border-image', 'borderImageSource', 'listStyleImage', 'content', 'cursor', 'maskImage', 'webkitMaskImage']) {
        const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.set) continue;
        Object.defineProperty(proto, prop, { ...d, set(v) { d.set.call(this, wrapHtml(v)); } });
      }
    }
    const st = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style'); // el.style = '...'
    if (st && st.set) Object.defineProperty(HTMLElement.prototype, 'style', { ...st, set(v) { st.set.call(this, wrapHtml(v)); } });
    const sp = CSD.setProperty;
    CSD.setProperty = function (n, v, p) { return sp.call(this, n, wrapHtml(v), p); };
  }
  for (const k of ['write', 'writeln']) { const f = document[k]; document[k] = function (...a) { return f.apply(this, a.map(wrapHtml)); }; }

  const URL_ATTRS = new Set(['src', 'href', 'action', 'data', 'poster']);
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) {
    const k = String(n).toLowerCase();
    return sa.call(this, n, k === 'style' ? wrapHtml(v) : URL_ATTRS.has(k) && !(this instanceof HTMLAnchorElement) ? wrap(v) : v);
  };

  // el.style.background = 'url(...)' can't be hooked in Chrome: fix the style attribute right after,
  // before the browser's next style pass fetches the picture
  const fixStyle = el => { const v = el.getAttribute && el.getAttribute('style'); if (v && v.includes('//')) { const w = wrapHtml(v); if (w !== v) sa.call(el, 'style', w); } };
  new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'attributes') fixStyle(r.target);
      else for (const n of r.addedNodes) if (n.nodeType === 1) { fixStyle(n); n.querySelectorAll('[style]').forEach(fixStyle); }
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });

  // A service worker here would take over every site the proxy carries: refuse it.
  if (navigator.serviceWorker) try {
    Object.defineProperty(navigator.serviceWorker, 'register', { value: () => Promise.reject(new DOMException('Service workers are off on this proxy', 'SecurityError')) });
  } catch (e) {}
}
