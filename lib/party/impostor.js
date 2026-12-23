'use strict';
/** Find the Impostor: everyone knows the secret word except one player, who has to blend in. */
const WORDS = require('./impostor-words');
const DEAL = 6000, CLUE = 25000, TALK = 45000, VOTE = 25000, TALLY = 5000, GUESS = 20000, RESULT = 10000;

// comparing words: no capitals, accents or punctuation, plurals the same as singles
const tokens = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const stem = w => w.length > 3 ? w.replace(/s$/, '') : w;
// does the text give the word away? In a clue any real part of it counts ("cream" for "Ice cream"), and so does "p i z z a"
function says(text, word, parts = true) {
  const w = tokens(word), t = tokens(text), whole = w.join('');
  const giveaways = w.length === 1 ? w : parts ? w.filter(x => x.length > 2 && !['the', 'and'].includes(x)) : [];
  return giveaways.some(x => t.some(y => stem(y) === stem(x))) || t.join('') === whole || (whole.length > 4 && t.join('').includes(whole));
}

const alive = (ctx, id) => ctx.players.some(p => p.id === id);
function phase(ctx, g, name, ms, next) {
  ctx.cancel(g.timer);
  g.phase = name; g.until = Date.now() + ms;
  g.timer = ctx.after(ms, next);
  ctx.update();
}
function standings(ctx, g) {
  const by = [...new Set(ctx.players.map(p => g.score[p.id]))].sort((a, b) => b - a);
  return by.map(s => ctx.players.filter(p => g.score[p.id] === s).map(p => p.id));
}
// Whoever has been the impostor least, but always from at least three people. Any fewer and
// the others could work out who it must be before a word is said.
function pickImpostor(ctx, g) {
  const least = Math.min(...ctx.players.map(p => g.been[p.id])), few = ctx.players.filter(p => g.been[p.id] === least);
  const pool = few.length < 3 ? ctx.players : few, id = pool[ctx.rand(pool.length)].id;
  g.been[id]++;
  return id;
}
function next(ctx, g) {
  if (g.round >= g.rounds) return ctx.end(standings(ctx, g), 'The impostors have all gone home.');
  const cat = g.cats[g.round++];
  g.impostor = pickImpostor(ctx, g);
  g.cat = cat.name; g.word = cat.words[ctx.rand(cat.words.length)];
  g.choices = ctx.shuffle([g.word, ...ctx.shuffle(cat.words.filter(w => w !== g.word)).slice(0, 5)]);
  const order = ctx.shuffle(ctx.players.map(p => p.id));
  g.passes = order.length >= 6 ? 1 : 2;
  g.turns = Array.from({ length: g.passes }, () => order).flat(); g.at = -1;
  g.clues = []; g.ready = []; g.votes = {}; g.out = null; g.tie = false; g.guess = null; g.how = null; g.gains = {};
  phase(ctx, g, 'deal', DEAL, () => turn(ctx, g));
}
function turn(ctx, g) {
  do g.at++; while (g.at < g.turns.length && !alive(ctx, g.turns[g.at]));
  if (g.at >= g.turns.length) return phase(ctx, g, 'talk', TALK, () => vote(ctx, g));
  phase(ctx, g, 'clue', CLUE, () => { g.clues.push({ id: g.turns[g.at], text: null }); turn(ctx, g); });
}
const vote = (ctx, g) => phase(ctx, g, 'vote', VOTE, () => tally(ctx, g));
function tally(ctx, g) {
  const n = {}; for (const t of Object.values(g.votes)) n[t] = (n[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(n)), top = Object.keys(n).filter(id => n[id] === max);
  g.out = top.length === 1 ? top[0] : null; g.tie = top.length > 1; // a tie catches nobody
  phase(ctx, g, 'tally', TALLY, () => g.out === g.impostor ? phase(ctx, g, 'guess', GUESS, () => result(ctx, g, 'caught')) : result(ctx, g, 'escaped'));
}
// how: escaped, caught, stolen (caught, then guessed the word) or left
function result(ctx, g, how) {
  g.how = how;
  if (how !== 'left') {
    for (const p of ctx.players) g.gains[p.id] = p.id === g.impostor ? { escaped: 4, stolen: 2, caught: 0 }[how] : g.votes[p.id] === g.impostor ? 2 : 0;
    for (const id in g.gains) g.score[id] += g.gains[id];
  }
  phase(ctx, g, 'result', RESULT, () => next(ctx, g));
}
const no = (ctx, id, text) => ctx.event('no', text, { only: id });
const everyone = (ctx, test) => ctx.players.every(p => test(p.id));

module.exports = {
  id: 'impostor', name: 'Find the Impostor', min: 3, max: 8,
  start(ctx) {
    const zero = () => Object.fromEntries(ctx.players.map(p => [p.id, 0]));
    const g = { round: 0, rounds: ctx.players.length <= 4 ? 4 : 3, score: zero(), been: zero(), cats: ctx.shuffle(WORDS) };
    next(ctx, g);
    return g;
  },
  view(ctx, g, id) {
    const over = g.phase === 'result', shown = over || g.phase === 'guess', voted = shown || g.phase === 'tally';
    return {
      round: g.round, rounds: g.rounds, phase: g.phase, ms: Math.max(0, g.until - Date.now()), cat: g.cat, score: g.score,
      role: !id ? null : id === g.impostor ? 'impostor' : 'crew',
      word: over || (id && id !== g.impostor) ? g.word : null,
      clues: g.clues, order: g.turns.slice(0, g.turns.length / g.passes), turn: g.phase === 'clue' ? g.turns[g.at] : null, step: g.at, passes: g.passes,
      ready: g.ready, voted: Object.keys(g.votes), mine: g.votes[id] || null,
      votes: voted ? g.votes : null, out: voted ? g.out : null, tie: voted && g.tie,
      impostor: shown ? g.impostor : null, choices: shown && g.out === g.impostor ? g.choices : null,
      guess: over ? g.guess : null, how: g.phase === 'result' ? g.how : null, gains: over ? g.gains : null
    };
  },
  act(ctx, g, id, d) {
    if (d.t === 'clue') {
      if (g.phase !== 'clue' || g.turns[g.at] !== id) return;
      const text = ctx.clean(typeof d.text === 'string' ? d.text : '', 30), n = tokens(text).length;
      if (!n) return no(ctx, id, 'Type a word first.');
      if (text.includes('**')) return no(ctx, id, 'That has a blocked word in it. Try another.');
      if (text.split(' ').length > 2) return no(ctx, id, 'One or two words only.');
      if (g.clues.some(c => c.text && tokens(c.text).join() === tokens(text).join())) return no(ctx, id, 'Someone already said that. Try another.');
      // turning the impostor's clue down would tell them they had hit on the word, so theirs goes through
      if (id !== g.impostor && says(text, g.word)) return no(ctx, id, 'That gives the word away. Try another.');
      g.clues.push({ id, text });
      return turn(ctx, g);
    }
    if (d.t === 'ready' && g.phase === 'talk') {
      if (!g.ready.includes(id)) g.ready.push(id);
      return everyone(ctx, p => g.ready.includes(p)) ? vote(ctx, g) : ctx.update();
    }
    if (d.t === 'vote' && g.phase === 'vote') {
      if (d.id === id || !alive(ctx, d.id)) return;
      g.votes[id] = d.id;
      return everyone(ctx, p => g.votes[p]) ? tally(ctx, g) : ctx.update();
    }
    if (d.t === 'guess' && g.phase === 'guess' && id === g.impostor && g.choices.includes(d.word)) {
      g.guess = d.word;
      result(ctx, g, d.word === g.word ? 'stolen' : 'caught');
    }
  },
  // no shouting the word out in the party chat, from the crew or from people watching (id is null). The impostor's messages go through, for the same reason as above.
  chat(ctx, g, id, text) {
    if (g.phase === 'result' || id === g.impostor || !says(text, g.word, false)) return false;
    if (id) no(ctx, id, 'That gives the word away, so it wasn’t sent.'); // an event for null would go to everyone
    return true;
  },
  leave(ctx, g, id) {
    if (ctx.players.length < 3) return ctx.end(Object.values(g.score).some(Boolean) ? standings(ctx, g) : [], 'You need three people for this one.');
    if (g.phase === 'result') return;
    if (id === g.impostor) return result(ctx, g, 'left');
    if (g.phase === 'tally' || g.phase === 'guess') return; // the votes are already counted
    delete g.votes[id];
    for (const v in g.votes) if (g.votes[v] === id) delete g.votes[v];
    if (g.phase === 'clue' && g.turns[g.at] === id) turn(ctx, g);
    else if (g.phase === 'talk' && everyone(ctx, p => g.ready.includes(p))) vote(ctx, g);
    else if (g.phase === 'vote' && everyone(ctx, p => g.votes[p])) tally(ctx, g);
  }
};
