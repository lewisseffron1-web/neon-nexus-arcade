'use strict';
/**
 * Puts the site's page together from the files in this folder, in two shapes:
 *   build().page and .files   what the server sends: a small page, the code and styles every tab needs, and one more
 *                             file per part (PARTS) and per theme, fetched when it's needed (js-parts.js, js-themes.js)
 *   build().single            the whole site in one file, to keep or to open straight from a disk
 * node src/build.js index.html writes the one-file version.
 */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const r = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const dir = d => fs.readdirSync(path.join(__dirname, d)).filter(f => !f.startsWith('.')).sort().map(f => d + '/' + f);

// Joined in this order. A name declared in a part can't be used by the shell until that part is in: test/names.js checks.
const SHELL = ['js-core', 'js-parts', 'js-stations', 'js-games', 'js-panic', 'js-season', 'js-daily', 'js-profile', 'js-room', 'js-duel', 'js-extras', 'js-net', 'js-admin', 'js-gate', 'js-themes',
  'js-party', 'js-together', 'js-versus', 'js-find', 'js-whatsnew', 'js-quests', 'js-init'].map(f => f + '.js');
const PARTS = {
  chess: ['js-engine.js', 'js-chess.js', 'js-review.js', 'js-online.js'],
  arcade: ['js-arcade.js', 'js-orbit.js', 'js-words-data.js', 'js-mini.js', 'games/solo-bricks.js', 'games/solo-mines.js', 'games/solo-stack.js'],
  radar: ['js-radar-data.js', 'js-radar.js'],
  world: ['countrydb.js', 'js-world.js', 'js-flags.js'],
  map: ['vendor.js', 'atlas.js'],
  music: ['js-music.js', 'js-songs.js'],
  video: ['js-video.js', 'js-tiktok.js'],
  sounds: ['js-sfx.js'],
  party: ['bluff', 'bomb', 'boxes', 'draw', 'impostor', 'quickfire', 'shed', 'trails'].map(g => `games/${g}.js`),
  admin: ['js-admin-tab.js']
};

const HEAD = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="theme-color" content="#05070f">
  <meta name="description" content="LS Arcade: chess, arcade games, thousands of browser games, a world map quiz, live radio, songs, a soundboard and a custom video player.">
  <title>LS Arcade · Games, Radio &amp; Cinema</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%235eead4'/%3E%3Cstop offset='1' stop-color='%23a78bfa'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Ctext x='32' y='44' font-family='Arial' font-weight='900' font-size='28' text-anchor='middle' fill='%2304121a'%3EN%3C/text%3E%3C/svg%3E">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="LS Arcade">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
  <script>try { window.LOOK = JSON.parse(localStorage.getItem('ls_look')); } catch (e) {}</script>
`;

function build() {
  const files = {};
  // named by what's in it, so a browser can keep it for good and only fetches what an update changed
  const add = (name, ext, text) => {
    const f = `/app/${name}-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 8)}.${ext}`;
    files[f] = text;
    return f;
  };
  const js = (name, list) => add(name, 'js', "'use strict';\n" + list.map(r).join('\n'));
  const css = (name, list) => add(name, 'css', list.map(r).join('\n'));
  const site = {
    shell: js('shell', SHELL),
    base: css('base', ['styles.css', ...dir('css')]),
    parts: Object.fromEntries(Object.entries(PARTS).map(([name, list]) => [name, js(name, list)])),
    themes: Object.fromEntries(dir('themes').map(f => { const id = path.basename(f, '.css'); return [id, css('theme-' + id, [f])]; }))
  };
  const body = r('body.html');
  return {
    files,
    // written with the page, the saved theme's styles hold up the first drawing: added any later, the wrong look would show first.
    // Styles that don't arrive are asked for once more: without them the page is a mess
    page: `${HEAD}  <script>window.SITE_FILES = ${JSON.stringify(site)};
    for (const f of [SITE_FILES.base, window.LOOK && SITE_FILES.themes[LOOK.id]]) if (f) document.write('<link rel="stylesheet" href="' + f + '" onerror="this.onerror=null;this.href+=\\'?again\\'">');
    function siteFailed() { document.getElementById('part-note').innerHTML = '<div class="panel pad-sm">LS Arcade didn’t load. Check your connection and try again. <button class="btn sm primary" onclick="location.reload()">Try again</button></div>'; }</script>
  <script src="${site.shell}" defer onerror="siteFailed()"></script>
</head>
${body}</body>
</html>
`,
    single: `${HEAD}  <style>
${files[site.base]}
${Object.values(site.themes).map(f => files[f]).join('\n')}
  </style>
</head>
${body}${[site.shell, ...Object.values(site.parts)].map(f => `<script>\n${files[f]}</script>\n`).join('')}</body>
</html>
`
  };
}
module.exports = { build, SHELL, PARTS };

if (require.main === module) {
  const { page, files, single } = build(), kb = s => Math.round(Buffer.byteLength(s) / 1024) + ' KB';
  fs.writeFileSync(process.argv[2] || path.join(__dirname, '../index.html'), single);
  console.log(`one file: ${kb(single)}. In pieces: page ${kb(page)}, ` + Object.entries(files).map(([f, text]) => `${f.slice(5).replace(/-\w{8}\./, '.')} ${kb(text)}`).join(', '));
}
