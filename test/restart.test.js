'use strict';
// a real server that is killed without warning and started again: online games have to carry on
const { describe, test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { until, sleep } = require('./helper');

async function site(t, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-restart-')), port = String(20000 + crypto.randomInt(12000)), base = 'http://127.0.0.1:' + port;
  const s = { dir, base, rooms: path.join(dir, 'rooms'), child: null, log: '' };
  s.start = async (more = {}) => {
    const c = s.child = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PORT: port, STORE_FILE: path.join(dir, 'store.json'), PARTY_SPEED: '1', ...env, ...more } });
    for (const o of [c.stdout, c.stderr]) o.on('data', d => { s.log += d; });
    for (let i = 0; ; i++) { try { if ((await fetch(base + '/healthz')).ok) return; } catch {} if (i > 200) throw new Error('no server: ' + s.log); await sleep(25); }
  };
  s.kill = () => new Promise(r => { if (s.child.exitCode !== null || s.child.signalCode) return r(); s.child.once('exit', r); s.child.kill('SIGKILL'); });
  s.again = async more => { await s.kill(); await s.start(more); };
  s.post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  // an events stream: `on[name]` is the list of what arrived
  s.listen = async p => {
    const ctl = new AbortController(), res = await fetch(base + p, { signal: ctl.signal }), on = {};
    if (!res.ok) { const j = await res.json(); return { status: res.status, ...j }; }
    (async () => { let buf = ''; const dec = new TextDecoder(); try { for await (const c of res.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, i).match(/event: (\w+)\ndata: ([\s\S]*)$/); buf = buf.slice(i + 2); if (m) (on[m[1]] = on[m[1]] || []).push(JSON.parse(m[2])); } } } catch {} })();
    return { status: 200, on, last: n => on[n] && on[n].at(-1), close: () => ctl.abort() };
  };
  t.after(async () => { await s.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
  await s.start(); return s;
}
const SAVED = 1200; // everything older than this has been saved

describe('after a restart', { concurrency: 4, timeout: 40000 }, () => {
test('chess: the moves, the chat and both seats are still there', async t => {
  const s = await site(t), a = await s.post('/api/rooms/create', { name: 'Ann' }), b = await s.post('/api/rooms/join', { room: a.room, name: 'Ben' });
  const act = (p, action) => s.post('/api/rooms/action', { room: a.room, token: p.token, action });
  assert.ok((await act(a, { type: 'move', move: { from: [6, 4], to: [4, 4] } })).ok); assert.ok((await act(b, { type: 'move', move: { from: [1, 4], to: [3, 4] } })).ok);
  await act(b, { type: 'chat', text: 'good luck' }); await sleep(SAVED); await s.again();
  const ea = await s.listen(`/events?room=${a.room}&token=${a.token}`), eb = await s.listen(`/events?room=${a.room}&token=${b.token}`);
  const v = await until(() => ea.last('snapshot')); assert.deepEqual(v.players, { w: 'Ann', b: 'Ben' }); assert.equal(v.moves.length, 2); assert.equal(v.chat[0].text, 'good luck'); assert.equal(v.turn, 'w');
  assert.equal((await act(b, { type: 'move', move: { from: [1, 0], to: [2, 0] } })).status, 409, 'still White’s turn');
  assert.ok((await act(a, { type: 'move', move: { from: [7, 6], to: [5, 5] } })).ok); assert.deepEqual((await until(() => eb.last('move'))).move.to, [5, 5]);
  assert.equal((await s.post('/api/rooms/join', { room: a.room, name: 'Cat' })).status, 409, 'nobody else can take a seat');
  await act(b, { type: 'leave' }); await act(a, { type: 'leave' }); await s.again();
  assert.equal((await s.listen(`/events?room=${a.room}&token=${a.token}`)).status, 404, 'a room they left doesn’t come back');
});

test('four in a row and pong: the moves and the score', async t => {
  const s = await site(t), room = async game => { const a = await s.post('/api/play/create', { game, name: 'Ann' }), b = await s.post('/api/play/join', { game, code: a.code, name: 'Ben' }); return { a, b, send: (p, data) => s.post('/api/play/send', { code: a.code, token: p.token, data }), listen: p => s.listen(`/api/play/events?code=${a.code}&token=${p.token}`) }; };
  const four = await room('four'), pong = await room('pong');
  for (const [i, c] of [3, 3, 4].entries()) await four.send(i % 2 ? four.b : four.a, { t: 'move', c });
  const state = sc => ({ t: 's', b: [400, 200, 300, 0], p: [200, 200], sc, over: false });
  await pong.send(pong.a, { t: 'start', sc: [0, 0] }); await pong.send(pong.a, state([0, 0])); await sleep(SAVED);
  const saved = () => fs.statSync(path.join(s.rooms, `play-${pong.a.code}.json`)).mtimeMs, before = saved();
  for (let i = 0; i < 40; i++) { await pong.send(pong.a, state([0, 0])); await sleep(40); }
  assert.equal(saved(), before, 'the ball moving is no reason to save');
  await pong.send(pong.a, state([1, 0])); await sleep(SAVED); await s.again();
  const f = await four.listen(four.b), p = await pong.listen(pong.b);
  assert.deepEqual((await until(() => f.last('init'))).history.map(m => [m.from, m.data.c]), [[0, 3], [1, 3], [0, 4]]);
  assert.deepEqual((await until(() => p.last('init'))).latest.state.data.sc, [1, 0]);
  await four.listen(four.a); assert.ok((await four.send(four.b, { t: 'move', c: 3 })).ok);
  await until(() => f.last('room').players.every(x => x.connected));
});

test('a duel: both scores, and it can still be finished', async t => {
  const s = await site(t), a = await s.post('/api/duel/create', { game: 'flags', name: 'Ann' }), b = await s.post('/api/duel/join', { code: a.code, name: 'Ben' });
  const go = (p, index, score) => s.post('/api/duel/progress', { code: a.code, token: p.token, index, score });
  await sleep(3700); assert.ok((await go(a, 4, 20)).ok); assert.ok((await go(b, 3, 12)).ok); await sleep(SAVED); await s.again();
  const e = await s.listen(`/api/duel/events?code=${a.code}&token=${a.token}`), v = await until(() => e.last('state'));
  assert.equal(v.state, 'playing'); assert.equal(v.seed, b.view.seed); assert.deepEqual(v.players.map(p => [p.index, p.score]), [[4, 20], [3, 12]]);
  await go(a, 10, 44); await go(b, 10, 50); await until(() => e.last('state').state === 'over');
});

test('a room nobody touched for two hours isn’t brought back, and a broken file doesn’t stop the site', async t => {
  const s = await site(t), a = await s.post('/api/rooms/create', { name: 'Ann' }); await sleep(200); await s.kill();
  const file = path.join(s.rooms, `chess-${a.room}.json`), d = JSON.parse(fs.readFileSync(file)); d.at -= 2 * 3600e3 + 5000; fs.writeFileSync(file, JSON.stringify(d));
  fs.writeFileSync(path.join(s.rooms, 'play-AAAAA.json'), '{"at": 12'); fs.writeFileSync(path.join(s.rooms, 'duel-BBBBB.json'), JSON.stringify({ at: Date.now(), room: { code: 'BBBBB' } }));
  await s.start(); assert.equal((await s.listen(`/events?room=${a.room}&token=${a.token}`)).status, 404); assert.deepEqual(fs.readdirSync(s.rooms), []);
});
});
