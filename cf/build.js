'use strict';
/**
 * Builds cf/dist: the static files Cloudflare serves for LS Arcade, plus a _headers file with the
 * same security headers server.js sends. Run: node cf/build.js (wrangler runs it on deploy).
 */
process.env.NN_PLATFORM = 'cf'; // load server.js for its constants without starting a server
const fs = require('node:fs');
const path = require('node:path');
const { OSS_SHIM, OSS_CSP, AI_HEADERS } = require('../server.js');
const site = require('../src/build.js').build();

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'dist');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let files = 0, bytes = 0;
function put(rel, data) {
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
  files++; bytes += data.length;
  if (data.length > 25 * 1024 * 1024) throw new Error(rel + ' is over Cloudflare\'s 25 MiB file limit');
}
function copyTree(from, to, transform) {
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue; // server.js never serves hidden files
    const src = path.join(from, ent.name), rel = path.join(to, ent.name);
    if (ent.isDirectory()) copyTree(src, rel, transform);
    else if (ent.isFile()) put(rel, transform ? transform(rel, fs.readFileSync(src)) : fs.readFileSync(src));
  }
}

for (const [f, text] of Object.entries({ 'index.html': site.page, 'ls-arcade.html': site.single, ...site.files })) put(f, Buffer.from(text));
for (const f of ['room', 'peer']) put(f + '.js', fs.readFileSync(path.join(ROOT, 'src', `js-${f}.js`)));
for (const f of ['sw.js', 'manifest.webmanifest']) put(f, fs.readFileSync(path.join(ROOT, f)));
copyTree(path.join(ROOT, 'icons'), 'icons');
copyTree(path.join(ROOT, 'flags'), 'flags');
copyTree(path.join(ROOT, 'arena', 'web'), 'arena');
copyTree(path.join(ROOT, 'nimbus', 'web'), 'nimbus');
copyTree(path.join(ROOT, 'undercut', 'web'), 'undercut');
copyTree(path.join(ROOT, 'nighttrain', 'web'), 'nighttrain');
copyTree(path.join(ROOT, 'ai', 'web'), 'ai');
put('games/html5games.json', fs.readFileSync(path.join(ROOT, 'catalog', 'html5games.json')));
// open-source games: the storage shim goes into every page's <head>, as server.js does
copyTree(path.join(ROOT, 'oss'), 'oss', (rel, buf) => {
  if (!/\.html?$/i.test(rel)) return buf;
  const html = buf.toString('utf8');
  return Buffer.from(/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + OSS_SHIM) : OSS_SHIM + html);
});

// the site's own files are listed one by one: Cloudflare puts a folder's headers on "not found" as well, and a browser would remember that for a year
const ARENA_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'none'";
fs.writeFileSync(path.join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
/sw.js
  Cache-Control: no-cache
${Object.keys(site.files).map(f => f + '\n  Cache-Control: public, max-age=31536000, immutable').join('\n')}
/oss/*
  Access-Control-Allow-Origin: *
  Content-Security-Policy: ${OSS_CSP}
  Referrer-Policy: no-referrer
/arena/*
  Cache-Control: no-cache
  Content-Security-Policy: ${ARENA_CSP}
/nimbus/*
  Cache-Control: no-cache
  Content-Security-Policy: ${ARENA_CSP}
/undercut/*
  Cache-Control: no-cache
  Content-Security-Policy: ${ARENA_CSP}
/nighttrain/*
  Cache-Control: no-cache
  Content-Security-Policy: ${ARENA_CSP}
/ai/*
  Cache-Control: no-cache
${Object.entries(AI_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join('\n')}
/flags/*
  Cache-Control: public, max-age=2592000
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'
/games/*
  Cache-Control: public, max-age=3600
`);
console.log(`cf/dist: ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
