'use strict';
// The site in a real browser. Home comes first and each tab's code comes when the tab is opened (src/js-parts.js), so these
// check that every tab works that way and that nothing breaks before the code is there. Skipped where Playwright isn't installed.
const { test, describe, after } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { pathToFileURL } = require('node:url');
let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium && 'needs Playwright';
process.env.ADMIN_PASSWORD = 'only-for-this-test';
const { BASE, user, call, sleep, until } = require('./helper');
const site = require('../src/build.js').build();
const seen = fs.readFileSync(path.join(__dirname, '../src/js-whatsnew.js'), 'utf8').match(/WHATS_NEW = '(\w+)'/)[1];

let browser;
const open = () => browser = browser || chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] }); // nothing outside this computer
after(async () => { if (browser) await (await browser).close(); });

// Waits until fn is true in the page. It may look before a tab's code is in: if fn throws then, that only means "not yet".
const is = (v, fn, arg) => v.page.waitForFunction(`(() => { try { return (${fn})(${JSON.stringify(arg)}); } catch (e) {} })()`, null, { timeout: 8000, polling: 50 }).catch(async () => {
  const now = await v.page.evaluate(() => [currentTab, Object.keys(partIn), $('part-note').textContent, $('section-' + currentTab).innerText.slice(0, 300)]).catch(String);
  assert.fail(`never happened on ${v.page.url()}: ${fn}\n${JSON.stringify(now)}\n${v.errors}`);
});

// Someone signed in, on a fresh browser. The files named in `held` (chess, theme-pier, …) don't arrive until let(name); those in `v.broken` can't be loaded.
async function visit(where = '', { name = 'Ann', phone = false, local = {}, held = [] } = {}) {
  const ctx = await (await open()).newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const v = { ctx, errors: [], asked: [], broken: new Set(), close: () => ctx.close() }, free = {}, wait = {};
  for (const part of held) wait[part] = new Promise(ok => { free[part] = ok; });
  v.let = part => free[part]();
  await ctx.route('**/app/*', async r => {
    const [, part] = r.request().url().match(/app\/([\w-]+)-\w{8}\.\w+(\?again)?$/);
    if (r.request().resourceType() === 'script') v.asked.push(part); // not what's put away for later (keepSite)
    await wait[part];
    await (v.broken.has(part) ? r.abort() : r.continue()).catch(() => {}); // the page may be gone by now
  });
  const mine = { nx_whatsnew: seen, gm_reduce_motion: 'true', ...(name ? { nx_auth: JSON.stringify({ name, token: (await user(name)).token }) } : {}), ...local };
  await ctx.addInitScript(mine => { for (const k in mine) if (localStorage.getItem(k) === null) localStorage.setItem(k, mine[k]); }, mine);
  v.page = await ctx.newPage();
  v.page.on('pageerror', e => v.errors.push(e.stack));
  v.page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) v.errors.push(m.text()); });
  v.is = (fn, arg) => is(v, fn, arg);
  v.run = (fn, arg) => v.page.evaluate(fn, arg);
  v.click = sel => v.page.locator(sel).first().click({ timeout: 5000 });
  await v.page.goto(where.startsWith('file:') ? where : BASE + '/' + where);
  return v;
}

// what shows that a tab's code is in and has done its first job
const count = sel => document.querySelectorAll(sel).length;
const WORKS = {
  home: () => count('#home-stations button') === 8 && count('#daily-hub .daily-card') === 3,
  party: () => count('#party-root button') > 0 && Object.keys(PartyGames).length === 8,
  chess: () => count('#chess-board > *') === 64 && count('.bot-opt') === 6 && $('board').offsetWidth > 200,
  arcade: () => $('stat-bricks-best').textContent !== '' && count('.arcade-panel') === 12 && !$('arcade-snake').classList.contains('hidden'),
  games: () => count('#games-browse button') > 5,
  radar: () => $('radar-stage').textContent.includes('Today’s scan'),
  world: () => count('#world-map-svg .country') > 170 && $('world-timer-display').textContent.startsWith('14:'),
  music: () => count('#lib-body button') > 20,
  video: () => $('section-video').querySelectorAll('button').length > 5 && VideoPlayer.time().cur === 0,
  tiktok: () => $('tt-feed').textContent.trim() !== '',
  sounds: () => count('.sfx-pad') > 50,
  profile: () => count('#profile-stats > *') > 3
};
const NEEDS = { chess: ['chess'], arcade: ['arcade'], radar: ['radar'], world: ['map', 'world'], music: ['music'], video: ['video'], tiktok: ['video'], sounds: ['sounds'], party: ['party', 'sounds'] };
const ready = tab => { const s = $('section-' + tab); return currentTab === tab && !s.inert && !s.hasAttribute('aria-busy') && !s.classList.contains('hidden') && $('part-note').textContent === ''; };
const helpers = v => v.page.addScriptTag({ content: `const count = ${count}; const ready = ${ready};` });

