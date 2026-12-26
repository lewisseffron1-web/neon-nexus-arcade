# Online rooms that survive an update: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** online games carry on after the server restarts.

**Architecture:** `lib/keep.js` saves rooms as they change and rebuilds them at the start. `lib/party/run.js` runs a party game so that it can be replayed. The browsers keep trying until the server gives a real answer.

**Tech stack:** plain JavaScript, Node 22, no npm packages. Browser tests skip themselves without Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-rooms-survive-updates-design.md`

## Global constraints
- No npm packages, no build step for `node server.js`.
- Limits: 40,000 saves a day, 900,000 characters a room, 20,000,000 for all rooms.
- Gaps: 1,000 ms; 3,000 ms + 1 ms per 100 characters in a party game; a save every 5,000 ms while a party game runs.
- After a restart: 12 s after the first player at most, 3 s lead-in, 30 s for Block Arena, rooms older than 2 hours dropped.
- Storage keys `r:<kind>:<code>`. Never touch `s:` keys.
- Run tests with `node --test --test-force-exit test/*.test.js`.

## Review focus
1. The server is killed without warning in the middle of a game: at most the last second is lost, nobody is thrown out.
2. The server answers with errors for ten seconds while it starts: browsers wait and get back in.
3. An update changes a party game's rules: the party survives, that round is called off, nothing crashes.
4. A broken or huge saved copy: the site still starts.
5. Someone leaves on purpose, or an admin closes a room, just before a restart: it doesn't come back.

Pinned in `test/keep.test.js` (4), `test/restart.test.js` (1, 3, 5) and `test/reconnect.test.js` (2).

### Task 1: Rooms are saved and rebuilt
**Files:** create `lib/keep.js`, `test/keep.test.js`, `test/restart.test.js`; change `server.js`, `lib/play.js`, `lib/duel.js`.
**Produces:** `new Rooms(kind, pack(room), unpack(data))` (a `Map` by code) with `touch(room, gap = 1000)`; `keep.attach(entries, save(key, text | null))`; `keep.flush()`; `keep.LIMITS`.
- [ ] Test `keep`: first change saved at once, the next after the gap with the newest data; `delete` forgets; `attach` rebuilds, skips broken copies and tells the storage to forget them; nothing saved past the day's, a room's or the total limit. Run: FAIL (no module). Write `lib/keep.js`. Run: PASS.
- [ ] Test `restart` with a real `node server.js` that is killed (SIGKILL) and started again on the same files: chess moves, chat and seats; Four's moves; Pong's score; a duel's progress; a left room stays gone; a room untouched for 2 hours is dropped. Run: FAIL (404). Use `Rooms` for the three kinds, and `touch` wherever `active`/`lastActive` was set. Run: PASS.
- [ ] Run the whole suite. Commit.

### Task 2: Party games that can be replayed
**Files:** create `lib/party/run.js`, `test/party-run.test.js`; change `lib/party.js`, the eight games, their stand-in clocks in tests, `lib/party/README.md`.
**Produces:** `run(mod, saved | { players }, on)` → `{ ctx, state, live, go(), act(id, d), chat(id, text), leave(id), view(id), save(), stop() }`; `on`: `update()`, `event(name, data, to)`, `end(groups, summary)`, `clean(text, max)`. `save()` → `{ seed, players, log, at, check }` or `null` when the log is over the limit. `ctx.now()` replaces `Date.now()` in games.
- [ ] Test: for each of the eight games, play at random with a fast clock, save at several points, replay, and compare states and views. A changed rule gives an error. Run: FAIL. Write `run.js`, use `ctx.now()` in the games. Run: PASS.
- [ ] Use it in `lib/party.js`. Run every party test: PASS. Commit.

### Task 3: Parties come back
**Files:** change `lib/party.js`, `test/restart.test.js`.
- [ ] Test: a party with points, chat, a kicked player and a round of Colour Clash is killed and started again; hands and turn are the same, the clock stood still, it goes on once everyone is back; with a changed game the party survives and the round is called off. Run: FAIL. Save and rebuild parties. Run: PASS. Commit.

### Task 4: Browsers wait and try again
**Files:** change `src/js-net.js`, `js-online.js`, `js-chess.js`, `js-duel.js`, `js-party.js`, `js-versus.js`, party styles, `nimbus/web/nimbus.js`, `undercut/web/net.js`, the four `events` handlers and `/api/play/send`; create `test/reconnect.test.js`.
**Produces:** `?check=1` on every events address answers `{ ok: true }` or 404 without connecting; `body.id` on `/api/play/send` ignores a repeat; `roomStream(url, again, gone)`; `keepTrying(fn)`.
- [ ] Test with two browsers and a proxy that can cut the server off and answer 503: chess, Four, a duel and a party game carry on after 6 seconds of errors and a restart; a room that is really gone still says so. Run: FAIL. Write it. Run: PASS. Commit.

### Task 5: Cloudflare and Block Arena
**Files:** create `lib/arena.js`, `test/arena-rooms.test.js`; change `cf/worker.js`, `arena/web/arena.js`.
**Produces:** `arena.connect(params, ws)` where `ws` has `send`, `close`, `onmessage`, `onclose`.
- [ ] Test with stand-in sockets: join, pass on, watch, leave as today; seats taken back with the token after a rebuild; whoever isn't back in 30 s has left. Run: FAIL. Move the room code out of `cf/worker.js`. Run: PASS.
- [ ] `cf/worker.js`: attach storage, 503 with a message while the object restarts, `keep.flush()` before an admin restart. Check with Cloudflare's local runtime: kill it in the middle of a match of every kind and start it again. Commit.

### Task 6: Docs
- [ ] `README.md`, `lib/party/README.md`. Whole suite. Commit.
