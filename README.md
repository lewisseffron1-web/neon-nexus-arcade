# Neon Nexus Arcade

A single-page hub: `index.html` (everything in one file) served by `server.js` (plain Node, no npm packages).

## Run

```bash
node server.js
```

Then open http://localhost:3000 (or the `PORT` you set).

## What's inside

- **Music Centre**: live UK radio (Capital, Heart, BBC Radio 1/2/6 Music and more), a worldwide station search (radio-browser.info), full tracks from Audius, your own audio files (kept in the browser), favourites, history, a sleep timer, an aurora backdrop in the artwork's colours and a spectrum visualizer. `server.js` adds `/api/radio/nowplaying` for song titles and artwork.
- **Chess Arena**: play against 6 bots, play as either colour, premoves (queue moves while your opponent thinks), right-click planning arrows (Shift = red, Alt = blue), puzzles, PGN copy and online rooms with chat.
- **World Quiz**: name every country, with a strict autocorrect (Harsh / Lenient / Off).
- **Nexus Player**: paste a YouTube or direct video link to play it in a custom player, with a queue, history, cinema mode, picture-in-picture and keyboard shortcuts.
- **Arcade**: Neon Snake, Aim Trainer, CPS Test and Reaction Time, with saved bests.
- Themes, sounds toggle and a **Download** button that saves a standalone copy.
