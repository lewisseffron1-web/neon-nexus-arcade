# Faster main page: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the page downloads Home and the shared code first, and each tab's code when it is opened.

**Architecture:** `src/build.js` turns `src/` into a page, a shell script, base styles, one script per part and one stylesheet per theme, all named by a hash of their contents. `src/js-parts.js` loads parts and holds stand-ins for names that aren't here yet. The one-file version is built from the same pieces.

**Tech stack:** plain JavaScript, Node 22, no npm packages. Playwright only in a test that skips itself when it isn't installed.

**Spec:** `docs/superpowers/specs/2026-12-24-faster-page-design.md`

## Global constraints
- No npm packages. Start command stays `node server.js`, with no build step on Render. Cloudflare builds with `node cf/build.js`.
- `node src/build.js index.html` still writes the one-file version, and `index.html` is committed.
- Nothing looks or behaves differently apart from speed.
- Plain scripts sharing global names. Every built script starts with `'use strict'`.
- `/app/*` files: `Cache-Control: public, max-age=31536000, immutable`.
- Run tests with `node --test --test-force-exit test/*.test.js`.

## Parts
| part | source files |
|---|---|
| chess | js-engine, js-chess, js-review, js-online |
| arcade | js-arcade, js-orbit, js-words-data, js-mini, games/solo-bricks, games/solo-mines, games/solo-stack |
| radar | js-radar-data, js-radar |
| world | countrydb, js-world, js-flags |
| map | vendor (d3, topojson), atlas |
| music | js-music, js-songs |
| video | js-video, js-tiktok |
| sounds | js-sfx |
| party | games/bluff, bomb, boxes, draw, impostor, quickfire, shed, trails |
| admin | js-admin-tab (cut out of js-admin) |

Everything else is the shell, in today's order, with `js-parts` second and `js-stations` third.

## Review focus
1. Something on Home, in search, Continue, a daily card or a party starts a thing inside a tab that hasn't loaded. It should happen once the tab is in, with nothing in the console.
2. Someone leaves a tab while it loads. It must not then take the focus, make a sound or start a clock.
3. A tab's file can't be loaded (offline, or the site was updated). The tab says so with a button, the rest keeps working, and opening it later works.
4. A refresh during an online game puts you back in it.
5. A second theme is picked before the first has loaded. The last one wins, and no theme ever shows without its styles.

All five are pinned in `test/page.test.js` (Task 3; number 5 in Task 5). Number 1 is also checked by reading the code in `test/names.js` (Task 2).

---

### Task 1: build in pieces
**Files:** modify `src/build.js`, `src/styles.css` (drop the `<style>` lines), `src/js-core.js` and `src/js-init.js` (drop the script tags), `src/js-world.js` (drop the two placeholders). Rename `src/vendor.html` to `src/vendor.js` (drop the script tags). Test: `test/build.test.js`.

**Produces:** `require('./src/build.js').build()` returns `{ page, files, single }`: the split page's HTML, `{ '/app/<name>-<8 hex>.js|css': text }`, and the one-file HTML. Also exported: `SHELL` (file names) and `PARTS` (`{ chess: ['js-engine.js', …] }`). The split page sets `window.SITE_FILES = { shell, base, parts: { chess: '/app/…' }, themes: { arcade: '/app/…' } }` in its head. The one-file version doesn't.

- [ ] Test: every `src/**/*.js` except `build.js` and `build-words.js` is in exactly one of `SHELL` and `PARTS`. Every built script compiles with `new vm.Script`. Every path in `SITE_FILES` is a key of `files` and the other way round. `index.html` equals `build().single`. Two builds give the same names.
- [ ] Run it, see it fail (no exports), write `build()`, see it pass.
- [ ] Open the one-file version in a browser: no errors in any tab. Commit.

