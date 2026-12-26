'use strict';
// The page is built in pieces (src/build.js): these check that nothing is left out, doubled, or named but missing.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { spawnSync } = require('node:child_process');
const { BASE } = require('./helper');
const { build, SHELL, PARTS } = require('../src/build.js');
const ROOT = path.join(__dirname, '..');
const site = build();
const named = JSON.parse(site.page.match(/SITE_FILES = (\{.*?\});/)[1]);

test('every source file is in exactly one part', () => {
  const all = ['', 'games/'].flatMap(d => fs.readdirSync(path.join(ROOT, 'src', d)).filter(f => f.endsWith('.js')).map(f => d + f)).filter(f => !f.startsWith('build') && f !== 'js-peer.js'); // only Undercut and Night Train load that one, as /peer.js
  assert.deepEqual([...SHELL, ...Object.values(PARTS).flat()].sort(), all.sort());
});
test('the page names every file, and every file it names is there', () => {
  assert.deepEqual([named.shell, named.base, ...Object.values(named.parts), ...Object.values(named.themes)].sort(), Object.keys(site.files).sort());
  assert.deepEqual(Object.keys(named.parts), Object.keys(PARTS));
  for (const f of Object.keys(site.files)) assert.match(f, /^\/app\/[a-z-]+-[0-9a-f]{8}\.(js|css)$/);
  assert.ok(site.page.includes(`src="${named.shell}"`) && site.page.includes(named.base));
  assert.deepEqual(build(), site, 'the same source always gives the same names');
  assert.match(site.page, /fonts\.googleapis\.com\/css2[^>]* media="print"/, 'fonts from elsewhere don\'t hold up drawing');
});
test('every script is one a browser can read, in strict mode', () => {
  for (const f in site.files) if (f.endsWith('.js')) { new vm.Script(site.files[f], { filename: f }); assert.ok(site.files[f].startsWith("'use strict';"), f); }
});
test('the one-file version has everything in it, and the copy in the repo is up to date', () => {
  assert.ok(!site.single.includes('/app/'));
  for (const f in site.files) assert.ok(site.single.includes(site.files[f]), f);
  assert.ok(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') === site.single, 'index.html is old. Run: node src/build.js index.html');
});
test('nothing uses a tab\'s code before it has loaded', () => {
  const r = spawnSync(process.execPath, ['--no-warnings', '--expose-internals', path.join(__dirname, 'names.js')], { encoding: 'utf8' });
  assert.equal(r.stdout + r.stderr, '');
});

test('the server sends the page in pieces, zipped, and tells browsers to keep each piece for good', async () => {
  const get = (path, headers) => fetch(BASE + path, { headers }), head = (r, ...names) => [r.status, ...names.map(n => r.headers.get(n))];
  for (const url of ['/', '/index.html']) {
    const r = await get(url), etag = r.headers.get('etag');
    assert.deepEqual(head(r, 'cache-control', 'content-encoding', 'content-type'), [200, 'no-cache', 'gzip', 'text/html; charset=utf-8']);
    assert.ok(await r.text() === site.page);
    for (const had of [etag, 'W/' + etag]) assert.equal((await get(url, { 'If-None-Match': had })).status, 304, 'a browser that has it doesn\'t download it again');
  }
  for (const f in site.files) {
    const r = await get(f);
    assert.deepEqual(head(r, 'cache-control', 'content-encoding', 'content-type'), [200, 'public, max-age=31536000, immutable', 'gzip', f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8'], f);
    assert.ok(await r.text() === site.files[f], f);
  }
  const plain = await get(named.base, { 'Accept-Encoding': 'identity' });
  assert.deepEqual(head(plain, 'content-encoding'), [200, null]);
  assert.ok(await plain.text() === site.files[named.base]);
  assert.ok(await (await get('/ls-arcade.html')).text() === site.single);
  assert.equal((await get('/app/nope.js')).status, 404);
});
test('Cloudflare gets the same page and pieces', () => {
  const r = spawnSync(process.execPath, ['cf/build.js'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.stderr, '');
  const out = f => fs.readFileSync(path.join(ROOT, 'cf/dist', f), 'utf8');
  assert.ok(out('index.html') === site.page && out('ls-arcade.html') === site.single);
  for (const f in site.files) assert.ok(out(f) === site.files[f], f);
  // Kept for good by name, never by folder: Cloudflare puts a folder's headers on "not found" too, and a browser that asked during an update would keep that for a year.
  const kept = out('_headers').split(/\n(?=\/)/).filter(rule => rule.includes('immutable')).map(rule => rule.split('\n')[0]);
  assert.deepEqual(kept.sort(), Object.keys(site.files).sort());
  assert.ok(out('_headers').split(/\n(?=\/)/).length <= 100, 'Cloudflare reads 100 rules');
});

// js-parts.js on a pretend page. The pretend arcade file declares what the real one does, over the stand-ins.
function pretend() {
  const w = vm.createContext({ console, Promise, log: [], online: true, currentTab: 'home', isMuted: false, SITE_FILES: { parts: { arcade: 'arcade.js', music: 'music.js' } } });
  w.window = w;
  const code = { 'arcade.js': `let currentArcadeGame = 'snake'; function switchArcadeGame(id) { currentArcadeGame = id; log.push('game ' + id); }`, 'music.js': `function playStation(id) { log.push('station ' + id); }` };
  w.showToast = t => w.log.push('toast');
  w.loadScriptOnce = async f => { w.log.push('load ' + f); await null; if (!w.online) throw new Error('offline'); vm.runInContext("'use strict';" + code[f], w); };
  w.run = js => vm.runInContext(js, w);
  w.run("'use strict';" + fs.readFileSync(path.join(ROOT, 'src/js-parts.js'), 'utf8'));
  w.settle = () => new Promise(r => setTimeout(r, 5));
  return w;
}
test('a part is loaded once and has started before anyone who waited for it carries on', async () => {
  const w = pretend();
  w.run(`onPart('arcade', () => log.push('start ' + isMuted)); need('arcade').then(() => log.push('then')); need('arcade');`);
  await w.settle();
  w.run(`onPart('arcade', () => log.push('late')); need('arcade'); withPart('arcade', () => log.push('now'))`);
  assert.deepEqual(w.log, ['load arcade.js', 'start true', 'then', 'late', 'now']); // and it starts without a sound
  assert.equal(w.isMuted, false);
});
test('a broken start-up doesn\'t stop the others', async () => {
  const w = pretend(); w.console = { error: () => w.log.push('error') };
  w.run(`onPart('arcade', () => { throw new Error('x'); }); onPart('arcade', () => log.push('second')); need('arcade').then(() => log.push('then'));`);
  await w.settle();
  assert.deepEqual(w.log, ['load arcade.js', 'error', 'second', 'then']);
});
test('a part that didn\'t load can be asked for again', async () => {
  const w = pretend(); w.online = false;
  w.run(`need('music').catch(() => log.push('failed')); playStation('one')`);
  await w.settle();
  assert.deepEqual(w.log, ['load music.js', 'failed', 'toast']);
  w.online = true; w.run(`playStation('two')`);
  await w.settle();
  assert.deepEqual(w.log.slice(3), ['load music.js', 'station two']);
});
test('what a tab was asked for happens once it\'s in, unless you\'ve left', async () => {
  const w = pretend();
  assert.equal(w.run('currentArcadeGame'), 'snake');
  w.run(`currentTab = 'arcade'; switchArcadeGame('pong')`); await w.settle();
  assert.equal(w.run('currentArcadeGame'), 'pong');
  const left = pretend();
  left.run(`currentTab = 'arcade'; switchArcadeGame('pong'); currentTab = 'home'`); await left.settle();
  assert.deepEqual(left.log, ['load arcade.js']);
});
