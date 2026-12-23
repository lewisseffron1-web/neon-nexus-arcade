# LS Arcade proxy

A separate Cloudflare Worker (`ls-arcade-proxy`). It fetches approved outside sites for the arcade,
so those sites see Cloudflare's address, not the visitor's.

- **Through the proxy:** html5games.com / Famobi games (their pages, game files, sounds, pictures and Famobi's own game APIs), YouTube thumbnails and YouTube title lookups, and TikTok's link lookup (turns a short phone link into the video's number).
- **Direct from the visitor:** ads, payments, Google sign-in, Firebase, and YouTube's and TikTok's players and video. See "Limits" below for why.

It is a separate Worker from the main site (`../wrangler.toml`) on purpose:

1. It can't break the main site. Multiplayer, Durable Objects and arena rooms live in the other Worker and were not changed.
2. Proxied game code runs on the proxy's origin, never on the arcade's. On the same origin it could read the arcade's logins in localStorage.

## How it works

- Address form: `https://<proxy>/p/<host>/<path>`. For example, `/p/games.cdn.famobi.com/html5games/s/x/v1/` fetches `https://games.cdn.famobi.com/html5games/s/x/v1/`. Relative paths inside a game keep working, because every file of a site sits under its own `/p/<host>/` folder.
- **HTML** is rewritten as it streams (`HTMLRewriter`):
  - `src`, `href`, `srcset`, `action`, `poster`, inline styles, `<style>`, and absolute URLs in inline scripts go through the proxy.
  - A small script (`shim.js`) goes first into every page. It sends URLs the game builds while it runs (`fetch`, XHR, `WebSocket`, `Worker`, `new Audio`, `element.src = ...`, `setAttribute`) through the proxy too.
- **CSS** `url()` and `@import` are rewritten for files up to 2 MB. Scripts, images, audio and fonts stream through untouched.
- **Root paths** a page writes at runtime (`/assets/x.js`) are put back in the right site's folder by using the Referer.
- **Redirects** are never followed inside the Worker. Each hop goes back to the browser:
  - If the next host is approved, it comes back through the proxy and is checked again.
  - If not, the browser goes there directly. The proxy never fetches an unapproved address, so a redirect can't be used to get around the allowlist.
- **Cookies** from a site are kept only under that site's `/p/<host>/` path, as partitioned cookies (`Partitioned; SameSite=None; Secure`). That's what still works inside a frame on another site.
- **WebSockets** are carried for hosts marked `ws: true`.
- **Service workers** are refused, because one could take over every site the proxy carries.

## Security

- Only hosts in `allowlist.js`, plus `EXTRA_HOSTS`, are ever fetched.
- These are always refused, even if listed: IP addresses in any form, `localhost`, `.local`, `.internal` and similar, `*.workers.dev`, `*.pages.dev`, `cloudflare.com`, and `lsarcade.com` itself (no loops). Also refused: other ports, `user:pass@`, and plain http unless the entry says `http: true`.
- Only pages the proxy served itself, or the arcade's own pages (`SITE_ORIGINS`), can use it. A bare script or another website gets 403.
- Proxied pages can only be framed by the arcade (`frame-ancestors`).
- Request bodies are capped at 1 MB. Only GET, HEAD, POST and OPTIONS are allowed.
- Visitors' cookies for the arcade, and headers such as `cf-connecting-ip` and `x-forwarded-for`, are never passed to the sites.
- Rate limit: 600 requests a minute per visitor IP, per Cloudflare location (Workers Rate Limiting binding, included in the free plan).

## Approved sites

Edit `allowlist.js`, then redeploy:

```js
{ host: 'example-games.com', sub: true, kind: 'game' },      // and its subdomains
{ host: 'api.example.com', paths: ['/v1/'], kind: 'api' },   // only these paths
{ host: 'rt.example.com', ws: true, kind: 'game' },          // WebSockets too
```

For a quick test without a code change, set `EXTRA_HOSTS` in `wrangler.toml`, or in the dashboard under the Worker's Settings, Variables. It takes a comma-separated list of exact host names.

The arcade itself only sends Famobi games and YouTube pictures and titles and TikTok link lookups to the proxy (`viaProxy()` in `src/js-core.js`). Other links stay direct unless code calls `viaProxy()` for them.

## Deploy (after you approve)

```bash
cd proxy && npx wrangler deploy
```

That creates `https://ls-arcade-proxy.lewisseffron1.workers.dev`. You don't need a DNS record or custom domain for this.

To deploy the site change, push to the branch the main site deploys from, as before. It's already built into `index.html`.

### proxy.lsarcade.com (optional, later)

`lsarcade.com` is added to Cloudflare but is still **pending**: its nameservers still point at GoDaddy.

1. At GoDaddy, change the nameservers to `grace.ns.cloudflare.com` and `lloyd.ns.cloudflare.com`.
2. Wait until Cloudflare shows the zone as Active.
3. In `wrangler.toml`, uncomment `routes = [{ pattern = "proxy.lsarcade.com", custom_domain = true }]` and redeploy. Wrangler creates the DNS record and certificate.
4. In `src/js-core.js`, change `PROXY_ORIGIN` to `https://proxy.lsarcade.com`, then rebuild (`node src/build.js index.html`).

## Test

```bash
cd proxy && npm test   # unit tests: allowlist, SSRF blocks, URL/CSS/cookie/redirect rewriting
```

Local, with the main site:

```bash
npx wrangler dev --port 8787 --inspector-port 9339
```

```bash
cd proxy && npx wrangler dev --port 8788 --var SITE_ORIGINS:http://localhost:8787
```

Then open http://localhost:8787 and run `localStorage.nx_proxy_origin = 'http://127.0.0.1:8788'` in the console. After that, reload and open any html5games.com game.

On the live site, open a Famobi game and check in DevTools, Network, that its files come from `ls-arcade-proxy...workers.dev/p/...`. These should be refused:

```bash
curl -i https://ls-arcade-proxy.lewisseffron1.workers.dev/p/example.com/   # 403, no Referer
```

```bash
curl -i -H "Referer: https://ls-arcade.lewisseffron1.workers.dev/" https://ls-arcade-proxy.lewisseffron1.workers.dev/p/127.0.0.1/   # 403
```

## Limits (be honest with players)

- **Cost.** The free plan gives 100,000 Worker requests a day, shared by this Worker and the main site. Every game file is one request, and a Famobi game loads about 10–150 files. Heavy use can hit the daily limit. After that, proxied games fail until midnight UTC, and players can press "Play direct from Famobi". "Game pictures through Cloudflare too" in Settings is off by default because it costs one request per picture. The Workers Paid plan ($5 a month, 10 million requests) removes this worry. It isn't needed to run.
- **Not every game works.** Pages see the proxy's address in `location` and can't be fooled about that. Some games may check their domain, use service workers, need cross-origin isolation (SharedArrayBuffer), or load URLs in ways the shim can't see, such as inside Web Workers or `<style>` text added by scripts. Those may break or load some files directly. The game page has a "Play direct from Famobi" link, and Settings has an off switch.
- **YouTube's player and video stay direct.** The video links YouTube hands out are locked to the IP that loaded the player (`ip=` in the address). If the player loaded through Cloudflare, the video would refuse to play in your browser. Carrying the video itself would also break YouTube's terms and use huge bandwidth. Thumbnails and titles are proxied. The player, controls, fullscreen, captions and autoplay are YouTube's own and unchanged.
- **Ads, payments, Google and Firebase stay direct.** Ad traffic from Cloudflare addresses looks like invalid traffic and could get the embed banned. Payments and sign-in need the visitor's real session.
- **Famobi's terms.** Check that Famobi is happy with their games being served through a proxy. Their ads and tracking still run.
- **Cloudflare's addresses are shared and change.** Sites see Cloudflare, not one fixed address. Cloudflare also adds a `CF-Worker` header that names the Worker's zone.