for (const phone of [false, true]) test(`every tab works when it's the first one opened, on a ${phone ? 'phone' : 'computer'}`, { skip }, () => Promise.all(Object.keys(WORKS).map(async tab => {
  const v = await visit('#' + tab, { phone });
  await helpers(v);
  await v.is(WORKS[tab]); await v.is(ready, tab);
  assert.deepEqual([...new Set(v.asked)].sort(), ['shell', ...(NEEDS[tab] || [])].sort(), tab + ' only asks for its own code');
  assert.deepEqual(v.errors, [], tab);
  await v.close();
})));

test('the admin page works too, once you\'re signed in', { skip }, async () => {
  const v = await visit(); await helpers(v);
  await v.run(() => switchMainTab('admin')); // asks for the password and stays on Home
  assert.deepEqual([await v.run(() => currentTab), v.asked], ['home', ['shell']]);
  const { token } = await call(null, '/api/admin/login', { username: 'admin', password: process.env.ADMIN_PASSWORD });
  await v.run(token => { AdminAuth.set(token); switchMainTab('admin'); }, token);
  await v.is(() => count('#admin-body .panel') > 2); await v.is(ready, 'admin');
  assert.deepEqual(v.errors, []);
  await v.close();
});

test('things started from somewhere else happen once the tab\'s code is in', { skip }, () => Promise.all([
  ['world', '', v => v.click('[onclick="playDailyFlag()"]'), () => worldMode === 'flags' && Flags.daily && count('#flag-mode-label .badge') === 1],
  ['chess', '', v => v.click('[onclick="playDailyPuzzle()"]'), () => chessMode === 'puzzle' && currentPuzzleIdx === dailyPuzzleIndex() && $('puzzle-title').offsetWidth > 0],
  ['music', '', v => v.click('#home-stations button'), () => Player.current && Player.current.kind === 'station'],
  ['arcade', '', async v => { await v.page.keyboard.press('Control+k'); await v.page.keyboard.type('mine sweep'); await v.page.keyboard.press('Enter'); }, () => currentArcadeGame === 'mines' && $('mines-board').offsetWidth > 0],
  ['arcade', 'stack', v => v.click('#continue-btn'), () => currentArcadeGame === 'stack' && $('stack-canvas').offsetWidth > 0],
  ['sounds', '', v => v.run(() => { window.heard = 0; const play = AudioContext.prototype.createGain; AudioContext.prototype.createGain = function () { window.heard++; return play.call(this); }; sfxPlay('airhorn'); }), () => heard > 0]
].map(async ([part, last, start, done]) => {
  const v = await visit('', { held: [part], local: last ? { nx_last_spot: JSON.stringify({ tab: part, sub: last, at: Date.now() }) } : {} });
  await helpers(v); await v.is(WORKS.home);
  await start(v); await until(() => v.asked.includes(part));
  if (part !== 'sounds') assert.deepEqual(await v.run(p => [currentTab, $('section-' + p).inert, $('section-' + p).getAttribute('aria-busy')], part), [part, true, 'true'], 'it can\'t be used yet');
  v.let(part);
  await v.is(done);
  if (part !== 'sounds') await v.is(ready, part);
  assert.ok(!v.asked.includes('map'), 'the flag game doesn\'t need the map');
  assert.deepEqual(v.errors, []);
  await v.close();
})));

