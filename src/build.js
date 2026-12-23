const fs = require('fs'); const path = require('path');
const d = __dirname, r = f => fs.readFileSync(path.join(d, f), 'utf8');
// every file in a folder, in name order: css/ and themes/ (styles), games/ (party games)
const all = dir => fs.readdirSync(path.join(d, dir)).filter(f => !f.startsWith('.')).sort().map(f => r(path.join(dir, f))).join('\n');
const head = `<!DOCTYPE html>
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
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
  <!-- D3 & TopoJSON (bundled) for the world map -->
`;
let world = r('js-world.js').replace('/*@@COUNTRY_DB@@*/', r('countrydb.js')).replace('/*@@ATLAS@@*/', r('atlas.js'));
const out = head + r('vendor.html') + '\n' + r('styles.css').replace(/<\/style>\s*$/, () => all('css') + '\n' + all('themes') + '\n  </style>') + '\n</head>\n' + r('body.html') + '\n' +
  r('js-core.js') + r('js-engine.js') + r('js-chess.js') + r('js-review.js') + r('js-online.js') + r('js-arcade.js') + r('js-orbit.js') + r('js-words-data.js') + r('js-mini.js') + r('js-games.js') + r('js-radar-data.js') + r('js-radar.js') + world + r('js-flags.js') + r('js-music.js') + r('js-songs.js') + r('js-video.js') + r('js-sfx.js') + r('js-panic.js') + r('js-season.js') + r('js-daily.js') + r('js-profile.js') + r('js-duel.js') + r('js-extras.js') + r('js-net.js') + r('js-admin.js') + r('js-gate.js') + r('js-themes.js') + r('js-party.js') + all('games') + r('js-together.js') + r('js-tiktok.js') + r('js-versus.js') + r('js-find.js') + r('js-whatsnew.js') + r('js-quests.js') + r('js-init.js');
fs.writeFileSync(process.argv[2] || path.join(d, 'index.html'), out);
console.log('wrote', out.length, 'bytes');
