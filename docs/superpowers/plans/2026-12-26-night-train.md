# Night Train Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A finished co-op game at `/nighttrain/`, on the Games tab, playable alone, with bots and with up to 3 friends.

**Architecture:** `sim.js` holds the rules and never draws. `bots.js` plays through the same controls as people. The host's browser runs the world and sends snapshots; each browser owns its own person. The browser-to-browser part of `undercut/web/net.js` moves to a shared `/peer.js`.

**Tech Stack:** Plain JavaScript modules, 2D canvas, Web Audio. No packages.

**Spec:** `docs/superpowers/specs/2026-12-26-night-train-design.md`

## Global Constraints
- No npm packages, no build step for the game. `node src/build.js index.html` after any `src/` change.
- Works under the games' security policy (`script-src 'self'`), so no inline script.
- Messages through `/api/play/send` are at most 4096 bytes.
- Plain words on screen, sentence case. The Dark is the only `#000`.
- Nothing goes live without the user's yes.

## Review Focus
1. The host leaves or reloads in the middle of a leg: someone else carries on, nothing resets.
2. Rubbish or huge numbers from another browser: ignored, never NaN in the world.
3. A friend on a slow line: their own person still moves at once, and coal or a mended hole counts exactly once.
4. A phone turned sideways or a tab in the background: the game doesn't jump ahead or lose a held button.
5. A crew of one without bots can finish on Easy.

### Task 1: The rules
**Files:** Create `nighttrain/web/sim.js`; test `test/nighttrain.test.js`.
**Produces:** `newWorld({ hard, crew:[{seat,name,bot}], seed })`, `step(W, dt, host)`, `control(W, c, input, dt)` → events, `doEvent(W, seat, ev)`, `offer(W, c)`, `pack(W)`, `unpack(W, d)`, `UPS`, `LEGS`, `CARS`, `STATIONS`. Input is `{ x, y, act, leave, aim }`.
- [ ] Tests first: coal raises pressure and too much blows the valve; a cold boiler lets the Dark take the last carriage, and the run ends at the tender; a plank mends one hole; water puts fires out; lit creatures take more damage; a runner boards and can be hit; a knocked-out mate is helped up; votes pick the upgrade; the Black Engine's firebox opens only after its cannons; `unpack(pack(W))` gives the same world and is under 3500 characters; rubbish events change nothing.
- [ ] Run: `node --test --test-force-exit test/nighttrain.test.js`. Expected: fails, no such module. Then write `sim.js`, expected: pass. Commit.

### Task 2: Bot mates, and a fair game
**Files:** Create `nighttrain/web/bots.js`; same test file.
**Produces:** `think(W, c, dt)` → input.
- [ ] Tests first: four bots on Easy reach Morning; one bot alone on Easy does too in most of five runs; a crew that does nothing loses within four minutes.
- [ ] Tune with a scratch script. Aim for bot crews: Easy about 9 in 10, Normal about half, Hard about 1 in 10. Commit.

### Task 3: Playing together
**Files:** Create `src/js-peer.js` (served as `/peer.js`), `nighttrain/web/net.js`; modify `undercut/web/net.js`, `lib/play.js`, `cf/worker.js`, `cf/build.js`, `server.js`.
**Produces:** `Peers` (`meet`, `cast(make, now)`, `direct`, `signal`), `Net` for the game, `play.fast(params, ws)` → `{ message, closed }`, room size per game.
- [ ] Tests first: a fifth person can't join a train and an eighth can still join a race; the fast lane passes a message to the others and not to outsiders, drops floods, and falls back to the event stream; a guest's event counts once even if it arrives three times; the host leaves and the world goes on.
- [ ] Undercut's tests still pass. Commit.

### Task 4: The picture, the sound and the page
**Files:** Create `nighttrain/web/{index.html,nighttrain.css,main.js,draw.js,art.js,audio.js,fonts/*,thumb.jpg}`; modify `server.js`, `cf/build.js`, `sw.js`.
- [ ] Look at every leg, the station, the menu, winning and losing on a computer and a phone (both ways round), fix what looks wrong, and measure the frame time with the processor slowed four times.
- [ ] Browser test: start a run alone, stoke the boiler with the keyboard; two browsers in one room see each other. Commit.

### Task 5: On the site
**Files:** Modify `src/js-games.js`, `src/js-whatsnew.js` (version up), `src/js-admin-tab.js`, `README.md`; rebuild `index.html`.
- [ ] Whole suite, Cloudflare dry run, local Cloudflare run with two browsers. Self-review of the branch. Commit and push the branch.
