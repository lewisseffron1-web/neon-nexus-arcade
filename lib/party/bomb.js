'use strict';
/** Word Bomb: type a word with the bomb's letters in it before it goes off. Nobody is ever sent how long is left. */
const { WORDS, PROMPTS } = require('./bomb-words');
const HEARTS = 3, MAX_HEARTS = 5, INTRO = 4500, BANG = 3000, OVER = 3000, TURN_MIN = 5000, SPREAD = 8000;
const BONUS = 'abcdefghilmnoprstu'; // A to Z without the rare ones: use them all for a heart

// The word list stays packed: one 0.56 MB string and about 2,750 slices of it, roughly 1.3 MB in memory.
// A look-up finds the right slice by halving, then unpacks its 64 words (see src/build-words.js).
const blocks = WORDS.match(/A[a-z]+[^A]*/g);
function isWord(w) {
  const key = 'A' + w + 'Z'; // Z sorts after the capitals that follow a slice's first word
  let lo = 0, hi = blocks.length - 1, cur = '';
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (blocks[mid] <= key) lo = mid; else hi = mid - 1; }
  for (const [, n, rest] of blocks[lo].matchAll(/([A-Z])([a-z]+)/g)) { cur = cur.slice(0, n.charCodeAt(0) - 65) + rest; if (cur === w) return true; }
  return false;
}
const letters = v => typeof v === 'string' ? v.slice(0, 60).normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').slice(0, 30) : '';
const alive = g => g.order.filter(id => g.hearts[id] > 0);
const after = (g, id) => { const n = g.order.length, i = g.order.indexOf(id); for (let k = 1; k <= n; k++) { const x = g.order[(i + k) % n]; if (g.hearts[x] > 0) return x; } return null; };

// easy letters for the first two times round the circle, then a mix that gets harder
function newPrompt(ctx, g) {
  const lap = g.turns / g.order.length, tier = lap < 2 ? 0 : lap < 5 ? ctx.rand(2) : lap < 9 ? 1 : 1 + ctx.rand(2);
  do g.prompt = PROMPTS[tier][ctx.rand(PROMPTS[tier].length)]; while (g.seen.has(g.prompt));
  g.seen.add(g.prompt); if (g.seen.size > 200) g.seen.clear();
}
// a new bomb: 20 to 28 seconds at first, down to 9 to 17
function light(ctx, g) {
  const shortest = Math.max(9000, 20000 - g.bangs * 1000 - g.turns * 100);
  g.phase = 'play'; g.bang = null; g.lit = Date.now(); g.longest = shortest + SPREAD; g.burnt = false;
  newPrompt(ctx, g);
  g.fuse = ctx.after(shortest + ctx.rand(SPREAD), () => { g.burnt = true; if (g.fair) bang(ctx, g); });
  give(ctx, g, g.turn);
}
// the fuse carries on when the bomb is passed, but everyone gets at least 5 seconds with it
function give(ctx, g, id) {
  g.turn = id; g.turns++; g.typed = ''; g.fair = false;
  ctx.cancel(g.least);
  g.least = ctx.after(TURN_MIN + ctx.rand(1500), () => { g.fair = true; if (g.burnt) bang(ctx, g); });
  ctx.update();
}
function bang(ctx, g) {
  ctx.cancel(g.fuse); ctx.cancel(g.least);
  const id = g.turn, left = --g.hearts[id];
  g.bangs++; g.phase = 'bang'; g.bang = { id, left }; g.last = null; g.typed = '';
  if (!left) g.out.unshift(id);
  ctx.after(BANG, () => { if (g.phase !== 'bang') return; if (alive(g).length < 2) return over(ctx, g); g.turn = after(g, id); light(ctx, g); });
  ctx.update();
}
function over(ctx, g) {
  if (g.phase === 'over') return;
  ctx.cancel(g.fuse); ctx.cancel(g.least);
  g.phase = 'over'; g.turn = alive(g)[0] || null; g.last = null; g.typed = '';
  ctx.after(OVER, () => ctx.end([alive(g), ...g.out.map(id => [id])].filter(x => x.length), g.long ? `Longest word: ${g.long.word}, by ${g.long.name}.` : 'Nobody found a word.'));
  ctx.update();
}
function answer(ctx, g, id, w) {
  if (!w) return;
  const why = !w.includes(g.prompt) ? `No ${g.prompt.toUpperCase()} in it` : g.used.has(w) ? 'Already used' : !isWord(w) ? 'Not in the word list' : '';
  g.typed = ctx.clean(w, 30);
  if (why) return ctx.event('bad', { id, w: g.typed, why });
  g.used.add(w);
  if (!g.long || w.length > g.long.word.length) g.long = { word: g.typed, name: ctx.players.find(p => p.id === id).name };
  let bonus = false; g.letters[id] = [...BONUS].filter(c => g.letters[id].includes(c) || w.includes(c)).join('');
  if (g.letters[id] === BONUS) { g.letters[id] = ''; bonus = g.hearts[id] < MAX_HEARTS; if (bonus) g.hearts[id]++; }
  g.last = { id, w: g.typed, prompt: g.prompt, bonus };
  newPrompt(ctx, g); give(ctx, g, after(g, id));
}

module.exports = {
  id: 'bomb', name: 'Word Bomb', min: 2, max: 8, isWord,
  start(ctx) {
    const order = ctx.players.map(p => p.id), each = v => Object.fromEntries(order.map(id => [id, v]));
    const g = { order, phase: 'intro', turn: order[ctx.rand(order.length)], turns: 0, bangs: 0, hearts: each(HEARTS), letters: each(''), used: new Set(), seen: new Set(), out: [], prompt: '', typed: '', last: null, bang: null, long: null };
    ctx.after(INTRO, () => { if (g.phase === 'intro') light(ctx, g); });
    return g;
  },
  // `lit` is how long this bomb has burned and `longest` the most it could have: when it really goes off stays here
  view: (ctx, g) => ({ phase: g.phase, order: g.order.filter(id => ctx.players.some(p => p.id === id)), turn: g.turn, turns: g.turns, next: g.phase === 'over' ? null : after(g, g.turn), prompt: g.phase === 'play' ? g.prompt : '', typed: g.typed, hearts: g.hearts, letters: g.letters, last: g.last, bang: g.bang, lit: g.phase === 'play' ? Date.now() - g.lit : 0, longest: g.longest || 0 }),
  // d.t: 'type' is what's in their box so far, 'word' is an answer
  act(ctx, g, id, d) {
    if (g.phase !== 'play' || g.turn !== id) return;
    const w = letters(d.w);
    if (d.t === 'word') answer(ctx, g, id, w);
    else if (d.t === 'type') { g.typed = ctx.clean(w, 30); ctx.event('type', { id, w: g.typed }, { except: id }); }
  },
  leave(ctx, g, id) {
    const next = after(g, id);
    g.hearts[id] = 0; g.out = g.out.filter(x => x !== id);
    if (g.phase === 'over') return;
    if (alive(g).length < 2) return over(ctx, g);
    if (g.turn !== id) return;
    if (g.phase === 'play') give(ctx, g, next); else if (g.phase === 'intro') g.turn = next;
  }
};
