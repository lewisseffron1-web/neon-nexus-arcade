# Online rooms that survive an update: design

## Why
Online games live in the server's memory. Every update of the site, and every time Cloudflare moves or restarts the server, ends every match with "That online room has ended." Players should instead see a pause of a few seconds and carry on.

## What happens today
- On Cloudflare all rooms live in one Durable Object. Since October 2026 it keeps running for up to 5 minutes after an update, then it is cut off. **There is no warning and no last chance to save** (Cloudflare documents this), so rooms must be saved as they change.
- Browsers reconnect by themselves, but the new server answers "no such room". While it starts, the server can also answer with an error, and most games take that as "the room is gone" and throw the seat away.
- The free plan allows 100,000 storage writes a day for the whole account. **Over that, the server can't start at all until midnight UTC.** Saving rooms must never be able to cause that.

## Goals
- Chess, Pong, Four in a Row, Flag and Radar duels, Nimbus Nine, Undercut, parties, all eight party games and Block Arena carry on after a restart, with seats, scores and chat.
- A move in a turn-based game is never lost once the server has accepted it, except in the last second. Fast party games may go back a few seconds.
- A party game stands still after a restart until everyone is back, so nobody loses because of an update.
- If saving fails or hits its limit, games work as they do today.

## Not in this
- Rooms on Render's free plan: its disk is wiped by an update. A plain restart is covered.
- Block Arena still ends when one player's own connection drops, as today.
- Who's online, admin sessions and rate limits stay in memory.

## Approaches
1. **Save each room as it changes, rebuild it at the start (picked).** One small module, and the room code stays as it is.
2. One Durable Object per room, with Cloudflare's sleeping WebSockets. The "proper" Cloudflare way, but it means rewriting every game's connection, leaves plain Node behind, and still loses memory in an update.
3. Let the browsers send the room back to the new server. No storage, but a changed browser could send any score, card hand or secret word it likes.

For the party games, whose timers hold running code that can't be saved:
1. **Save what happened and play it again (picked).** Time and chance go through one place (`lib/party/run.js`). A saved round is a starting number for the dice, the players, and a list of what each did and when. Running that list again gives exactly the same round. The eight games barely change, and new ones get it for free.
2. Rewrite each game so its timers are data. More than 40 places to get right, in every future game too.
3. Keep the party but call off the round. Simple, and it is the fallback when 1 can't be done.

## How it works
**Saving (`lib/keep.js`).** Each kind of room is a `Rooms` map that knows how to turn a room into plain data and back. `touch(room)` says it changed: it is saved straight away if the last save was long enough ago, otherwise as soon as it is. `delete` forgets the saved copy too. On Cloudflare the copies go into the Durable Object's storage under `r:`, on Node into `rooms.json` beside the store file.

| change | shortest time between saves |
|---|---|
| moves, joining, leaving, chat, scores | 1 second |
| anything during a party game | 3 seconds, longer for a big drawing |
| nothing happening in a party game | every 5 seconds, to keep the clock |

Paddle and car positions are never a reason to save. Limits: 40,000 saves a day, 900,000 characters a room, 20 million for all rooms together (so a restart can't run out of memory loading them). A room over a limit is simply not saved. A copy that can't be read is thrown away.

**After a restart.** Rooms are rebuilt before the first request is answered. Everyone counts as away, and the rule that keeps a seat for a minute applies. Rooms untouched for 2 hours are dropped.

**Party games.** After the replay the server compares a fingerprint of the round with the one saved with it. If they differ (the update changed that game's rules, say), the party stays and that round is called off with a message. Otherwise the round waits until everyone is back, or 12 seconds after the first person is, then starts again 3 seconds later. Meanwhile the screen says "The site just updated. Carrying on in a moment…".

**Browsers.** When a connection is refused, ask the server: only "no such room" ends the game, and anything else is tried again. Moves and results that didn't get through are sent again. Each carries a number, so one that did arrive isn't counted twice.

**Block Arena.** The server gives each fighter a seat token. After a restart both have 30 seconds to take their seats back, and the fight in their browsers goes on.

## Left to the builder
Names, file layout and messages, in the style of the code around them.
