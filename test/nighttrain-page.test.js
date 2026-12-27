'use strict';
// Night Train in real browsers: a run alone with the keyboard, on a phone, and with a friend.
const { test, after } = require('node:test'), assert = require('node:assert');
let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch {}
const skip = !chromium && 'needs Playwright', { site, session } = require('./site'), { sleep } = require('./helper');
let browser; after(async () => { if (browser) await (await browser).close(); });
async function visit(t, s, where, { set = {}, ...more } = {}) {
  browser = browser || chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--mute-audio'] });
  const ctx = await (await browser).newContext({ viewport: { width: 640, height: 360 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...more }), page = await ctx.newPage(), errors = []; page.setDefaultTimeout(9000); t.after(() => ctx.close());
  page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => { if (m.type() === 'error' && !/WebSocket|404/.test(m.text())) errors.push(m.text()); });
  await ctx.addInitScript(v => { if (!localStorage.getItem('nighttrain')) localStorage.setItem('nighttrain', v); }, JSON.stringify(set)); await page.goto(s.base + '/nighttrain/' + where);
  const look = what => page.evaluate(`import('/nighttrain/main.js').then(m => { const { W, me, crew, net } = m.now(); return ${what}; })`);
  const is = async (what, want, ms = 20000) => { for (const end = Date.now() + ms; ;) { const v = await look(what).catch(e => e.message); if (v === want) return; if (Date.now() > end) assert.fail(`waited for ${what} to be ${want}, got ${v}; ${errors}`); await sleep(40); } };
  return { page, errors, look, is, button: name => page.getByRole('button', { name, exact: true }) };
}
const offer = `document.getElementById('act-t').textContent`;

test('alone: set off, fetch coal and stoke the boiler with the keyboard, pause, and leave', { skip }, async t => {
  const v = await visit(t, await site(t), '', { set: { mates: 0, hard: 0 } }), k = v.page.keyboard; await v.button('Set off').click(); await v.is('W && W.phase', 'run'); assert.equal(await v.look('W.crew.length'), 1);
  await k.down('d'); await v.is(offer, 'Take some coal'); await k.up('d'); await k.press('Space', { delay: 60 }); await v.is('me.carry', 'coal'); const p = await v.look('W.press');
  await k.down('ArrowRight'); await v.is(offer, 'Put the coal in'); await k.up('ArrowRight'); await k.press('Space', { delay: 60 }); await v.is('me.n.coal', 1); assert.ok(await v.look('W.press') > p);
  await k.down('a'); await v.page.evaluate(() => dispatchEvent(new Event('blur'))); await sleep(60); const x = await v.look('me.x'); await sleep(250); assert.equal(await v.look('me.x'), x, 'a key held while the window loses focus lets go'); await k.up('a');
  await k.press('Escape'); await v.page.getByRole('dialog').getByText('Paused').waitFor(); const d = await v.look('W.dist'); await sleep(200); assert.equal(await v.look('W.dist'), d); assert.equal(await v.page.getByRole('heading', { name: 'Night Train' }).count(), 0, 'the menu is gone while you play');
  await v.button('Leave the train').click(); await v.page.getByRole('heading', { name: 'Night Train' }).waitFor(); assert.deepEqual(v.errors, []);
});

test('on a phone: the stick walks, the big button says what it does', { skip }, async t => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'], v = await visit(t, await site(t), '', { ...phone, set: { mates: 0, hard: 0 } }); await v.button('Set off').tap(); await v.is('W && W.phase', 'run');
  const touch = (type, x, y) => v.page.evaluate(([type, x, y]) => { const el = document.getElementById('stick'); el.setPointerCapture = () => {}; el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); }, [type, x, y]);
  await touch('pointerdown', 90, 560); await touch('pointermove', 150, 560); await v.is(offer, 'Take some coal'); await touch('pointerup', 150, 560); await v.page.locator('#act').tap(); await v.is('me.carry', 'coal');
  assert.equal(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual(v.errors, []);
});

