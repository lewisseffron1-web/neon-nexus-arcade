'use strict';
process.env.PARTY_SPEED = '25'; // a whole idle game takes minutes
const test = require('node:test'), assert = require('node:assert');
const { call, member, user, party, until } = require('./helper');
const WORDS = require('../lib/party/impostor-words');

const go = async n => { const ps = await party(n); await ps[0].act('start', { game: 'impostor' }); await until(() => ps.every(p => p.view)); return ps; };
const phase = (p, name, round) => until(() => p.view && p.view.phase === name && (!round || p.view.round === round), 8000, name);
const roles = ps => { const bad = ps.find(p => p.view.role === 'impostor'); return [bad, ps.filter(p => p !== bad)]; };
const leave = p => call(null, '/api/party/leave', { code: p.code, token: p.token });
let n = 0;
async function clues(ps) {
  for (;;) {
    const v = ps[0].view; if (v.phase === 'talk') return;
    if (v.phase === 'clue') { await ps.find(p => p.id === v.turn).play({ t: 'clue', text: 'zq' + ++n }); await until(() => ps[0].view.phase === 'talk' || ps[0].view.step !== v.step); } else await phase(ps[0], 'clue');
  }
}
async function toVote(ps) { await clues(ps); for (const p of ps) await p.play({ t: 'ready' }); await phase(ps[0], 'vote'); }

test('word lists are big enough and have no repeats', () => {
  assert.ok(WORDS.length >= 20);
  for (const c of WORDS) { assert.ok(c.words.length >= 15, c.name); assert.equal(new Set(c.words).size, c.words.length, c.name); }
});

test('only the crew see the word, clues are checked, and a full round scores each way', async () => {
  const ps = await go(3), watcher = await member(await user('Ivy'), ps[0].code);
  await until(() => watcher.view);
  const [bad, crew] = roles(ps), word = crew[0].view.word;
  assert.ok(word); assert.equal(crew[1].view.word, word);
  for (const p of [bad, watcher]) { const s = JSON.stringify(p.game).toLowerCase(); assert.ok(!s.includes(`"${word.toLowerCase()}"`)); assert.equal(p.view.impostor, null); assert.equal(p.view.choices, null); }
  assert.equal(watcher.view.role, null);
  assert.ok(crew.every(p => p.view.impostor === null));

  await phase(ps[0], 'clue');
  const now = () => ps.find(p => p.id === ps[0].view.turn), first = now();
  await ps.find(p => p !== first).play({ t: 'clue', text: 'early' });
  for (const text of ['', '   ', 'far too many words', 5, null, { a: 1 }]) await first.play({ t: 'clue', text });
  assert.equal(ps[0].view.clues.length, 0);
  if (first === bad) { await first.play({ t: 'clue', text: 'zebra crossing' }); await until(() => now() !== first); }
  const c = now(), before = c.view.clues.length;
  if (word.split(' ').length < 3) { await c.play({ t: 'clue', text: word.toUpperCase() }); await until(() => c.fx.some(f => /gives the word away/.test(f.data))); assert.equal(c.view.clues.length, before); }
  await c.play({ t: 'clue', text: '<b>odd</b> thing' }); await until(() => ps[0].view.clues.length > before);
  assert.ok(!/[<>]/.test(ps[0].view.clues[before].text));

  // the word can't be shouted in the chat by the crew
  await crew[0].act('chat', { text: 'it is ' + word }); await watcher.act('chat', { text: word + '!' }); await crew[1].act('chat', { text: 'who is it' });
  await until(() => bad.chat.some(l => l.text === 'who is it')); assert.ok(!bad.chat.some(l => l.text.includes(word)));
  assert.ok(![bad, crew[1], watcher].some(p => p.fx.some(f => /wasn’t sent/.test(f.data))), 'only the person who said it is told');

  await toVote(ps);
  await crew[0].play({ t: 'vote', id: crew[0].id }); await crew[0].play({ t: 'vote', id: 'nobody' }); assert.equal(ps[0].view.voted.length, 0);
  await crew[0].play({ t: 'vote', id: bad.id });
  assert.equal(crew[1].view.votes, null);
  await crew[1].play({ t: 'vote', id: bad.id }); await bad.play({ t: 'vote', id: crew[0].id });
  await phase(ps[0], 'tally'); assert.equal(ps[0].view.out, bad.id); assert.equal(ps[0].view.impostor, null);
  await phase(ps[0], 'guess'); assert.equal(bad.view.choices.length, 6); assert.equal(bad.view.word, null); assert.equal(watcher.view.word, null);
  await crew[0].play({ t: 'guess', word }); assert.equal(ps[0].view.phase, 'guess');
  await bad.play({ t: 'guess', word }); await phase(ps[0], 'result');
  assert.equal(ps[0].view.how, 'stolen'); assert.equal(watcher.view.word, word);
  assert.deepEqual([bad.view.score[bad.id], bad.view.score[crew[0].id], bad.view.score[crew[1].id]], [2, 2, 2]);

  // round two: a tie catches nobody
  await phase(ps[0], 'deal', 2); const was = { ...ps[0].view.score }, [bad2, crew2] = roles(ps);
  await toVote(ps);
  await crew2[0].play({ t: 'vote', id: bad2.id }); await crew2[1].play({ t: 'vote', id: crew2[0].id }); await bad2.play({ t: 'vote', id: crew2[1].id });
  await phase(ps[0], 'result'); const v = ps[0].view;
  assert.equal(v.tie, true); assert.equal(v.how, 'escaped');
  assert.deepEqual([bad2, ...crew2].map(p => v.score[p.id] - was[p.id]), [4, 2, 0]);
});

test('everyone idle: the game still finishes', async () => {
  const ps = await go(6);
  assert.equal(ps[0].view.passes, 1); assert.equal(ps[0].view.rounds, 3);
  const seen = new Set();
  await until(() => { const b = ps.find(p => p.view.role === 'impostor'); if (b) seen.add(b.view.round + b.id); return ps[0].party.result; }, 90000, 'the end');
  assert.equal(new Set([...seen].map(s => s.slice(1))).size, 3, 'a different impostor each round');
});

test('leaving: the turn moves on, the impostor leaving ends the round, two people end the game', async () => {
  const ps = await go(5); await phase(ps[0], 'clue');
  let [bad, crew] = roles(ps);
  if (ps[0].view.turn === bad.id) { await bad.play({ t: 'clue', text: 'hmm' }); await until(() => crew[0].view.turn !== bad.id); }
  const gone = ps.find(p => p.id === crew[0].view.turn), here = ps.filter(p => p !== gone);
  await leave(gone); await until(() => here[0].view.turn !== gone.id && here[0].game.players.length === 4);
  await toVote(here); await here[0].play({ t: 'vote', id: here[1].id });
  [bad, crew] = roles(here);
  await leave(bad); await until(() => crew[0].view.phase === 'result'); assert.equal(crew[0].view.how, 'left');
  await phase(crew[0], 'clue', 2);
  await leave(crew[2]); await until(() => crew[0].party.result); assert.ok(!crew[0].party.playing);
});
