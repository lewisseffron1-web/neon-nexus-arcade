'use strict';
// Friends in real browsers, while the site is cut off for some seconds and then started again: they have to carry on by themselves.
const { describe, test, after } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium && 'needs Playwright';
const { site, session } = require('./site'), { sleep } = require('./helper');
const seen = fs.readFileSync(path.join(__dirname, '../src/js-whatsnew.js'), 'utf8').match(/WHATS_NEW = '(\w+)'/)[1];

let browser;
const open = () => browser = browser || chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--mute-audio'] });
after(async () => { if (browser) await (await browser).close(); });

// The site behind a door. shut(): every connection breaks and each new request gets an error, like Cloudflare while an update starts.
async function behindADoor(t, people = []) {
  const s = await site(t, {}, people), to = new URL(s.base), socks = new Set(); let closed = false;
  const door = http.createServer((req, res) => {
    if (closed) { res.writeHead(503); return res.end('starting'); }
    const up = http.request({ host: to.hostname, port: to.port, path: req.url, method: req.method, headers: req.headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('error', () => res.destroy()); });
    up.on('error', () => res.destroy()); res.on('close', () => up.destroy()); req.pipe(up);
  }).on('connection', c => { socks.add(c); c.on('close', () => socks.delete(c)); });
  await new Promise(r => door.listen(0, '127.0.0.1', r)); t.after(() => { door.closeAllConnections(); door.close(); });
  s.shut = () => { closed = true; for (const c of socks) c.destroy(); };
  s.reopen = async () => { await s.again(); closed = false; };
  s.visit = async (name, where = '') => {
    const ctx = await (await open()).newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' }), errors = []; t.after(() => ctx.close());
    await ctx.addInitScript(mine => { for (const k in mine) if (localStorage.getItem(k) === null) localStorage.setItem(k, mine[k]); }, { nx_whatsnew: seen, gm_reduce_motion: 'true', gm_lan_name: name, ...(people.includes(name) ? { nx_auth: JSON.stringify({ name, token: session(name) }) } : {}) });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.stack));
    await page.goto(`http://127.0.0.1:${door.address().port}/${where}`);
    const v = { page, errors, run: (fn, arg) => page.evaluate(fn, arg) };
    v.is = async (fn, arg) => { // asked from outside: the games' own pages don't let a test put code in them
      for (const end = Date.now() + 25000; Date.now() < end; await sleep(50)) if (await page.evaluate(`(() => { try { return !!(${fn})(${JSON.stringify(arg)}); } catch (e) {} })()`).catch(() => {})) return;
      assert.fail(`${name} never saw: ${fn}\n${(await page.evaluate(() => document.body.innerText).catch(String)).slice(0, 1500)}\n${errors}`);
    };
    return v;
  };
  return s;
}
const OUT = 6000, SAVED = 1200;