test('leaving a tab while it loads: it doesn\'t start behind your back, and works when you come back', { skip }, async () => {
  const v = await visit('', { held: ['world', 'map'] }); await helpers(v); await v.is(WORKS.home);
  await v.click('.rail-btn[data-tab=world]'); await sleep(600);
  assert.match(await v.run(() => $('part-note').textContent), /Loading/);
  await v.click('.rail-btn[data-tab=home]');
  assert.equal(await v.run(() => $('part-note').textContent), '');
  v.let('world'); await v.is(() => partIn.world); await sleep(100);
  const quiet = () => v.run(() => [worldMapInitialized, $('world-timer-display').textContent, $('section-world').contains(document.activeElement), currentTab]);
  assert.deepEqual([await quiet(), v.asked.includes('map')], [[false, '15:00', false, 'home'], false]);
  // the tab is in now, but the map's shapes aren't
  await v.click('.rail-btn[data-tab=world]'); await sleep(1200);
  assert.deepEqual([(await quiet()).slice(0, 2), await v.run(() => $('world-map-mode').inert)], [[true, '15:00'], true], 'the clock waits for the map');
  await v.click('.rail-btn[data-tab=home]'); v.let('map'); await v.is(() => partIn.map); await sleep(1200);
  assert.deepEqual(await quiet(), [false, '15:00', false, 'home']);
  await v.click('.rail-btn[data-tab=world]'); await v.is(WORKS.world); await v.is(ready, 'world');
  assert.deepEqual(v.errors, []);
  await v.close();
});

test('a tab that can\'t be loaded says so, can be tried again, and doesn\'t take the site with it', { skip }, async () => {
  const v = await visit(); await helpers(v); await v.is(WORKS.home);
  v.broken.add('chess');
  await v.click('.rail-btn[data-tab=chess]');
  await v.is(() => /didn’t load/.test($('part-note').textContent));
  await v.click('.rail-btn[data-tab=arcade]'); await v.is(WORKS.arcade); await v.is(ready, 'arcade');
  await v.click('.rail-btn[data-tab=chess]'); await v.is(() => /didn’t load/.test($('part-note').textContent));
  v.broken.clear(); await v.click('#part-note button');
  await v.is(WORKS.chess); await v.is(ready, 'chess');
  // the site was updated while this page was open: the old file is gone for good
  v.broken.add('radar');
  await v.ctx.route(BASE + '/', r => r.fulfill({ contentType: 'text/html', body: '<script>window.SITE_FILES = {"parts":{"radar":"/app/radar-00000000.js"}}</script>' }));
  await v.click('.rail-btn[data-tab=radar]');
  await v.is(() => /has been updated/.test($('part-note').textContent) && $('part-note').querySelector('button').textContent === 'Refresh');
  assert.deepEqual(v.errors, []);
  await v.close();
});

test('the map quiz works without its map', { skip }, async () => {
  const v = await visit(); await helpers(v); await v.is(WORKS.home);
  v.broken.add('map');
  await v.click('.rail-btn[data-tab=world]');
  await v.is(() => /didn’t load/.test($('map-loading-msg').textContent) && !$('world-map-mode').inert && $('world-timer-display').textContent.startsWith('14:'));
  await v.page.fill('#country-guess-input', 'France'); await v.is(() => guessedCountryIds.size === 1);
  v.broken.clear(); await v.click('#map-loading-msg button');
  await v.is(() => count('#world-map-svg .country') > 170 && document.querySelector('#country-path-250').dataset.name === 'France');
  assert.deepEqual(v.errors, []);
  await v.close();
});

test('a refresh puts you back in your online game', { skip }, async () => {
  const seat = async (name, tab, make, back) => {
    const v = await visit('#' + tab, { name }); await helpers(v); await v.is(ready, tab);
    await v.run(make); await v.is(back);
    const code = await v.run(back);
    await v.page.reload(); await helpers(v);
    await v.is(back); assert.equal(await v.run(back), code);
    // and from another tab, where nothing else would have asked for the code
    await v.run(() => switchMainTab('home')); await v.page.reload(); await helpers(v);
    await v.is(back); assert.equal(await v.run(back), code);
    assert.deepEqual(v.errors, []);
    await v.close();
  };
  await Promise.all([
    seat('Cat', 'chess', () => { setChessMode('lan'); createLanOffer(); }, () => lanSession && $('lan-sdp-box').value === lanSession.room && chessMode === 'lan' && lanSession.room),
    seat('Dan', 'arcade', () => { switchArcadeGame('four'); Four.setMode('net'); Four.netCreate(); }, () => Four.net && Four.mode === 'net' && currentArcadeGame === 'four' && Four.net.room && Four.net.code),
    seat('Eve', 'home', () => { Duel.open('flags'); Duel.create(); }, () => Duel.view && Duel.code)
  ]);
});

