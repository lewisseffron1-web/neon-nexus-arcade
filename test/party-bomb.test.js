'use strict';
const test = require('node:test'), assert = require('node:assert');
const { call, member, user, party, until, sleep } = require('./helper');
const { WORDS, PROMPTS } = require('../lib/party/bomb-words');
const { isWord } = require('../lib/party/bomb');
const all = []; { let cur = ''; for (const [, n, r] of WORDS.matchAll(/([A-Z])([a-z]+)/g)) all.push(cur = cur.slice(0, n.charCodeAt(0) - 65) + r); }
const used = new Set();
const find = (p, ok = () => true) => { const w = all.find(x => x.includes(p) && x.length < 9 && !used.has(x) && ok(x)); used.add(w); return w; };
const play = (ps, n) => until(() => ps[0].view && ps[0].view.phase === 'play' && ps[0].view.turns >= n && ps[0].view, 9000, 'turn ' + n);
const who = (ps, id) => ps.find(p => p.id === id);
const leave = p => call(null, '/api/party/leave', { code: p.code, token: p.token });

test('the word list: every word is found, others are not, and nothing rude is in it', () => {
  assert.ok(all.length > 170000);
  for (let i = 0; i < all.length; i += 7) assert.ok(isWord(all[i]), all[i]);
  for (const w of ['aa', 'zyzzyvas', 'colour', 'favourite', 'realise', 'centre', 'grey', 'theatre', 'travelled', 'neighbourhood', 'internet', 'email', 'selfie', 'app', 'blog', 'online', 'squawk', 'class', 'cocktail']) assert.ok(isWord(w), w);
  for (const w of ['', 'a', 'zzz', 'aab', 'stoan', 'colou', 'aaZb', 'shit', 'fuck', 'cunt', 'bastard', 'bastardise']) assert.ok(!isWord(w), w);
  [1000, 300, 80].forEach((min, i) => { for (const p of PROMPTS[i]) { let n = 0; for (const w of all) if (w.includes(p) && ++n >= min) break; assert.ok(n >= min, p + ' ' + n); } });
});

test('good words pass the bomb on, bad ones say why, and nobody else can answer', async () => {
  const ps = await party(3); await ps[0].act('start', { game: 'bomb' });
  let v = await play(ps, 1); used.clear();
  const me = who(ps, v.turn), other = ps.find(p => p !== me), w = find(v.prompt);
  await other.play({ t: 'word', w }); await other.play({ t: 'type', w: 'hello' }); await sleep(40);
  assert.equal(ps[0].view.turns, 1); assert.equal(ps[0].view.typed, '');
  await me.play({ t: 'type', w: 'He<b>LL0 ' }); await until(() => other.fx.some(f => f.name === 'type'));
  assert.deepEqual(other.fx.find(f => f.name === 'type').data, { id: me.id, w: 'hebll' });
  assert.ok(!me.fx.some(f => f.name === 'type'));
  for (const bad of [{}, { t: 'word' }, { t: 'word', w: { a: 1 } }, { t: 'word', w: 7 }, { t: 'word', w: '  ' }]) assert.equal((await me.play(bad)).status, 200);
  await me.play({ t: 'word', w: v.prompt + 'qqqq' }); await me.play({ t: 'word', w: 'zzz' });
  await until(() => other.fx.filter(f => f.name === 'bad').length === 2);
  assert.deepEqual(other.fx.filter(f => f.name === 'bad').map(f => f.data.why), ['Not in the word list', `No ${v.prompt.toUpperCase()} in it`]);
  await Promise.all([me.play({ t: 'word', w }), me.play({ t: 'word', w })]); // pressing Enter twice is one answer
  v = await play(ps, 2); assert.equal(v.turns, 2); assert.equal(v.last.w, w); assert.notEqual(v.turn, me.id); assert.equal(v.turn !== me.id && v.hearts[me.id], 3);
  assert.deepEqual(v.letters[me.id], [...'abcdefghilmnoprstu'].filter(c => w.includes(c)).join(''));
  ps.forEach(p => p.close());
});

test('a used word is refused, all 18 letters earn a heart, and the fuse is never sent', () => {
  const bomb = require('../lib/party/bomb'), events = [], timers = []; let n = 0;
  const ctx = { players: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }], now: Date.now, after: (ms, fn) => { const t = { ms, fn }; timers.push(t); return t; }, cancel: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }, update() {}, event: (n, d) => events.push(d), rand: k => n++ % k, clean: s => s, end() {} };
  const g = bomb.start(ctx); timers.shift().fn();
  assert.equal(g.turn, 'a'); g.letters.a = 'bcdefghilmnoprstu'; g.prompt = 'at'; bomb.act(ctx, g, 'a', { t: 'word', w: 'Cat' });
  assert.equal(g.hearts.a, 4); assert.equal(g.letters.a, ''); assert.equal(g.last.bonus, true);
  g.prompt = 'at'; bomb.act(ctx, g, 'b', { t: 'word', w: 'cat' }); assert.equal(events.pop().why, 'Already used');
  const fuse = timers.find(t => t === g.fuse), v = bomb.view(ctx, g, null);
  assert.ok(fuse.ms >= 9000 && g.least.ms >= 5000);
  assert.deepEqual(Object.keys(v).sort(), ['bang', 'hearts', 'last', 'letters', 'lit', 'longest', 'next', 'order', 'phase', 'prompt', 'turn', 'turns', 'typed']);
  assert.notEqual(v.longest, fuse.ms);
  fuse.fn(); assert.equal(g.phase, 'play'); g.least.fn(); assert.equal(g.phase, 'bang'); assert.equal(g.hearts.b, 2); // Ben keeps his 5 seconds
});

test('nobody types: hearts run out one by one and the last one standing wins', async () => {
  const ps = await party(2); await ps[0].act('start', { game: 'bomb' });
  await until(() => ps[0].party.result, 20000, 'the end');
  const r = ps[0].party.result;
  assert.deepEqual(r.places.map(p => [p.place, p.points]), [[1, 10], [2, 7]]); assert.equal(r.summary, 'Nobody found a word.');
});

test('leaving: the bomb moves on, a watcher sees the game, and the last one left wins', async () => {
  const ps = await party(3); await ps[0].act('start', { game: 'bomb' });
  let v = await play(ps, 1);
  const w = await member(await user('Zed'), ps[0].code); await until(() => w.view && w.game.me === null && w.view.prompt === ps[0].view.prompt);
  const gone = who(ps, v.turn), rest = ps.filter(p => p !== gone);
  await leave(gone);
  v = await until(() => rest[0].view.turn !== gone.id && rest[0].view); assert.equal(v.phase, 'play'); assert.equal(v.order.length, 2);
  await leave(rest[1]);
  await until(() => rest[0].party.result && !rest[0].party.playing, 5000);
});
