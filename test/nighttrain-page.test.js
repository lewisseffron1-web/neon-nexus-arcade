'use strict';
// Night Train in real browsers: a run alone with the keyboard, on a phone, and with a friend.
const { test, after } = require('node:test'), assert = require('node:assert');
let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch {}
const skip = !chromium && 'needs Playwright', { site } = require('./site'), { sleep } = require('./helper');
let browser; after(async () => { if (browser) await (await browser).close(); });
async function visit(t, s, where, { set = {}, ...more } = {}) {
  browser = browser || chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--mute-audio'] });
  const ctx = await (await browser).newContext({ viewport: { width: 640, height: 360 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...more }), page = await ctx.newPage(), errors = []; page.setDefaultTimeout(9000); t.after(() => ctx.close());
  page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => { if (m.type() === 'error' && !/WebSocket|404/.test(m.text())) errors.push(m.text()); });
  await ctx.addInitScript(v => { if (!localStorage.getItem('nighttrain')) localStorage.setItem('nighttrain', v); }, JSON.stringify(set)); await page.goto(s.base + '/nighttrain/' + where);
  const look = what => page.evaluate(`import('/nighttrain/main.js').then(m => { const { W, me, crew } = m.now(); return ${what}; })`);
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
