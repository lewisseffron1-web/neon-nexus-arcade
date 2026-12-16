# Neon Nexus Arcade

A single-page hub: `index.html` (everything in one file) served by `server.js` (plain Node, no npm packages).

## Run

```bash
node server.js
```

Then open http://localhost:3000 (or the `PORT` you set).

## What's inside

- **Games**: a catalogue of thousands of HTML5 games from GameMonetize's publisher feed (games licensed for other sites to embed). Search, categories, favourites and "continue playing"; games run inside the page. `server.js` serves the catalogue at `/api/games`.
- **Songs** (in the Music Centre): the charts and any artist's top songs via Deezer (`/api/music`), playing 30-second previews in the player. **Full** plays the whole song in YouTube's embedded player. Set `YT_API_KEY` (a free YouTube Data API key) on the server to make finding full songs reliable; without it the page tries public search mirrors and falls back to the preview.
- **Soundboard**: 56 synthesised sound-effect pads (no audio files) with keyboard keys, favourites, overlap and stop-all, plus your own recordings or uploads saved in the browser.
- **Panic button**: a draggable button (any size, down to invisible) and a shortcut key that leave the page for a link you choose, in this tab or a new one. Set it up under Settings.
- **Music Centre**: live UK radio (Capital, Heart, BBC Radio 1/2/6 Music and more), a worldwide station search (radio-browser.info), full tracks from Audius, your own audio files (kept in the browser), favourites, history, a sleep timer, an aurora backdrop in the artwork's colours and a spectrum visualizer. `server.js` adds `/api/radio/nowplaying` for song titles and artwork.
- **Chess Arena**: play against 6 bots, play as either colour, premoves (queue moves while your opponent thinks), right-click planning arrows (Shift = red, Alt = blue), puzzles, PGN copy and online rooms with chat.
- **World Quiz**: name every country, with a strict autocorrect (Harsh / Lenient / Off).
- **Nexus Player**: paste a YouTube or direct video link to play it in a custom player, with a queue, history, cinema mode, picture-in-picture and keyboard shortcuts.
- **Arcade**: Neon Snake, Orbit Pins (fire pins into a spinning core), Aim Trainer, CPS Test and Reaction Time, with saved bests.
- Themes, sounds toggle and a **Download** button that saves a standalone copy.