test('with a friend: the same train by link, a vote at the station, and it goes on when the host leaves', { skip }, async t => {
  const s = await site(t), a = await visit(t, s, '', { set: { name: 'Ann', mates: 0 } }); await a.page.getByRole('tab', { name: 'Friends' }).click(); await a.button('Start a train for friends').click(); await a.page.locator('#net-who').getByText('Ann').waitFor(); const hash = await a.page.evaluate(() => location.hash); assert.match(hash, /^#[A-Z2-9]{5}$/);
  const b = await visit(t, s, hash, { set: { name: 'Ben' } }); await b.page.locator('#net-join button').click(); await a.page.locator('#net-who').getByText('Ben').waitFor(); await b.page.getByText('The host sets off').waitFor(); assert.equal(await b.button('Set off').isDisabled(), true);
  await a.button('Set off').click(); for (const v of [a, b]) { await v.is('W && W.phase', 'run'); assert.equal(await v.look('W.crew.map(c => c.name).join()'), 'Ann,Ben'); }
  const x = await a.look('W.crew[1].x'); await b.page.keyboard.down('d'); await sleep(700); await b.page.keyboard.up('d'); await sleep(500); assert.ok(await a.look('W.crew[1].x') > x + 30, 'Ann sees Ben walk'); assert.ok(Math.abs(await a.look('W.crew[1].x') - await b.look('me.x')) < 6);
  await a.look('W.dist = 1e5'); for (const v of [a, b]) await v.page.locator('#stop').getByRole('heading', { name: 'Crowmere' }).waitFor(); for (const v of [b, a]) await v.page.locator('#stop-b button').nth(1).click(); await b.is('W.ups.length', 1); await b.is('W.leg', 1);
  await a.page.close(); await b.is('crew.boss', true, 30000); const d = await b.look('W.dist'); await sleep(600); assert.ok(await b.look('W.dist') > d); assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('someone hammering Space when the train stops doesn’t choose by accident, and a gamepad can do everything', { skip }, async t => {
  const v = await visit(t, await site(t), '', { set: { mates: 0, hard: 0 } }), k = v.page.keyboard; await v.page.evaluate(() => { window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.pad]; });
  const press = async i => { await v.page.evaluate(i => { pad.buttons[i].pressed = true; }, i); await sleep(120); await v.page.evaluate(i => { pad.buttons[i].pressed = false; }, i); await sleep(120); };
  await v.button('Set off').focus(); await press(0); await v.is('W && W.phase', 'run'); const x = await v.look('me.x'); await v.page.evaluate(() => { pad.axes[0] = 1; }); await sleep(400); await v.page.evaluate(() => { pad.axes[0] = 0; }); assert.ok(await v.look('me.x') > x + 15);
  await press(9); await v.page.getByRole('dialog').getByText('Paused').waitFor(); await press(9); assert.equal(await v.page.getByRole('dialog').count(), 0);
  await k.down('Space'); await v.look('W.dist = 1e5'); await v.page.locator('#stop').getByRole('heading').waitFor(); await k.up('Space'); for (let i = 0; i < 4; i++) await k.press('Space', { delay: 50 }); await sleep(600); assert.equal(await v.look('Object.keys(W.votes).length'), 0); await press(13); await press(13); await press(0); await v.is('W.votes[0]', 1); await v.is('W.leg', 1); assert.deepEqual(v.errors, []);
});

test('leaving a train: the Friends page is back at its start, and a new one keeps what was picked', { skip }, async t => {
  const v = await visit(t, await site(t), '', { set: { mates: 3, hard: 2 } }), friends = () => v.page.getByRole('tab', { name: 'Friends' }).click(); await friends(); await v.page.route('**/api/play/send', async r => { await sleep(700); await r.continue(); }); await v.button('Start a train for friends').click(); await v.page.locator('#net-who').getByText('you').waitFor(); await sleep(1500);
  assert.deepEqual(await v.look('({ ...net.set })'), { hard: 2, mates: 3 });
  await v.page.getByRole('tab', { name: 'Play', exact: true }).click(); await v.button('Set off').click(); await v.button('Leave this train').waitFor(); assert.equal(await v.look('W'), null, 'with friends aboard you set off from the lobby');
  await v.button('Leave this train').click(); await friends(); await v.button('Start a train for friends').waitFor(); assert.equal(await v.page.locator('#net-in').isVisible(), false); assert.deepEqual(v.errors, []);
});

test('from the Games tab on a phone: the game fills the screen under a bar that leads back', { skip }, async t => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'], s = await site(t, {}, ['Ann']), v = await visit(t, s, '', phone), p = v.page; await p.evaluate(([token, seen]) => { localStorage.nx_auth = JSON.stringify({ name: 'Ann', token }); localStorage.nx_whatsnew = seen; }, [session('Ann'), require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/js-whatsnew.js'), 'utf8').match(/WHATS_NEW = '(\w+)'/)[1]]);
  await p.goto(s.base + '/'); await p.evaluate(() => switchMainTab('games')); await p.locator('.arena-feature', { hasText: 'Night Train' }).tap(); const go = p.frameLocator('#gv-stage iframe').getByRole('button', { name: 'Set off', exact: true });
  for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }]) { await p.setViewportSize(size); await sleep(300); const game = await p.locator('#gv-stage').boundingBox(), b = await go.boundingBox(); assert.ok(game.width >= size.width - 2 && game.height > size.height - 70 && game.y + game.height <= size.height + 1, JSON.stringify([size, game])); assert.ok(b.y > 0 && b.y + b.height <= size.height, 'you can see Set off: ' + JSON.stringify([size, b])); }
  await go.tap(); await p.frameLocator('#gv-stage iframe').locator('#act').waitFor(); await p.getByRole('button', { name: 'All games' }).first().tap(); await p.locator('.arena-feature').first().waitFor(); assert.equal(await p.locator('#gv-stage iframe').count(), 0); assert.deepEqual(v.errors.filter(e => !/ERR_NAME_NOT_RESOLVED/.test(e)), []);
});

