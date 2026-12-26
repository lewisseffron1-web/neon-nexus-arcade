# Source parts

`build.js` puts the site together from these files, in two shapes:

- **In pieces**, which is what visitors get. A small page, `shell` (the code every tab needs), `base` (the styles), one file for each part (`PARTS` in `build.js`: chess, arcade, radar…) and one for each theme. `server.js` builds them when it starts, and `cf/build.js` writes them out for Cloudflare. Every file is named after what's in it (`/app/chess-1a2b3c4d.js`), so browsers keep it for good and an update only downloads what changed.
- **In one file**, `index.html` in the repo root: to open from a disk, and what the Download button gives you (`/ls-arcade.html`).

To see a change, restart the server and refresh. Before committing, run `node src/build.js index.html`.

- `body.html`: page markup. `styles.css` and `css/`: styles every tab uses. `themes/`: one file per new look.
- `js-*.js` and `games/`: one file per feature, listed in `build.js`. `vendor.js` is d3 + topojson; `atlas.js` and `countrydb.js` are the world map's data.

## Code that isn't there yet

All files share one set of names, but a tab's own code only arrives when the tab is first opened (`js-parts.js`). So code in the shell can't count on it:

- `TAB_PARTS` says which parts a tab needs. The page dims the tab until they're in, then runs what `TAB_OPEN` (`js-core.js`) has for it.
- To use a part from somewhere else: `await need('chess')`, or `withPart('music', () => playStation(...))`.
- To set something up, or to add to a part's code, once it's in: `onPart('chess', () => { ... })`. A part's own start-up is in `js-init.js`.
- Small things the shell touches all the time ("is a song playing?") have a stand-in in `STAND_INS` until the real one arrives.

`node --expose-internals test/names.js` lists every place where the shell uses a part's name without one of these. The tests run it too.
