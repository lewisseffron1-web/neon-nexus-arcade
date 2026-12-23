/**
 * Hosts the proxy may fetch. Nothing else is ever fetched by the proxy Worker.
 * To add a site: add a line, then redeploy the proxy (cd proxy && npx wrangler deploy).
 * For a quick test without a code change, set EXTRA_HOSTS in proxy/wrangler.toml (comma list).
 *
 *   host   exact host name (no scheme, no port)
 *   sub    true = also its subdomains (a.host, b.a.host)
 *   paths  only URLs whose path starts with one of these
 *   ws     true = WebSocket connections allowed
 *   http   true = may be fetched over plain http (otherwise always https)
 *   kind   what it is for, shown in errors: game | image | api
 *
 * Left out on purpose (they stay direct from the visitor's browser):
 *   ad networks (googlesyndication, doubleclick, IMA): ad traffic from Cloudflare IPs counts as invalid traffic
 *   payments and logins (xsolla, firebase, google apis): need the visitor's real session
 *   YouTube's player and video (youtube.com/embed, googlevideo.com): video links are locked to
 *     the IP that loaded the player, so playback breaks if the player loads through the proxy
 *   TikTok's player and video: relaying video isn't allowed by TikTok, or on Cloudflare's free plan
 */
export const ALLOW = [
  // html5games.com / Famobi games: the play page, game files, pictures and Famobi's own game APIs
  { host: 'famobi.com', sub: true, kind: 'game' },
  { host: 'html5games.com', sub: true, kind: 'game' },
  // YouTube: thumbnails and the title lookup only
  { host: 'i.ytimg.com', kind: 'image' },
  { host: 'www.youtube.com', paths: ['/oembed'], kind: 'api' },
  { host: 'www.youtube-nocookie.com', paths: ['/oembed'], kind: 'api' },
  // TikTok: the link lookup only
  { host: 'www.tiktok.com', paths: ['/oembed'], kind: 'api' }
];