test('a challenge from a party gets both friends into the same game, and the others can watch', { skip }, async () => {
  const [ann, ben, cat] = await Promise.all(['Ann', 'Ben', 'Cat'].map(async name => { const v = await visit('#party', { name }); await helpers(v); await v.is(ready, 'party'); return v; }));
  await ann.run(() => Party.create()); await ann.is(() => Party.code && Party.party);
  const code = await ann.run(() => Party.code);
  for (const v of [ben, cat]) { await v.run(code => Party.join(code), code); await v.is(() => Party.code && Party.party); }
  const [b, c] = await Promise.all([ben, cat].map(v => v.run(() => Party.id)));
  for (const game of ['four', 'chess', 'flags']) {
    await ann.run(v => Party.act('versus', v), { game, a: b, b: c });
    const inside = game => { const v = Versus.now(); return v && v.game === game && v.code && VERSUS_ROOMS[game].code() === v.code && v.code; };
    await Promise.all([ben, cat].map(v => v.is(inside, game)));
    assert.equal(await ben.run(inside, game), await cat.run(inside, game));
    await ann.click('#party-versus [onclick="Versus.watch()"]');
    await ann.is(() => !$('spec-modal').classList.contains('hidden') && $('spec-status').textContent === 'You’re watching live.' && $('spec-body').textContent.includes('Ben') && $('spec-body').textContent.includes('Cat'));
    await ann.run(() => { closeSpec(); Party.act('stop'); }); await ann.is(() => !Party.party.versus);
  }
  // called off while the code to show it is still on its way: nothing pops up later
  const late = await visit('#party', { name: 'Fay', held: ['admin'] }); await helpers(late); await late.is(ready, 'party');
  await late.run(code => Party.join(code), code); await late.is(() => Party.party);
  await ann.run(v => Party.act('versus', v), { game: 'four', a: b, b: c });
  await late.click('#party-versus [onclick="Versus.watch()"]'); await sleep(100);
  await ann.run(() => Party.act('stop')); await late.is(() => !Party.party.versus);
  late.let('admin'); await late.is(() => partIn.admin); await sleep(100);
  assert.ok(await late.run(() => $('spec-modal').classList.contains('hidden')));
  for (const v of [ann, ben, cat, late]) { assert.deepEqual(v.errors, []); await v.close(); }
});

test('the saved look is there before any of the site\'s code has run', { skip }, () => Promise.all([
  [{ gm_theme: 'pier' }, 'theme-pier light newlook', 'rgb(189, 228, 241)'],
  [{ gm_theme: 'custom', nx_custom_theme: '{"bg":"#204060","panel":"#305070"}' }, 'theme-custom', 'rgb(32, 64, 96)'],
  [{}, 'theme-aurora', 'rgb(5, 7, 15)']
].map(async ([local, look, colour]) => {
  const v = await visit('', { local }), looks = ([look, colour]) => document.body.className === look && getComputedStyle(document.body).backgroundColor === colour;
  await v.is(look => document.body.classList.contains(look), look.split(' ')[0]); await v.is(() => localStorage.getItem('ls_look'));
  await v.ctx.route('**/app/shell-*', () => {}); // never comes
  await v.page.goto(BASE, { waitUntil: 'commit' });
  await v.is(looks, [look, colour]);
  assert.equal(await v.run(() => typeof changeTheme), 'undefined');
  assert.deepEqual(v.errors, []);
  await v.close();
})));

