# LS Arcade

A single-page hub, put together from `src/` and served by `server.js` (plain Node, no npm packages). It opens with only what every tab needs; each tab's code comes when the tab is opened.

## Run

```bash
node server.js
```

Then open http://localhost:3000 (or the `PORT` you set).

## What's inside

- **Block Arena** (`arena/`, played at `/arena/` and from the top of the Games tab): an original blocky mace-PvP game written in Rust and compiled to WebAssembly. It has a mace kit (Density and Breach maces with Wind Burst, Wind Charges, Warp Pearls you can catch, Revive Totems, Golden Apples, Strength and Speed potions, XP Bottles with Mending, Shadowsteel armour, Glider Wings and Rockets) and a sword kit. You can break blocks (hold left-click) and build with planks (right-click), under a day and night sky. Online matches have chat: press T, type, and press Enter (the other player and anyone watching see it). You can fight bots on three levels, a practice dummy, or free roam. It also has an inventory with an off hand, graphics settings and key binds. Movement includes sprinting, W-tapping, strafing and jump resets. Computers only. The design notes are in `arena/DESIGN.md`.
- **Nimbus Nine** (`nimbus/`, played at `/nimbus/` and from the Games tab): an original 3D golf game written in Rust and compiled to WebAssembly. 27 holes over three courses (Sundown, Skywater and Northglow), with ten clubs, wind, spin, ponds, updrafts, drum pads that bounce the ball, and a mini map. Pull back from the ball and let go to swing. Rings in the air give five kinds of power-up. Play nine holes, practise one, or play with up to 8 friends using a code or link. The host picks the course, 3, 6 or 9 holes, the wind, a shot clock and a stroke limit. No account needed: guests pick a name. Settings cover units, picture quality, aiming speed, volume and slope dots. Three holes a day are the same for everyone, count towards a streak, and have a leaderboard (for everyone or just your friends) and a result to copy. Signed-in players' best score of the day goes on it. Records win new balls. Best scores, records and a round in progress are kept in the browser. Works with a mouse, keyboard or touch.
- **Undercut** (`undercut/`, played at `/undercut/` and from the Games tab): an original 3D racing game. An F1-style car and a GT car, both modelled in Blender, on three tracks (Seaside, Forest Mountain and Harbour City, a tight street circuit with a tunnel), by day or by night. Handling is realistic, with driving help you can turn down or off. Five tyres (soft, medium, hard, inter, wet) wear, heat up and suit different weather. Races can be dry, wet or changeable, with a forecast. The part of the car you hit is the part that breaks: wheels bend and come off, wings break, and a hurt engine turns on the check engine light and loses power. Pit stops change tyres and mend damage. Race 3 to 11 bots, or up to 8 friends, everyone for themselves or in two teams (2v2 to 6v6), with bots filling the grid. A championship is three laps of qualifying and a race on every track, with points that add up (on your own you can leave and carry on later). In a time trial you're alone on a dry track, chasing a ghost of your own best lap (kept in the browser, one for each track and car). Races started on the same Wi-Fi are listed with no code needed, and a code or link works from anywhere. Keyboard, mouse, gamepad or touch.
- **Night Train** (`nighttrain/`, played at `/nighttrain/` and from the Games tab): an original co-op game for 1 to 4 people. You are the crew of the last train out, and the Dark follows it at a steady pace. Coal makes steam and steam makes speed; holes, fires and creatures slow the train down. When the Dark catches up it takes the last carriage. Run between the carriages to stoke the boiler, mend holes, put out fires, aim the lamp and fire three guns, vote for an upgrade at each of five stations, and beat the Black Engine before morning. A run takes about 15 minutes, on three levels. Alone, it's kept in the browser at every station, so you can carry on later. Bot mates can fill the crew, and one takes over for a friend who drops out. Play alone, or with friends using a code, a link or the list of trains on the same Wi-Fi. Friends can join part-way, and if the host leaves, someone else’s browser carries the train on. Keyboard, mouse, gamepad or touch.
- **Games**: 661 free games from the html5games.com (Famobi) catalogue, played from Famobi's public embed links (`play.famobi.com/<game>/A1000-10`). The list lives in `catalog/html5games.json` (title, game slug, thumbnail, categories, short description) and is served at `/games/html5games.json` when the Games tab opens. These games come with Famobi's own ads. Plus 23 free, open-source browser games (2048, Hextris, Clumsy Bird, Particle Clicker, Coil, Sudoku and more) hosted on this site in `oss/`. Each game folder keeps its licence, and the game's page credits its makers and links to its source code. Games run in a locked-down frame with no access to the site's logins or storage, and their saves are kept per game in the browser.
- **Songs** (in the Music Centre): the charts and any artist's top songs via Deezer (`/api/music`), playing 30-second previews in the player. **Full** plays the whole song in YouTube's embedded player. Set `YT_API_KEY` (a free YouTube Data API key) on the server to make finding full songs reliable; without it the page tries public search mirrors and falls back to the preview.
- **Soundboard**: 56 synthesised sound-effect pads (no audio files) with keyboard keys, favourites, overlap and stop-all, plus your own recordings or uploads saved in the browser.
- **Panic button**: a draggable button (any size, down to invisible) and a shortcut key that leave the page for a link you choose, in this tab or a new one. Set it up under Settings.
- **Music Centre**: live UK radio (Capital, Heart, BBC Radio 1/2/6 Music and more), a worldwide station search (radio-browser.info), full tracks from Audius, your own audio files (kept in the browser), favourites, history, a sleep timer, an aurora backdrop in the artwork's colours and a spectrum visualizer. `server.js` adds `/api/radio/nowplaying` for song titles and artwork.
- **Chess Arena**: 6 bots from about 400 to 2300 (estimated) Elo, powered by an engine that runs in a Web Worker, so the board stays responsive while the bot thinks. You can play as either colour, make premoves, draw right-click planning arrows (Shift = red, Alt = blue), solve puzzles, copy the PGN and play in online rooms with chat.
- **World Quiz**: name every country, with a strict autocorrect (Harsh / Lenient / Off). Modes are a 15-minute timer, a stopwatch (best times for 25, 50, 100, 150 and all 195 countries) and untimed.
- **Flag game** (in the World tab): six squares hide a flag, and each wrong guess uncovers another. It has streaks and region filters. The flag images are served from `flags/` (from flag-icons, MIT licence).
- **Off the Radar**: a daily set of 7 questions (plus unlimited play). Any correct answer scores, but the rarer the answer, the more points it's worth.
- **Nexus Player**: paste a YouTube, TikTok or direct video link to play it in a custom player, with a queue, history, cinema mode, picture-in-picture and keyboard shortcuts.
- **TikTok** (`lib/tiktoks.js`, `src/js-tiktok.js`): a shared list of TikToks to scroll through in TikTok's own player. Anyone can watch, signed-in people can add, and the admin can remove any of them.
- **Arcade**: Brick Breaker, Mine Sweep, Stack, Neon Snake, Orbit Pins, Typing Test, Word Ladder (daily), Four in a Row (2 players or vs bot), Pong (vs CPU or 2 players), Aim Trainer, CPS Test and Reaction Time.
- **Home daily hub**: today's Off the Radar, a daily flag and a daily mate-in-one, with a streak calendar.
- **Chess game review**: every move rated by the engine, with accuracy, an evaluation bar and the best move.
- **AI** (`ai/web/`, at `/ai/` and from the AI button): a chat with a language model that runs inside the browser, on the graphics chip or the processor, whichever a quick test finds faster. It is downloaded once (2.6 GB), kept in the browser, and then works offline. Nothing typed is sent anywhere. The model is [Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it) by Google (Apache 2.0), as a 4-bit file made by Unsloth, and the engine is [wllama](https://github.com/ngxson/wllama) 4.1.0 (MIT licence, copied into `ai/web/`). On Cloudflare the model file is kept in 16 MB pieces in a second Worker, `ls-arcade-ai`, and joined by `cf/ai-file.js`, because Hugging Face blocks `workers.dev` sites; `server.js` sends browsers to Hugging Face instead. To change the model, change it in `cf/ai-model/upload.sh` and run that, then update `MODEL` in `ai/web/ai.js`, the constants in `cf/ai-file.js` and `AI_MODEL` in `server.js`. Needs a recent browser on a computer with about 8 GB of memory or more; private windows don't allow enough storage.
- **Party** (`lib/party.js`, `src/js-party.js`): up to 8 people on one link or code, staying together from game to game. Needs an account. Eight party games (Quick-fire, Draw and Guess, Word Bomb, Find the Impostor, Bluff Master, Colour Clash, Box Claim, Light Trails), one-on-one games for two people while the rest watch (chess, Pong, Four in a Row, flags, Off the Radar, Block Arena), chat, reactions, sounds, voting, a spinning wheel, listening or watching together, party scores and a party-wins leaderboard. How to add a game: `lib/party/README.md`.
- **Profile pictures** (`lib/social.js`, `src/js-profile.js`): optional, picked at sign-up or later in Profile. The browser shrinks it to a small square JPEG first, which also drops hidden details such as where it was taken. Shown in parties.
- **Search** (press `/`), daily quests, shelves on Home, likes and similar games.
- **Themes**: Original (the default) and its five colour versions, eleven new looks, and make-your-own colours. Each new look is one file in `src/themes/`, listed in `src/js-themes.js`.
- Sounds toggle and a **Download** button that saves the whole site as one file.
- After one visit the site also works without a connection (`sw.js`), except for what lives elsewhere, like radio and online rooms.

## Cloudflare proxy for outside games

html5games.com games, and YouTube thumbnails and titles, load through a separate Cloudflare Worker in `proxy/`, so those sites see Cloudflare instead of the visitor. It has its own allowlist, SSRF blocks and rate limit, and doesn't touch the main Worker. YouTube's player, ads and payments stay direct. Settings has an on/off switch, and each game has a "Play direct" link. Setup, approved sites, testing and limits are in `proxy/README.md`.

## Accounts, leaderboards and duels

- **Profile tab**: sign up with a username and password (no email). Passwords are hashed with scrypt. Progress (scores, streaks, settings) syncs between devices. The tab also has leaderboards (today's Off the Radar, today's golf, XP, Orbit Pins, Snake, flag streak, typing, fastest world run), XP levels and 28 achievements.
- **Off the Radar scoring**: points depend on how obscure an answer is, from Common (10) to Obscure (85). Each question has exactly one Off the radar answer worth 100.
- **Sign-up protection**: new accounts need a password typed twice and the answer to a question the server checks. A hidden field catches bots, and each network can create 3 accounts a day (`SIGNUPS_PER_NETWORK_PER_DAY` in `lib/social.js`). Usernames can contain single spaces, for example `Lewis S`.
- **Duels**: live 1v1 Flag or Off the Radar matches using a 5-letter code (Server-Sent Events).
- **Online Pong, Four in a Row and Nimbus Nine**: play someone on another device with a room code (`lib/play.js`). The host runs Pong's physics and the other player receives the game state.
- **Online games survive an update** (`lib/keep.js`, `src/js-room.js`): every room is saved as it changes, so chess, duels, parties, Pong, Four in a Row, golf, racing and Block Arena carry on after a restart. Browsers show "Reconnecting…" and get back in by themselves. A party game stands still until everyone is back, 12 seconds at most. At most the last few seconds are lost; if an update changed the rules of a party game, only that round is called off. On Cloudflare the copies sit in the Durable Object's storage. Rooms use at most 40,000 of the free plan's 100,000 writes a day; past that, games go on but aren't saved until midnight UTC. On Render's free plan a redeploy wipes them, like the accounts file, so there they only survive a crash or a restart.
- **Who's online**: a live count in the top bar, with each person's username (or Guest name) and what they're doing. IP addresses are never shown.

### Keeping data between deploys (recommended)

By default the server stores accounts and scores in `data/store.json`. Render's free plan wipes that file on every redeploy. To keep data permanently:

1. Create a free Redis database at upstash.com.
2. Copy its **REST URL** and **REST token**.
3. In Render, open the service, go to **Environment**, and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

Optional: `YT_API_KEY` (a YouTube Data API v3 key) makes "Full song" lookups reliable.

## Building

`server.js` puts the page together from `src/` when it starts, and `node cf/build.js` does the same for Cloudflare. Edit the files in `src/`, restart the server and refresh. Before committing, run `node src/build.js index.html`: that updates the one-file version, which you can open straight from a disk. How the pieces fit together is in `src/README.md`.

Tests: `node --test --test-force-exit test/*.test.js` (no packages needed). The browser tests (`test/page.test.js`, `test/reconnect.test.js`, `test/nighttrain-page.test.js`) skip themselves where Playwright isn't installed.

Block Arena: the game's code is in `arena/rust/`, and the page around it is in `arena/web/`. After changing the Rust code, run `arena/build.sh`. It needs Rust with the `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`). It rebuilds `arena/web/arena.wasm`, which is committed, so Render doesn't need Rust. To run the tests: `cd arena/rust && cargo test --release`.

Nimbus Nine works the same way: Rust code in `nimbus/rust/`, page in `nimbus/web/`, build with `nimbus/build.sh`, test with `cd nimbus/rust && cargo test --release` (a bot plays every hole). `draw.js` draws it with WebGL 2. The trees, rocks, clubs and islands are Blender models: edit `nimbus/blender/kit.py` and run `pip install bpy` then `python nimbus/blender/kit.py`, which writes `nimbus/web/kit.bin`. It shares the tree and rock makers in `undercut/blender/scenery.py`.

Undercut is plain JavaScript in `undercut/web/`, with no build step. `track.js`, `sim.js` (physics, tyres, weather, damage), `bots.js`, `race.js` and `ghost.js` don't draw anything, so `test/undercut.test.js` runs whole races with them. `three.js` is a bundle of the parts of three.js r188 the game uses (MIT). To change the cars, or the trees, people, lamps and boats, edit `undercut/blender/cars.py` or `scenery.py` and run `pip install bpy` then `python undercut/blender/cars.py` (or `scenery.py`), which writes `undercut/web/models/`. `light.js` works out where every lamp shines once per track, so night races cost about the same to draw as day ones. The lettering is Sofia Sans (SIL Open Font Licence).

Night Train is plain JavaScript in `nighttrain/web/`, with no build step and no pictures or sound files. `sim.js` (the rules), `bots.js` and `crew.js` (keeping friends on the same train) don't draw anything, so `test/nighttrain.test.js` plays whole runs with them; `test/nighttrain-page.test.js` plays in real browsers. `draw.js`, `art.js` and `land.js` draw it on a 2D canvas and `audio.js` makes every sound. One browser runs the train and tells the others; each person's own browser decides what that person does. It connects friends the same way as Undercut, with `src/js-peer.js`. The lettering is Poller One and Hammersmith One (SIL Open Font Licence).

How racing with friends works: each browser works out its own car, and the host's browser runs the bots. Car positions go straight from browser to browser on the same Wi-Fi. When that's blocked, or friends are on different networks, they go through the site. On Cloudflare that is one WebSocket per player, 10 times a second, which counts as about 1,800 requests per player per hour of the hosting plan's limit. `server.js` on its own has no WebSockets, so there it is 4 posts a second (about 14,000 requests). "Same Wi-Fi" means the same public address, so a race can also be listed to strangers on a shared connection such as a school's or a mobile network's.

## Admin

Open **Settings → Admin** (at the bottom) and sign in as `admin` with the password you set in Render.

**Always admin on this network:** once signed in, press **🏠 Always admin on this network** on the admin page. From then on, any visit from that IP address signs in as admin by itself (remove it with ✕ next to the address). Anyone else on the same network gets admin too, so use it only on your own home network. It works only on the Cloudflare site, where Cloudflare supplies the visitor's IP; on Render the IP header could be faked, so it is off there.

Signing in as admin also signs you in as a player called **Admin**, so parties, scores and saves work. If you're already signed in to your own account, you keep that one.

The admin dashboard can:

- see who's online and what they're doing, each with a network ID and a partly hidden IP (full IPs are never shown)
- watch live online games (Pong, Four in a Row, duels and chess rooms); players see a "👁 An admin is watching" badge
- send one person a message that pops up in the middle of their screen, refresh their page, or send them to the home page
- close a game room, or close every online game at once
- ban or unban a network or an account, permanently or for a set number of hours (banning an account also signs it out everywhere)
- look up an account, reset its password, sign it out on every device, remove it from a leaderboard, or delete it
- download the list of accounts as a CSV file
- view any leaderboard, remove a player from it, or reset it
- send an announcement to everyone, as a big box in the middle of the screen or a small banner
- see everyone's profile pictures, remove one (it disappears from parties straight away), block an account from adding more, or pause new pictures for everyone
- mute someone in party chat, take them out of their party, or refresh the page for everyone online
- switch sections of the site (Chess, Arcade, Games, Radar, World, Music, Video, Sounds) off for everyone except the admin
- pause new sign-ups or online play
- block words from usernames
- turn maintenance mode on or off (announcements, switches and blocked words are kept after a restart)
- redeploy or restart the server
- see visitors, sign-ups and online games for the last 7 days, and recent admin activity

### Admin settings in Render (Environment)

| Variable | What it does |
| --- | --- |
| `ADMIN_PASSWORD` | The admin password (12+ characters). Admin sign-in is off until this is set. Capitals and spaces are ignored when signing in. |
| `RENDER_DEPLOY_HOOK` | Your service's Deploy Hook link (Render → Settings → Deploy Hook), used by the Redeploy button. |
| `NET_SALT` | Optional: any random text, used to make network IDs. Set it once and don't change it, because changing it resets network bans. |

