'use strict';
const test = require('node:test'), assert = require('node:assert');
const { call, party, until, sleep, member, user } = require('./helper');
const { match } = require('../lib/party/draw');
const WORDS = require('../lib/party/draw-words');

async function begin(n) {
  const ps = await party(n); await ps[0].act('start', { game: 'draw' }); await until(() => ps.every(p => p.view));
  return ps;
}
const roles = ps => { const d = ps.find(p => p.id === ps[0].view.by); return [d, ...ps.filter(p => p !== d)]; };
const inDraw = (ps, turn) => until(() => ps.every(p => p.view && p.view.phase === 'draw' && p.view.turn === turn), 5000, 'turn ' + turn);
const ops = (p, n, list, turn = p.view.turn) => p.play({ t: 'draw', turn, n, ops: list });
const fx = (p, name) => p.fx.filter(f => f.name === name);

test('the word list is big, clean and has no repeats', () => {
  const all = WORDS.flat();
  assert.equal(WORDS.length, 3); assert.ok(all.length >= 400); assert.equal(new Set(all.map(w => w.toLowerCase())).size, all.length);
  assert.ok(all.every(w => /^[a-z][a-z' -]+$/i.test(w)));
});
test('guesses: whole words, joined words and plurals count, one letter off is close', () => {
  for (const [t, w, r] of [['Is it an ICE-cream?', 'ice cream', 2], ['c a t', 'cat', 2], ['cats', 'cat', 2], ['pineapple', 'apple', 0], ['elehpant', 'elephant', 1], ['elepant', 'elephant', 1], ['hat', 'cat', 0], ['', 'cat', 0], ['***', 'cat', 0]]) assert.equal(match(t, w), r, `${t} / ${w}`);
});

test('secrets, guesses, leaks and scoring', async () => {
  const ps = await begin(3), [d, a, b] = roles(ps);
  assert.equal(d.view.choices.length, 3); assert.ok(!a.view.choices);
  await d.act('chat', { text: 'I will draw ' + d.view.choices[0] }); await until(() => fx(d, 'note').length === 1);
  await a.play({ t: 'pick', i: 0 }); await d.play({ t: 'pick', i: 7 }); assert.equal(d.view.phase, 'pick');
  const word = d.view.choices[0]; await d.play({ t: 'pick', i: 0 }); await inDraw(ps, 1);
  const late = await member(await user('Zed'), d.code); await until(() => late.view); assert.equal(late.game.me, null);
  assert.equal(d.view.word, word);
  for (const p of [a, b, late]) { assert.ok(!JSON.stringify(p.game).includes(`"${word}"`)); assert.equal(p.view.shape, word.replace(/[a-z]/gi, '_')); }
  await d.act('chat', { text: 'it is ' + word });
  await a.act('chat', { text: 'zzzz' }); await until(() => b.chat.some(l => l.text === 'zzzz') && fx(b, 'guess').length);
  if (word.length > 3) { await a.act('chat', { text: word + 'x' }); await until(() => fx(a, 'note').length === 1); }
  await a.act('chat', { text: word }); await until(() => a.view.word === word);
  assert.ok(!b.view.word); assert.ok(a.view.got[a.id] >= 50 && a.view.got[a.id] <= 150);
  assert.equal(a.view.score[d.id], 50);
  await a.act('chat', { text: word }); await a.act('chat', { text: [...word].join(' ') });
  await b.act('chat', { text: word }); await until(() => ps.every(p => p.view.phase === 'show'));
  assert.equal(b.view.word, word); assert.equal(b.view.score[d.id], 100); assert.equal(b.view.why, 'Everyone got it!');
  assert.ok(![...a.chat, ...b.chat, ...late.chat].some(l => l.text.toLowerCase().includes(word.toLowerCase())));
});

test('everyone, and anyone who arrives late, ends up with the same picture', async () => {
  const ps = await begin(3), [d, a] = roles(ps);
  await d.play({ t: 'pick', i: 0 }); await inDraw(ps, 1);
  await ops(d, 1, [[1, 3, 14, 100, 100, 120, 130]]); await ops(d, 2, [[2, 200, 200], [3, 5, 500, 500]]);
  await ops(d, 2, [[3, 6, 1, 1]]); // sent twice: answered, not drawn again
  await ops(d, 3, [[5], [4], [4]]);
  await ops(d, 5, [[5]]); await ops(a, 4, [[5]]); // out of order; not the drawer
  await until(() => fx(d, 'ack').length === 4 && fx(a, 'ops').length === 3);
  assert.deepEqual(fx(a, 'ops').map(f => f.data.v), [1, 2, 3]);
  const line = [1, 3, 14, 100, 100, 120, 130, 200, 200];
  await a.play({ t: 'sync' }); await until(() => fx(a, 'pic').length); assert.deepEqual(fx(a, 'pic')[0].data, { turn: 1, v: 3, pic: [line] });
  const late = await member(await user('Zed'), d.code); await until(() => late.view); assert.deepEqual(late.view.pic, [line]);
  late.view = null; await a.act('chat', { text: 'zzzz' }); await until(() => late.view); assert.ok(!('pic' in late.view)); // the next hint
  // rubbish is thrown away, and the drawer is put right
  await ops(d, 4, [[2, 5, 5], [1, 99, 14, 1, 1], [1, 1, 15, 1, 1], [1, 1, 14, 1], [1, 1, 14, 1, 9999], [3, 1, -1, 0], [9], 'x', null, [1, 1, 14, '1', 2]]);
  await until(() => fx(d, 'pic').length); assert.deepEqual(fx(d, 'pic')[0].data.pic, [line]); assert.ok(fx(d, 'pic')[0].data.full);
  for (const bad of [{ t: 'draw' }, { t: 'draw', turn: 1, n: 5, ops: 'x' }, { t: 'draw', turn: 1, n: 'x', ops: [] }, {}]) await d.play(bad);
  assert.equal(d.party.playing, 'draw');
});

test('a drawer who leaves, and a guesser who leaves, never hold up the game', async () => {
  const ps = await begin(4), [d, a, b, c] = roles(ps), word = d.view.choices[1];
  await d.play({ t: 'pick', i: 1 }); await inDraw(ps, 1);
  await a.act('chat', { text: word }); await b.act('chat', { text: word });
  await call(null, '/api/party/leave', { code: c.code, token: c.token }); await until(() => a.view.phase === 'show');
  const left = [d, a, b]; await until(() => left.every(p => p.view.phase === 'pick' && p.view.turn === 2));
  const [d2, x, y] = roles(left);
  await call(null, '/api/party/leave', { code: d2.code, token: d2.token }); await until(() => x.view.turn === 3 && x.view.phase === 'pick');
  const [d3, z] = roles([x, y]); await d3.play({ t: 'pick', i: 0 }); await inDraw([x, y], 3);
  await call(null, '/api/party/leave', { code: d3.code, token: d3.token }); await until(() => z.party.result && !z.party.playing);
});

test('a whole idle game finishes by itself; one with drawings ends in a gallery', async () => {
  const ps = await begin(6), seen = []; let gallery = null;
  for (let t = 1; t <= 6; t++) {
    await until(() => ps[0].view.turn === t && ps[0].view.phase === 'pick', 9000, 'turn ' + t); seen.push(ps[0].view.by); assert.equal(ps[0].view.turns, 6);
    await until(() => ps[0].view.phase === 'draw');
    const [d, a, b] = roles(ps); await until(() => d.view.word);
    if (t === 2) { await ops(d, 1, [[3, 5, 1, 1]]); await a.act('chat', { text: d.view.word }); await until(() => /[a-z]/i.test(b.view.shape), 6000, 'a hint'); }
  }
  await until(() => (gallery = ps[0].view.phase === 'gallery' && ps[0].view), 9000, 'gallery');
  assert.equal(new Set(seen).size, 6); assert.equal(gallery.drawings.length, 1); assert.deepEqual(gallery.drawings[0].pic, [[3, 5, 1, 1]]);
  await until(() => ps[0].party.result, 5000); assert.ok(ps[0].party.result.places.length === 6);
});