describe('the site goes away for 6 seconds and restarts', { skip, concurrency: 4, timeout: 90000 }, () => {
test('chess: a move made meanwhile still counts', async t => {
  const s = await behindADoor(t), a = await s.visit('Ann', '#chess'), b = await s.visit('Ben', '#chess');
  for (const v of [a, b]) await v.is(() => currentTab === 'chess' && !!document.querySelector('#chess-board > *') && serverAvailable);
  await a.run(() => createLanOffer()); const code = await a.run(() => lanSession.room);
  await b.run(c => { $('lan-sdp-box').value = c; return acceptLanOffer(); }, code);
  const move = ([from, to]) => executeMove(findLegalLanMove({ from, to }));
  await a.is(() => $('lan-room-summary').textContent.includes('is connected')); await a.run(move, [[6, 4], [4, 4]]); await b.is(() => moveHistory.length === 1);
  await sleep(SAVED); s.shut(); await a.is(() => /Reconnecting/.test(document.body.textContent)); await b.run(move, [[1, 4], [3, 4]]); await sleep(OUT); await s.reopen();
  for (const v of [a, b]) { await v.is(() => moveHistory.length === 2 && $('lan-room-summary').textContent.includes('is connected')); assert.equal(await v.run(() => board[3][4]), await a.run(() => board[3][4])); }
  await a.run(move, [[7, 6], [5, 5]]); await b.is(() => moveHistory.length === 3 && !lanMovePending); assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('Four in a Row and Pong: a move made meanwhile counts once, and the score stays', async t => {
  const s = await behindADoor(t), a = await s.visit('Ann', '#arcade'), b = await s.visit('Ben', '#arcade');
  const both = async (game, sel) => {
    for (const v of [a, b]) { await v.is(() => currentTab === 'arcade' && !!Four && serverAvailable && !!$('four-net')); await v.run(g => { switchArcadeGame(g); (g === 'four' ? Four : Pong).setMode('net'); }, game); }
    await a.run(g => (g === 'four' ? Four : Pong).netCreate(), game); const code = await a.run(g => (g === 'four' ? Four : Pong).net.code, game);
    await b.run(([g, c]) => { $(g + '-net-code').value = c; return (g === 'four' ? Four : Pong).netJoin(); }, [game, code]);
    for (const v of [a, b]) await v.is(g => (g === 'four' ? Four : Pong).net.connected(), game);
  };
  const discs = () => Four.grid.flat().join('');
  await both('four'); await a.run(() => Four.play(3)); await b.is(() => Four.turn === 2); await sleep(SAVED);
  await b.run(() => { const f = window.fetch; window.fetch = (...x) => String(x[0]).includes('/send') ? f(...x).then(() => { throw new Error('the answer got lost'); }) : f(...x); window.back = () => { window.fetch = f; }; });
  await b.run(() => Four.play(2)); await a.is(() => Four.turn === 1); // it got there, but Ben's browser doesn't know that
  s.shut(); await a.is(() => /Reconnecting/.test($('four-net-status').textContent)); await b.run(() => back()); await sleep(OUT); await s.reopen();
  for (const v of [a, b]) await v.is(() => Four.net.connected() && Four.turn === 1 && Four.grid.flat().filter(Boolean).length === 2);
  await a.run(() => Four.play(3)); await b.is(() => Four.turn === 2); assert.equal(await a.run(discs), await b.run(discs));
  await both('pong'); await a.run(() => Pong.start()); await b.is(() => Pong.state === 'play'); await a.run(() => { Pong.score = [2, 1]; }); await b.is(() => Pong.target && Pong.target.sc[0] === 2); await sleep(SAVED);
  s.shut(); await a.is(() => Pong.state === 'paused' && /Reconnecting/.test($('pong-title').textContent)); await a.run(() => { Pong.score = [3, 1]; }); await sleep(1000); await s.reopen();
  for (const v of [a, b]) await v.is(() => Pong.net.connected() && Pong.score[0] === (Pong.isGuest() ? 2 : 3));
  await a.run(() => Pong.start()); await b.is(() => Pong.state === 'play' && Pong.score[0] === 3); assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('a duel: the answers given meanwhile arrive', async t => {
  const s = await behindADoor(t), a = await s.visit('Ann'), b = await s.visit('Ben');
  for (const v of [a, b]) { await v.is(() => serverAvailable); await v.run(() => Duel.open('flags')); }
  await a.run(() => Duel.create()); const code = await a.run(() => Duel.code); await b.run(c => { $('duel-code').value = c; return Duel.join(); }, code);
  for (const v of [a, b]) await v.is(() => !!$('duel-input'));
  await a.run(() => { Duel.i = 3; Duel.score = 12; Duel.next(); }); await b.is(() => Duel.opp().index === 4); await sleep(SAVED);
  s.shut(); await a.run(() => { Duel.i = 9; Duel.score = 30; Duel.next(); }); await b.run(() => { Duel.i = 9; Duel.score = 25; Duel.next(); }); await sleep(OUT); await s.reopen();
  for (const v of [a, b]) await v.is(() => Duel.view.state === 'over'); assert.match(await a.run(() => $('duel-body').textContent), /You win/); assert.match(await b.run(() => $('duel-body').textContent), /Ann wins/);
  assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('a party: the game stands still, says why, and goes on', async t => {
  const s = await behindADoor(t, ['Ann', 'Ben']), a = await s.visit('Ann', '#party'), b = await s.visit('Ben', '#party');
  for (const v of [a, b]) await v.is(() => serverAvailable && Party.games.length > 0 && !!PartyGames.boxes);
  await a.run(() => Party.create()); await b.run(c => Party.join(c), await a.run(() => Party.code)); await a.is(() => Party.party.members.filter(m => m.online).length === 2);
  await a.run(() => Party.start('boxes')); for (const v of [a, b]) await v.is(() => Party.game.view.phase === 'play' && !!$('party-stage'));
  const line = () => Party.act('g', { d: { i: Party.game.view.at.findIndex((o, i) => o < 0 && (i % Party.game.view.W + Math.floor(i / Party.game.view.W)) % 2 === 1) } });
  const n = await a.run(() => Party.game.n); await sleep(3200);
  s.shut(); for (const v of [a, b]) await v.is(() => $('party-hold').textContent === 'Reconnecting…' && !$('party-hold').classList.contains('hidden') && $('party-stage').inert);
  await sleep(OUT); await s.reopen();
  await a.is(() => /just updated/.test($('party-hold').textContent)); for (const v of [a, b]) await v.is(() => $('party-hold').classList.contains('hidden') && !$('party-stage').inert && !Party.lost);
  assert.equal(await b.run(() => Party.game.n), n, 'still the same round'); assert.equal(await b.run(() => Party.party.members.length), 2);
  assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('drawing in a party: the server comes back a few strokes behind, and drawing goes on', async t => {
  const s = await behindADoor(t, ['Ann', 'Ben', 'Cat']), all = await Promise.all(['Ann', 'Ben', 'Cat'].map(n => s.visit(n, '#party'))), [a, b, c] = all;
  for (const v of all) await v.is(() => serverAvailable && Party.games.length > 0 && !!PartyGames.draw);
  await a.run(() => Party.create()); for (const v of [b, c]) await v.run(c => Party.join(c), await a.run(() => Party.code)); await a.is(() => Party.party.members.filter(m => m.online).length === 3);
  await a.run(() => Party.start('draw')); for (const v of all) await v.is(() => !!Party.game.view.phase);
  const ids = await Promise.all(all.map(v => v.run(() => Party.game.view.by === Party.id))), by = all[ids.indexOf(true)], other = all[ids.indexOf(false)]; await by.run(() => Party.act('g', { d: { t: 'pick', i: 0 } }));
  for (const v of all) await v.is(() => Party.game.view.phase === 'draw');
  const line = y => { const c = document.querySelector('.dg canvas'), r = c.getBoundingClientRect(); c.setPointerCapture = () => {}; const go = (n, x) => c['onpointer' + n]({ pointerId: 1, button: 0, preventDefault() {}, clientX: r.left + r.width * x, clientY: r.top + r.height * y }); go('down', .2); go('move', .5); go('move', .8); go('up', .8); };
  const inked = y => { const c = document.querySelector('.dg canvas'); return c.getContext('2d').getImageData(c.width / 2 | 0, c.height * y | 0, 1, 1).data[3] > 0; };
  await by.run(line, .2); await other.is(inked, .2); await sleep(3300); await by.run(line, .4); await other.is(inked, .4);
  for (const y of [.5, .6, .7]) { await by.run(line, y); await other.is(inked, y); } // too soon after the last save to be in it
  s.shut(); await s.kill(); await by.run(line, .8); await sleep(2500); await s.reopen(); for (const v of all) await v.is(() => $('party-hold').classList.contains('hidden') && !Party.lost);
  for (const y of [.2, .8]) await other.is(inked, y); await by.run(line, .9); await other.is(inked, .9);
  const look = () => document.querySelector('.dg canvas').toDataURL(); assert.equal(await by.run(look), await other.run(look)); assert.deepEqual(all.map(v => v.errors), [[], [], []]);
});

test('a room that is really gone says so', async t => {
  const s = await behindADoor(t, ['Ann']), a = await s.visit('Ann', '#arcade'); await a.is(() => currentTab === 'arcade' && !!Four && serverAvailable && !!$('four-net'));
  await a.run(async () => { switchArcadeGame('four'); Four.setMode('net'); await Four.netCreate(); await Party.create(); await need('chess'); setChessMode('lan'); await createLanOffer(); Duel.open('flags'); await Duel.create(); });
  s.shut(); await s.kill(); fs.rmSync(s.rooms, { recursive: true, force: true }); await sleep(2000);
  assert.ok(await a.run(() => Four.net.code && Party.code && lanSession && Duel.code), 'an error isn’t the end'); await s.reopen();
  await a.is(() => !Four.net.code && !Party.code && !lanSession && !Duel.code); assert.deepEqual(a.errors, []);
});

for (const [game, seat] of [['nimbus', 'nimbus_seat'], ['undercut', 'undercut_seat'], ['nighttrain', 'nighttrain_seat']]) test(`${game}: nobody is thrown out, and the host stays the host`, async t => {
  const s = await behindADoor(t), make = await s.post('/api/play/create', { game, name: 'Ann' }), join = await s.post('/api/play/join', { game, code: make.code, name: 'Ben' });
  const [a, b] = await Promise.all([['Ann', make], ['Ben', join]].map(async ([name, j]) => {
    const v = await s.visit(name, 'healthz'); await v.page.setViewportSize({ width: 200, height: 120 });
    await v.page.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 400); }); // there's no graphics card here: a few pictures a second will do
    await v.run(([k, x]) => sessionStorage.setItem(k, x), [seat, JSON.stringify({ code: j.code, token: j.token, seat: j.seat })]); await v.page.goto(v.page.url().replace('healthz', game + '/')); return v;
  }));
  const who = () => document.getElementById('net-who').textContent;
  for (const v of [a, b]) await v.is(() => { const t = document.getElementById('net-who').textContent; return t.includes('Ann') && t.includes('Ben') && !t.includes('reconnecting'); });
  await b.run(() => { window.hosts = []; new MutationObserver(() => hosts.push(document.getElementById('net-who').textContent)).observe(document.getElementById('net-who'), { childList: true, subtree: true, characterData: true }); });
  await a.run(() => { const f = window.fetch; window.fetch = async (...x) => { if (String(x[0]).includes('check=1')) await new Promise(r => setTimeout(r, 3000)); return f(...x); }; }); // the host is the last one back
  await sleep(SAVED); s.shut(); await sleep(OUT); await s.reopen(); await sleep(12000); await b.is(() => hosts.length); // a busy computer can take longer to hear from the site again
  for (const v of [a, b]) { assert.equal(await v.run(() => location.hash), '#' + make.code); assert.match(await v.run(who), /Ann.*Ben/); assert.doesNotMatch(await v.run(who), /reconnecting/); assert.deepEqual(v.errors, []); }
  const seen = await b.run(() => hosts); assert.deepEqual(seen.filter(x => /Ben[^A]*host/i.test(x)), [], 'Ben never became the host');
});
});
