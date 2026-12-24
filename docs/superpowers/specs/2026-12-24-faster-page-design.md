# A faster main page: each tab's code comes when it is opened

**Why:** the site is one 1.9 MB file. Every visit downloads all of it (about 480 KB squeezed, because nothing tells the browser it hasn't changed) and a phone has to read all of it before anything works.

**Chosen by Lewis:** split the page so each tab loads when it's opened.

## Today, measured
The live site's compression and a throttled line, median of 5 loads, signed out. "Usable" is when the sign-in form is there and buttons work.

| | first paint | usable | downloaded by then |
|---|---|---|---|
| phone, slow 4G (1.6 Mbps), first visit | 2.0 s | 4.1 s | 492 KB |
| phone, slow 4G, coming back | 2.0 s | 4.0 s | 479 KB |
| laptop, 10 Mbps, first visit | 0.7 s | 0.9 s | 480 KB |
| laptop, 10 Mbps, coming back | 0.7 s | 0.8 s | 479 KB |

**Goal:** a phone on slow 4G can use the site in under half that time, and coming back is faster still. Nothing looks or works differently.

## What people notice
- The site opens sooner. A tab opened for the first time may dim for a moment while its code arrives. After a few quiet seconds every tab's code is saved in the background, so from then on tabs open at once, and the site still works offline.
- Someone with data saver on only downloads the tabs they open.
- A page left open during an update that then needs an old file says so and offers a refresh, instead of a tab that does nothing.
- Settings, Download gives a clean copy of the whole site in one file, as before.

## Approaches
1. **Plain script files per tab, and a small loader (chosen).** The files in `src/` are already one per feature and share one set of global names, and the page has hundreds of `onclick="..."` that need those names. Keeping plain scripts means the tabs' own code hardly changes; only the places where one tab reaches into another do.
2. JavaScript modules with `import()`. Tidier borders between files, but every one of about 700 shared names and every `onclick` would have to be exported and hooked up again: a rewrite of the whole page for the same speed.
3. Keep one file and only cache it better. Fixes coming back, not first visits, and a phone still has to read everything each time.

## How it works
**Files.** `src/build.js` puts together:
- the page (markup only), `shell.js` (Home, Party lobby, Games, Profile, search, settings, sign-in) and `base.css`
- one file for each of: chess, arcade, radar, world, map (d3 and the map shapes, only for the map quiz), music, video (with TikTok), sounds, party games, admin
- one file per theme that has its own look, so only the theme in use is downloaded

Each name has a fingerprint of its contents (`/app/chess-1a2b3c4d.js`), so browsers may keep it for good. `server.js` builds these in memory when it starts, so Render needs no build step. `cf/build.js` writes them out for Cloudflare. `node src/build.js index.html` still makes the one-file version, for opening from disk and for the Download button.

**Loader (`src/js-parts.js`).**
- `need('chess')` loads a part once and runs what was waiting for it. It can be tried again if it failed.
- `onPart('chess', fn)` is for set-up that belongs with a part: what used to run at start-up, and the hooks daily quests, watching together and one-on-one games put on a tab's functions.
- Code that is always there can touch a tab that hasn't loaded: `js-parts.js` lists a stand-in for each such name (an idle music player, "redraw the board" that does nothing yet, `setChessMode` that loads chess first). When the part arrives its own definition takes over.

**Shared bits move to the always-there code:** the radio station list and the two audio elements (iPhones only allow sound on an element that was touched by a tap), the day number and its shuffle, the list of arcade games, the settings a tab reads, and small helpers.

**First paint.** The saved theme's file and body class are put in place before anything is drawn, so nobody sees the wrong theme flash. The main script and Google Fonts no longer hold up drawing.

**Offline.** The page saves its own files (`ls-app` cache) once it is idle, and saves itself last, so a half-finished copy is never used. Files from older versions are removed. The service worker answers `/app/` from that cache.

## Not included
Splitting the markup (19 KB squeezed) or the shared styles, shrinking the code, hosting the fonts ourselves, any change to how things look.

## How we know it worked
- All current tests, plus new ones: every file the page names is served and kept for good, every part's code is in exactly one file, nothing in the always-there code uses a tab's name without a stand-in, the loader loads once and can retry, and `index.html` matches the sources.
- In a real browser, on a computer and a phone size: each tab opened first on a fresh page with no errors, pictures before and after, offline after one visit, the one-file copy opened from disk, refresh during an online game.
- The table above, measured again.