test('the last theme picked wins, and none is ever shown without its styles', { skip }, async () => {
  const v = await visit('', { held: ['theme-pier'] }); await helpers(v); await v.is(WORKS.home);
  await v.run(() => { // every look the page has had, and whether its styles were in
    window.looks = []; const note = () => { const id = document.body.className.match(/theme-(\w+)/); if (id) looks.push(id[1] + (SITE_FILES.themes[id[1]] && !styled(SITE_FILES.themes[id[1]]) ? ' UNSTYLED' : '')); };
    new MutationObserver(note).observe(document.body, { attributeFilter: ['class'] });
  });
  await v.run(() => { changeTheme('pier'); changeTheme('space'); });
  await v.is(() => document.body.classList.contains('theme-space'));
  v.let('theme-pier'); await v.is(() => styled(SITE_FILES.themes.pier)); await sleep(50);
  assert.deepEqual(await v.run(() => [...new Set(looks)]), ['space']);
  assert.equal(await v.run(() => store.get('gm_theme')), 'space');
  v.broken.add('theme-candy'); await v.run(() => changeTheme('candy'));
  await v.is(() => /didn’t load/.test($('toast-wrap').textContent));
  assert.deepEqual(await v.run(() => [document.body.classList.contains('theme-space'), store.get('gm_theme')]), [true, 'space']);
  await v.run(() => changeTheme('sunset')); // one of the original six: nothing to load
  assert.deepEqual(await v.run(() => [document.body.classList.contains('theme-sunset'), looks.filter(l => l.includes('UNSTYLED'))]), [true, []]);
  // updated while this page was open: the old file is gone for good
  await v.ctx.route(BASE + '/', r => r.fulfill({ contentType: 'text/html', body: '<script>window.SITE_FILES = {}</script>' }), { times: 1 });
  await v.run(() => changeTheme('candy')); await v.is(() => /has been updated/.test($('toast-wrap').textContent));
  // a saved theme that can't be loaded: the original look, and it's tried again next time
  await v.run(() => changeTheme('pier')); await v.is(() => document.body.classList.contains('theme-pier'));
  v.broken.add('theme-pier'); await v.page.reload();
  await v.is(() => document.body.className.includes('theme-aurora') && !document.body.classList.contains('light') && store.get('gm_theme') === 'pier');
  assert.deepEqual(v.errors, []);
  await v.close();
});

test('styles that didn\'t arrive are asked for once more', { skip }, async () => {
  const v = await visit(); await v.ctx.route('**/app/base-*', r => r.abort(), { times: 1 });
  await v.page.reload();
  await v.is(() => getComputedStyle(document.body).backgroundColor === 'rgb(5, 7, 15)' && getComputedStyle($('part-note')).height === '0px');
  await v.close();
});

test('it says so when the site itself didn\'t load', { skip }, async () => {
  const v = await visit(); v.broken.add('shell');
  await v.page.reload();
  await v.is(() => /didn’t load/.test(document.getElementById('part-note').textContent) && document.querySelector('#part-note button'));
  v.broken.clear(); await v.click('#part-note button'); await helpers(v); await v.is(WORKS.home);
  await v.close();
});

