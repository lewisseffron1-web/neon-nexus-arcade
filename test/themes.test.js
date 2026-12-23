// "Your own" theme: whatever four colours are picked, text reads at 4.5:1 on the page and on panels.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { customVars, contrast } = new Function(fs.readFileSync(path.join(__dirname, '../src/js-themes.js'), 'utf8') + ';return { customVars, contrast };')();
test('picked colours always give readable text', () => {
  const steps = ['00', '55', '7f', 'aa', 'ff'], all = steps.flatMap(r => steps.flatMap(g => steps.map(b => '#' + r + g + b)));
  all.forEach((bg, i) => all.forEach((panel, j) => {
    const c = { bg, panel, accent: all[(i * 7 + j * 3) % all.length], accent2: all[(i * 11 + j * 5) % all.length] }, v = customVars(c);
    for (const [pre, base] of [['--', bg], ['--p-', panel], ['--d-', '#0a0d18']]) for (const k of ['text', 'muted', 'accent-t', 'accent2-t', 'ok-text', 'warn-text', 'bad-text'])
      assert.ok(contrast(v[pre + k], base) >= 4.5, `${pre}${k} ${v[pre + k]} on ${base} ${JSON.stringify(c)}`);
    assert.ok(contrast(v['--accent-ink'], c.accent) >= 4.5);
    assert.equal(v['--accent'], c.accent);
  }));
});