### Task 2: loader, stand-ins, shared bits
**Files:** create `src/js-parts.js`, `src/js-stations.js`, `src/js-admin-tab.js`, `test/names.js`. Modify the shell files that reach into tabs, `src/body.html` (cards for the three newer arcade games), and the tests that read moved code (`together`, `video`).

**Produces**, in `js-parts.js`:
- `TAB_PARTS`: tab name to part names. `partsIn(names)`: true when all are here.
- `need(...names)`: promise, one load per part, can be retried after a failure.
- `onPart(name, fn)`: runs `fn` once when the part arrives, in silence (`playTone` does nothing meanwhile), and at once if it's already here.
- `withPart(name, fn)`: runs `fn` now if the part is here, otherwise after loading it. On failure shows "That didn't load. Check your connection and try again."
- Stand-ins on `window`: idle values, do-nothing functions, and load-then-run functions.

- [ ] `test/names.js`, run by `build.test.js` as `node --expose-internals test/names.js`: lists each name a file uses that only another part declares, unless it has a stand-in or sits in `onPart`, `withPart`, `need(...).then` or `TAB_OPEN.<tab>` for that part. A short table in the file names the code that awaits `need()` first. Expect a long list at the start, and an empty one at the end.
- [ ] Loader test in `build.test.js`, with a pretend page: loads once however often it's asked, runs hooks once and before whoever waited, can be retried, load-then-run passes its arguments on.
- [ ] Move the shared bits (see the spec) and the start-up of each part into `onPart`. Run all tests. Commit.

### Task 3: tabs wait for their part
**Files:** modify `src/js-core.js` (`switchMainTab`, `TAB_OPEN`), `src/js-party.js`, `src/js-find.js`, `src/js-gate.js`, a rule in `src/css/`. Test: `test/page.test.js` (skips without Playwright).

**Produces:** `TAB_OPEN = { world() {}, arcade() {}, … }`: what a tab does each time it's opened, called once its parts are in and only if it's still the open tab. While waiting the section is `inert` and `aria-busy="true"`. On failure it holds a `.part-note` with a Try again button.

- [ ] Browser tests on the split page: each tab opened first on a fresh page, on a computer and a phone size, with no console errors; review focus 1 to 4; the one-file version from `file://`.
- [ ] Write it, run them, commit.

### Task 4: serve the split page
**Files:** modify `server.js`, `cf/build.js`. Test: `test/build.test.js`.

- [ ] Test over HTTP: `/` is the split page with an ETag and answers 304 to it. Each `/app/` file is 200, immutable, and gzipped when asked. `/app/nope.js` is 404. `/ls-arcade.html` is the one-file version. After `node cf/build.js`, `cf/dist` holds the same page and files and `_headers` has the `/app/*` rule.
- [ ] Write it: Node builds in memory at start and never on Cloudflare. Commit.

Tasks 3 and 4 are built together, because the browser tests need the split page served.

### Task 5: first paint and themes
**Files:** modify `src/build.js` (head and a line after `<body>`), `src/js-themes.js`. Test: `test/page.test.js`.

- [ ] Tests: with `gm_theme` set to `pier` the first frame already has `theme-pier light newlook` and its stylesheet. Review focus 5.
- [ ] The head writes the base and saved theme's stylesheet links. A line after `<body>` puts back the class and colours `changeTheme` saved in `ls_look`. Google Fonts load without holding up drawing. `changeTheme` loads a theme's file before switching to it. Commit.

### Task 6: offline and the saved copy
**Files:** modify `sw.js`, `src/js-season.js`, `src/js-core.js` (`downloadStandaloneApp`). Test: `test/page.test.js`.

- [ ] Tests: after a visit and the save, the site opens with the network off and every tab works. With data saver on nothing is saved. A half-finished save leaves the older copy in use.
- [ ] Write it, commit.

### Task 7: docs and proof
- [ ] README.md and src/README.md describe the pieces and the dev loop. Rebuild `index.html`.
- [ ] All tests, pictures before and after for each tab and a few themes, and the speed table measured again. Commit and push.