test('alone, a run is kept at each station: after a reload you carry on from there, until it ends', { skip }, async t => {
  const v = await visit(t, await site(t), '', { set: { mates: 1, hard: 2 } }), arrive = async () => { await v.look('W.dist = 1e5'); await v.page.locator('#stop').getByRole('heading').waitFor(); }; await v.button('Set off').click(); await v.is('W && W.phase', 'run'); assert.equal(await v.page.evaluate(() => localStorage.nighttrain_run), undefined);
  await v.look('me.n.coal = 7'); await arrive(); const cards = await v.look('W.cards.join()'); await v.page.keyboard.press('2'); await v.look('W.wait = .05'); await v.is('W.leg', 1); const ups = await v.look('W.ups.join()'); await arrive(); const next = await v.look('W.cards.join()'); assert.notEqual(cards, next);
  await v.page.reload(); await v.page.getByText('Your train is waiting at Hollow Fen').waitFor(); await v.button('Carry on').click(); await v.is('W && W.phase', 'stop'); assert.deepEqual(await v.look('[W.leg, W.hard, W.ups.join(), W.cards.join(), W.crew.length, me.n.coal]'), [1, 2, ups, next, 2, 7]);
  await v.page.keyboard.press('1'); await v.is('W.leg', 2); await v.is('W.phase', 'run'); await v.look('W.phase = "lost"'); await v.button('Back to the menu').click(); await v.button('Set off').waitFor(); assert.equal(await v.button('Carry on').count(), 0, 'a lost train is lost');
  for (const junk of ['{"a":[1]}', 'nope', 'null']) { await v.page.evaluate(j => { localStorage.nighttrain_run = j; }, junk); await v.page.reload(); await v.button('Set off').waitFor(); assert.equal(await v.button('Carry on').count(), 0); } assert.deepEqual(v.errors, []);
});