// The line between a browser and the site, for the tests about having no connection. `line.off` pulls the plug, and
// line.change(from, to) is an update: the page names `to` instead of `from`. line.missing: files that can't be fetched.
// line.sent: what really went over the line. line.badStorage: the browser can't get at what it has kept.
async function connection() {
  const line = { off: false, missing: new Set(), sent: [], edits: [], badStorage: false, change(from, to) { this.edits.push([from, to]); } };
  const s = http.createServer(async (q, r) => {
    if (line.off || line.missing.has(q.url)) return q.socket.destroy();
    if (q.url.startsWith('/api/') || q.url.startsWith('/events')) { r.writeHead(404); return r.end(); }
    let url = q.url; for (const [from, to] of line.edits) if (url === to) url = from;
    const same = line.edits.length ? {} : { 'if-none-match': q.headers['if-none-match'] || '' };
    const a = await fetch(BASE + url, { headers: same }); let body = Buffer.from(await a.arrayBuffer());
    if (a.status !== 304) line.sent.push(q.url);
    if (q.url === '/') body = line.edits.reduce((page, [from, to]) => page.replaceAll(from, to), body.toString());
    if (q.url === '/sw.js' && line.badStorage) body = `const real = caches.open.bind(caches); caches.open = name => name === 'ls-app' ? Promise.reject(new Error('broken')) : real(name);\n${body}`;
    const head = { 'Cache-Control': a.headers.get('cache-control') || 'no-store' };
    for (const h of ['content-type', 'etag']) if (a.headers.get(h) && !(h === 'etag' && line.edits.length)) head[h] = a.headers.get(h);
    r.writeHead(a.status, head); r.end(body);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  line.url = `http://127.0.0.1:${s.address().port}/`; line.close = () => { s.closeAllConnections(); s.close(); };
  const ctx = await (await open()).newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  line.errors = [];
  line.go = async () => {
    if (line.page) await line.page.close();
    const page = line.page = await ctx.newPage(); page.on('pageerror', e => line.errors.push(e.stack));
    await page.goto(line.url); await helpers(line);
  };
  line.kept = () => line.page.evaluate(async () => (await (await caches.open('ls-app')).keys()).map(r => new URL(r.url).pathname).sort());
  line.ctx = ctx;
  return line;
}
const saved = async line => { for (let i = 0; i < 100; i++) { if ((await line.kept()).includes('/')) return; await sleep(100); } assert.fail('never kept: ' + await line.kept()); };

describe('kept in the browser', { concurrency: true }, () => { // side by side: they mostly wait
  test('after one visit the whole site works without a connection', { skip }, async () => {
    const line = await connection(); await line.go(); await saved(line);
    assert.deepEqual(await line.kept(), ['/', ...Object.keys(site.files)].sort());
    const files = line.sent.filter(u => u === '/' || u.startsWith('/app/')); assert.deepEqual(files, [...new Set(files)], 'nothing is downloaded twice');
    line.off = true; await line.go();
    for (const tab of ['chess', 'arcade', 'radar', 'world', 'music', 'video', 'sounds']) {
      await line.page.evaluate(t => switchMainTab(t), tab);
      await is(line, WORKS[tab]); await is(line, ready, tab);
    }
    await line.page.evaluate(() => changeTheme('pier')); await is(line, () => document.body.classList.contains('theme-pier'));
    assert.deepEqual(line.errors, []);
    await line.ctx.close(); line.close();
  });

  test('an update that was only half saved leaves the older copy in use, and a whole one replaces it', { skip }, async () => {
    const line = await connection(); await line.go(); await saved(line);
    const old = await line.kept(), chess = old.find(f => f.includes('/chess-')), chess2 = '/app/chess-0000beef.js';
    const works = async () => { await line.page.evaluate(() => switchMainTab('chess')); await is(line, WORKS.chess); };
    line.change(chess, chess2); line.missing.add(chess2); await line.go();
    assert.equal(await line.page.evaluate(() => SITE_FILES.parts.chess), chess2);
    await sleep(4500); // long enough for the save to have been tried
    assert.deepEqual(await line.kept(), old);
    line.off = true; await line.go(); await works();
    line.off = false; line.missing.clear(); await line.go();
    for (let i = 0; i < 80 && (await line.kept()).includes(chess); i++) await sleep(100);
    assert.deepEqual(await line.kept(), old.map(f => f === chess ? chess2 : f).sort());
    line.off = true; await line.go(); await works();
    assert.deepEqual(line.errors, []);
    await line.ctx.close(); line.close();
  });

  test('a browser that can\'t get at what it has kept still opens the site', { skip }, async () => {
    const line = await connection(); line.badStorage = true; await line.go();
    await is(line, () => navigator.serviceWorker.controller); await line.go();
    await is(line, WORKS.home); await line.page.evaluate(() => switchMainTab('chess')); await is(line, WORKS.chess);
    await line.ctx.close(); line.close();
  });

  test('with data saver on, only what you open is downloaded', { skip }, async () => {
    const line = await connection(); await line.ctx.addInitScript(() => Object.defineProperty(navigator.connection, 'saveData', { get: () => true }));
    await line.go(); await sleep(4500);
    assert.deepEqual([await line.kept(), line.sent.filter(u => u.startsWith('/app/')).length], [[], 2]);
    await line.ctx.close(); line.close();
  });
});

test('Download gives you the whole site in one file', { skip }, async () => {
  const v = await visit(); await helpers(v); await v.is(WORKS.home);
  const [file] = await Promise.all([v.page.waitForEvent('download', { timeout: 5000 }), v.run(() => downloadStandaloneApp())]);
  assert.equal(file.suggestedFilename(), 'ls-arcade.html');
  assert.ok(fs.readFileSync(await file.path(), 'utf8') === site.single);
  await v.close();
});

test('the one-file version works from a disk, with nothing to load', { skip }, async () => {
  const v = await visit(pathToFileURL(path.join(__dirname, '../index.html')).href, { name: '' }); await helpers(v);
  for (const tab of Object.keys(WORKS)) { await v.run(t => switchMainTab(t), tab); if (tab !== 'games') await v.is(WORKS[tab]); await v.is(ready, tab); }
  assert.deepEqual(v.errors.filter(e => !e.startsWith('Fetch API cannot load file:')), []);
  await v.close();
});
