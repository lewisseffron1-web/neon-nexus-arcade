'use strict';
// Friends' likes (lib/likes.js), the hand-picked game lists, and how quests and lists survive a sync.
const { test, before, after } = require('node:test'), assert = require('node:assert'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const H = require('./helper.js');
const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');

let server, base, hits = 0, limit = Infinity;
before(async () => {
  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  const readJson = async req => { let s = ''; for await (const c of req) s += c; return JSON.parse(s || '{}'); };
  const likes = require('../lib/likes').makeHandler({ json, readJson, hitRate: () => ++hits > limit });
  server = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://x'); if (!(await likes(req, res, u, u.pathname))) json(res, 404, { ok: false }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
const ask = async (u, body) => { const r = await fetch(base + '/api/likes/friends', { method: 'POST', headers: u ? { Authorization: 'Bearer ' + u.token } : {}, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const save = (name, friends, favs) => H.store.set('save:' + name.toLowerCase(), { at: 1, data: { nx_friends: JSON.stringify(friends), nx_games_favs: JSON.stringify(favs.map(id => ({ id }))) } });

test('only people who added you back count, merged, with no names', async () => {
  const ann = await H.user('Ann'), eve = await H.user('Eve');
  await save('Ben', ['ann'], ['h5-slope', '2048']);
  await save('Cat', ['Ann', 'Ben'], ['h5-slope', 'zop', 'zop', 'zop']);
  await save('Dan', ['Ben'], ['h5-secret']); // Ann added Dan, Dan never added Ann
  const r = await ask(ann, { names: ['Ben', 'BEN', 'Cat', 'Dan', 'Ann', 'nobody here'] });
  assert.deepEqual(r, { status: 200, ok: true, games: ['h5-slope', '2048', 'zop'] });
  assert.deepEqual((await ask(eve, { names: ['Ben', 'Cat', 'Dan'] })).games, []);
});
test('bad requests, bad saves and too many requests', async () => {
  const ann = await H.user('Ann');
  assert.equal((await ask(null, { names: [] })).status, 401);
  assert.equal((await ask(ann, { names: 'Ben' })).status, 400);
  assert.equal((await ask(ann, null)).status, 400);
  await H.store.set('save:odd', { at: 1, data: { nx_friends: '["Ann",5,null]', nx_games_favs: '[null,{"id":7},{"id":"<img>"},{"id":"pond"}]' } });
  await H.store.set('save:worse', { at: 1, data: { nx_friends: '{"length":3}', nx_games_favs: 'oops' } });
  assert.deepEqual((await ask(ann, { names: ['Odd', 'Worse', {}, null] })).games, ['pond']);
  await save('Late', ['Ann'], ['h5-late']);
  assert.deepEqual((await ask(ann, { names: [...Array(50).fill('x'), 'Late'] })).games, []); // only the first 50 are read
  limit = 0; assert.equal((await ask(ann, { names: [] })).status, 429); limit = Infinity;
});

test('every hand-picked game is really there', () => {
  const ctx = { window: { addEventListener() {} }, console }; vm.createContext(ctx);
  vm.runInContext(src('js-games.js') + ';this.out = { GAME_PICKS, OSS_GAMES };', ctx);
  const have = new Set([...ctx.out.OSS_GAMES.map(g => g.id), ...JSON.parse(fs.readFileSync(path.join(__dirname, '../catalog/html5games.json'))).games.map(g => 'h5-' + g[1])]);
  for (const [name, ids] of Object.entries(ctx.out.GAME_PICKS)) { assert.ok(ids.size > 20, name); for (const id of ids) assert.ok(have.has(id), `${name}: ${id}`); }
});

function quests(saved = {}) {
  const ls = { ...saved }, ctx = { store: { get: (k, d) => ls[k] ?? d, json: (k, d) => k in ls ? JSON.parse(ls[k]) : d, setJson: (k, v) => { ls[k] = JSON.stringify(v); } }, $: () => null, day: 10, showToast() {}, playTone() {}, setTimeout() {}, document: { body: { classList: { contains: () => true } } }, console };
  vm.createContext(ctx);
  vm.runInContext('const radarDay = () => day, todayKey = () => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);' + src('js-quests.js').split('/* ---------- hearing about')[0] + ';this.q = { questsFor, questEvent, questXp, questStreaks, questLog, questProgress, mergeQuests };', ctx);
  return { ls, ctx, ...ctx.q };
}
test('three quests a day, never the same one two days running', () => {
  const { questsFor } = quests(); let last = [];
  for (let d = 350; d < 800; d++) { const ids = questsFor(d).map(q => q.id); assert.equal(new Set(ids).size, 3); assert.ok(!ids.some(i => last.includes(i)), 'day ' + d); last = ids; }
});
test('finishing pays once, all three pay the bonus, and midnight starts again', () => {
  const Q = quests(), done = () => Q.questsFor(Q.ctx.day).forEach(q => { for (let i = 0; i < q.need * 2; i++) Q.questEvent(q.id, ['different', 'sounds'].includes(q.id) ? { one: 'g' + i } : 1); });
  const [a] = Q.questsFor(10); Q.questEvent(a.id, a.need); Q.questEvent(a.id, a.need); assert.equal(Q.questXp(), 20);
  done(); done(); assert.equal(Q.questXp(), 90); assert.equal(Q.questStreaks().now, 1);
  Q.ctx.day = 11; assert.deepEqual({ ...Q.questProgress() }, {}); assert.equal(Q.questStreaks().now, 1); done(); assert.equal(Q.questXp(), 180); assert.equal(Q.questStreaks().now, 2);
  Q.ctx.day = 13; assert.equal(Q.questStreaks().now, 0); assert.equal(Q.questStreaks().best, 2);
});
test('two devices: progress joins up and nothing is paid twice', () => {
  const { mergeQuests: m } = quests(), j = JSON.stringify;
  assert.equal(m('nx_quest_log', j({ a: 3, b: 7 }), j({ a: 5, c: 1 })), j({ a: 7, c: 1, b: 7 }));
  const a = j({ day: 5, p: { snake: 60, different: ['x', 'y'] } }), b = j({ day: 5, p: { snake: 90, different: ['y', 'z'], new: 1 } });
  const both = JSON.parse(m('nx_quests', a, b)); assert.deepEqual(both, { day: 5, p: { snake: 90, different: ['x', 'y', 'z'], new: 1 } });
  assert.equal(m('nx_quests', j(both), b), j(both)); // syncing again changes nothing
  assert.equal(m('nx_quests', a, j({ day: 4, p: { snake: 500 } })), a);
  assert.equal(m('gm_theme', 'a', 'b'), undefined);
});
test('someone taken off a friends list stays off after a sync', () => {
  const p = src('js-profile.js'), base = { nx_friends: '["Ben","Cat"]' }, ctx = { store: { json: () => base } }; vm.createContext(ctx);
  vm.runInContext(p.slice(p.indexOf('function mergeList'), p.indexOf('function mergeValue')) + ';this.f = mergeList;', ctx);
  const f = (l, r) => JSON.parse(ctx.f('nx_friends', JSON.stringify(l), JSON.stringify(r)));
  assert.deepEqual(f(['Ben'], ['Ben', 'Cat']), ['Ben']); // removed here
  assert.deepEqual(f(['Ben', 'Cat', 'Dan'], ['Cat', 'Eve']), ['Cat', 'Dan', 'Eve']); // removed there, one added on each side
  delete base.nx_friends; assert.deepEqual(f(['Dan'], ['Ben', 'Cat']), ['Dan', 'Ben', 'Cat']); // first sync: keep everyone
});
