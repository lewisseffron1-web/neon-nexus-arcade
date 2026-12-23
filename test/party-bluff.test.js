'use strict';
process.env.PARTY_SPEED = '25'; // a whole idle game takes minutes
const test = require('node:test'), assert = require('node:assert');
const { call, member, user, party, until } = require('./helper');
const BANK = require('../lib/party/bluff-questions'), { tooClose } = require('../lib/party/bluff');

const go = async n => { const ps = await party(n); await ps[0].act('start', { game: 'bluff' }); await until(() => ps.every(p => p.view)); return ps; };
const phase = (p, name, round) => until(() => p.view && p.view.phase === name && (!round || p.view.round === round), 8000, name);
const item = p => BANK.find(x => x.q === p.view.q);
const at = (p, text) => p.view.options.indexOf(text);

test('the question bank is sound', () => {
  assert.ok(BANK.length >= 120);
  assert.equal(new Set(BANK.map(x => x.q)).size, BANK.length);
  for (const x of BANK) {
    assert.equal(x.q.split('____').length, 2, x.q);
    assert.ok(x.lies.length >= 2, x.q);
    for (const t of [x.a, ...x.lies]) assert.ok(t.length <= 40, t);
    for (const l of x.lies) assert.ok(!tooClose(l, x), `${x.a} | ${l}`);
    assert.ok(tooClose(x.a, x), x.a);
  }
});

test('close answers are spotted and different ones are not', () => {
  const heart = { a: 'hearts', alt: [] }, salt = { a: 'Salvador Dalí', alt: ['dali'] }, two = { a: 'two minutes', alt: [] };
  for (const [t, x] of [['HEART', heart], ['the hearts!', heart], ['stomack', { a: 'stomach', alt: [] }], ['big hearts', heart], ['salvadore dali', salt], ['Dalí', salt], ['2 minutes', two], ['about 2 minutes', two]]) assert.ok(tooClose(t, x), t);
  for (const [t, x] of [['stomachs', heart], ['Picasso', salt], ['12 minutes', two], ['cat', { a: 'cow', alt: [] }]]) assert.ok(!tooClose(t, x), t);
});

test('lies, merging, picking, likes and scores; the truth stays secret until it is shown', async () => {
  const ps = await go(4), [a, b, c, d] = ps, w = await member(await user('Ivy'), a.code); await until(() => w.view);
  const x = item(a);
  for (const p of [...ps, w]) { const s = JSON.stringify(p.view).toLowerCase(); assert.ok(!s.includes(`"${x.a.toLowerCase()}"`)); assert.equal(p.view.options, null); }
  await a.play({ t: 'lie', text: x.a }); await until(() => a.fx.some(f => /Too close/.test(f.data)));
  assert.ok(!b.fx.some(f => f.name === 'no')); assert.equal(b.view.done.length, 0);
  for (const text of ['', '...', 7, null, {}]) await a.play({ t: 'lie', text });
  assert.equal(a.view.done.length, 0);
  await a.play({ t: 'lie', text: 'zorgle <i>pie' }); await until(() => b.view.done.length === 1); assert.equal(b.view.lie, null);
  await a.act('chat', { text: 'is it ' + x.a }); await w.act('chat', { text: x.a }); await w.act('chat', { text: 'good luck' });
  await until(() => b.chat.some(l => l.text === 'good luck')); assert.equal(b.chat.filter(l => l.from).length, 1); assert.ok(![b, w].some(p => p.fx.some(f => f.name === 'no')));
  await b.play({ t: 'lie', text: 'Zorgle iPies.' }); await c.play({ t: 'lie', text: 'quibble' });
  await phase(a, 'pick'); // Dan wrote nothing, so house lies fill the gaps
  assert.equal(a.view.options.length, 5, 'a merged lie, a lie, two house lies to fill the gaps, and the truth');
  const lie = at(a, 'ZORGLE IPIE'), quib = at(a, 'QUIBBLE'); assert.ok(lie >= 0 && quib >= 0);
  const known = new Set(['ZORGLE IPIE', 'QUIBBLE', ...x.lies.map(l => l.toUpperCase())]), truth = a.view.options.findIndex(o => !known.has(o)); assert.ok(truth >= 0);
  for (const p of [...ps, w]) { assert.deepEqual(p.view.shown, []); assert.ok(!/truth|house/.test(JSON.stringify(p.view))); }
  assert.equal(a.view.own, lie); assert.equal(b.view.own, lie); assert.equal(w.view.own, -1);
  await w.act('chat', { text: x.a }); await b.act('chat', { text: 'maybe ' + x.a }); await until(() => a.chat.some(l => l.text.startsWith('maybe'))); assert.ok(!a.chat.some(l => l.text === x.a));
  await a.play({ t: 'pick', i: lie }); for (const i of [99, -1, 'x', null, 1.5]) await a.play({ t: 'pick', i }); assert.equal(a.view.done.length, 0);
  await a.play({ t: 'pick', i: truth }); await b.play({ t: 'pick', i: quib }); await c.play({ t: 'pick', i: lie });
  await until(() => c.view.pick === lie); assert.equal(d.view.pick, null);
  await d.play({ t: 'pick', i: lie });
  await phase(a, 'reveal'); assert.ok(!a.view.shown.some(s => s.truth));
  await a.play({ t: 'like', i: truth }); await a.play({ t: 'like', i: lie });
  await until(() => a.view.shown.some(s => s.i === quib)); await d.play({ t: 'like', i: quib }); await c.play({ t: 'like', i: quib });
  await phase(a, 'sum');
  const v = a.view, last = v.shown[v.shown.length - 1]; assert.ok(last.truth); assert.equal(last.i, truth);
  assert.deepEqual(new Set(v.shown.find(s => s.i === lie).by), new Set([a.id, b.id]));
  assert.deepEqual(ps.map(p => v.gains[p.id].points), [3 + 4, 4, 2 + 1, 0]);
  await phase(a, 'write', 2); assert.deepEqual(ps.map(p => a.view.score[p.id]), [7, 4, 3, 0]);
  assert.deepEqual(a.view.shown, []); assert.equal(a.view.options, null);

  // leaving while others wait doesn't hold things up
  await a.play({ t: 'lie', text: 'aaa' }); await b.play({ t: 'lie', text: 'bbb' }); await c.play({ t: 'lie', text: 'ccc' });
  await call(null, '/api/party/leave', { code: d.code, token: d.token }); await until(() => a.view.phase === 'pick', 500);
  await a.play({ t: 'pick', i: at(a, 'BBB') }); await b.play({ t: 'pick', i: at(a, 'AAA') });
  await call(null, '/api/party/leave', { code: c.code, token: c.token }); await until(() => a.view.phase === 'reveal', 500);
  await phase(a, 'sum'); assert.deepEqual([a, b].map(p => a.view.gains[p.id].points), [2, 2]);
});

test('eight idle players: five questions, and it ends in a tie', async () => {
  const ps = await go(8); assert.equal(ps[0].view.rounds, 5);
  await phase(ps[0], 'pick'); assert.ok(ps[0].view.options.length >= 3);
  await until(() => ps[0].party.result, 50000, 'the end'); assert.ok(ps[0].party.result.places.every(p => p.place === 1));
});
