# Party games

One game is two files: `lib/party/<id>.js` (rules, on the server) and `src/games/<id>.js` (what people see).
`quickfire` is the example to copy. The server file must be listed in `lib/party/index.js`, and the browser file under `party` in `src/build.js`.

## Server: `module.exports = { id, name, min, max, start, view, act, leave, chat }`

- `start(ctx)` returns the game's state object `g`. Call `ctx.after`/`ctx.every` here for timers.
- `view(ctx, g, playerId)` returns the JSON one person sees. `playerId` is `null` for people watching.
  Never put a secret in someone's view that they shouldn't know: they can read it in the browser.
  Send time left as `ms` (milliseconds from now), not as a clock time: people's clocks differ.
- `act(ctx, g, playerId, d)` handles something a player did. `d` comes from a browser: check every field.
- `leave(ctx, g, playerId)` runs after someone has gone (`ctx.players` no longer has them). Don't leave the game stuck waiting for them.
- `chat(ctx, g, playerId, text)` is optional. Return `true` to swallow the message (a correct guess, say). `playerId` is `null` when someone watching types.

`ctx`: `players` (live list of `{ id, name, avatar, color }`), `after(ms, fn)`, `every(ms, fn)`, `cancel(t)`,
`update()` (send everyone their view), `event(name, data, { only, except })` (a small instant message, e.g. a pen stroke),
`clean(text, max)` (use it for everything people type: tidies it and stars out blocked words), `rand(n)`, `shuffle(list)`, and `end(groups, summary)`: best first, each group the ids sharing that place.
`end` stops all timers. The party gives out points and shows the podium.

## Browser: `PartyGames.<id> = { icon, color, blurb, mount(box, api) }`

`mount` fills `box` and returns `{ update(view), fx(name, data), destroy() }`. `api`: `act(d)`, `me` (`null` when watching),
`players()`, `player(id)`, `chip(id)` (name tag HTML). Escape anything a person typed with `escapeHtml`.
Use the site's own classes and variables (`.panel`, `.btn`, `.field`, `--accent`, `--text`, `--line`…) so every theme works.
