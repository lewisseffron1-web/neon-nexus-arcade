# Source parts

`index.html` in the repo root is generated from these files. Edit them, then rebuild:

```bash
node src/build.js index.html
```

- `body.html`: page markup. `styles.css`: all styles (inside one `<style>` tag).
- `js-*.js`: one file per feature, joined in the order listed in `build.js`.
- `vendor.html`: bundled d3 + topojson. `atlas.js` / `countrydb.js`: world map data.
