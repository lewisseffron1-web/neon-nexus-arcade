'use strict';
/** Quick-fire: ten tiny challenges. Each browser times itself, so lag doesn't decide who wins. */
const ROUNDS = 10, INTRO = 2600, SHOW = 3200;
// better: which way is better. fail: what you get for a wrong answer or no answer.
const KINDS = {
  green: { limit: 9000, better: 'low', make: ctx => ({ wait: 1200 + ctx.rand(3500) }) },
  mash: { limit: 7000, better: 'high', make: () => ({ for: 4000 }) },
  stop: { limit: 11000, better: 'low', make: ctx => ({ target: 3000 + ctx.rand(5) * 1000 }) },
  odd: { limit: 9000, better: 'low', make: ctx => ({ size: 5, at: ctx.rand(25), hue: ctx.rand(360) }) },
  count: { limit: 9000, better: 'low', make: ctx => { const n = 6 + ctx.rand(9); return { dots: Array.from({ length: n }, () => [5 + ctx.rand(90), 8 + ctx.rand(84)]), choices: ctx.shuffle([n, n + 1, n - 1, n + 2]), answer: n }; } },
  sum: { limit: 9000, better: 'low', make: ctx => { const a = 6 + ctx.rand(30), b = 4 + ctx.rand(20), n = a + b; return { text: `${a} + ${b}`, choices: ctx.shuffle([n, n + 10, n - 1, n + 2]), answer: n }; } },
  ink: { limit: 9000, better: 'low', make: ctx => { const c = ['Red', 'Blue', 'Green', 'Yellow'], word = ctx.rand(4), ink = (word + 1 + ctx.rand(3)) % 4; return { word: c[word], ink: c[ink], choices: ctx.shuffle(c), answer: c[ink] }; } }
};
const PTS = [5, 4, 3, 2, 1, 1, 1, 1];

function next(ctx, g) {
  if (g.round >= ROUNDS) {
    const by = [...new Set(Object.values(g.score))].sort((a, b) => b - a);
    return ctx.end(by.map(s => ctx.players.filter(p => g.score[p.id] === s).map(p => p.id)).filter(x => x.length), 'Ten rounds, no breaks.');
  }
  g.round++; g.kind = g.order[g.round - 1]; g.data = KINDS[g.kind].make(ctx); g.got = {}; g.table = null; g.phase = 'intro';
  ctx.after(INTRO, () => { g.phase = 'go'; g.until = Date.now() + KINDS[g.kind].limit; g.timer = ctx.after(KINDS[g.kind].limit, () => score(ctx, g)); ctx.update(); });
  ctx.update();
}
function score(ctx, g) {
  if (g.phase !== 'go') return;
  ctx.cancel(g.timer); g.phase = 'show';
  const dir = KINDS[g.kind].better === 'low' ? 1 : -1;
  const done = ctx.players.filter(p => g.got[p.id] != null).sort((a, b) => dir * (g.got[a.id] - g.got[b.id]));
  g.table = ctx.players.map(p => { const i = done.findIndex(d => g.got[d.id] === g.got[p.id]); const pts = g.got[p.id] == null ? 0 : PTS[i]; g.score[p.id] += pts; return { id: p.id, value: g.got[p.id] ?? null, pts }; }).sort((a, b) => b.pts - a.pts);
  ctx.after(SHOW, () => next(ctx, g));
  ctx.update();
}
module.exports = {
  id: 'quickfire', name: 'Quick-fire', min: 2, max: 8,
  start(ctx) {
    const kinds = Object.keys(KINDS);
    const g = { round: 0, score: Object.fromEntries(ctx.players.map(p => [p.id, 0])), order: [...ctx.shuffle(kinds), ...ctx.shuffle(kinds)].slice(0, ROUNDS) };
    next(ctx, g);
    return g;
  },
  view: (ctx, g) => ({ round: g.round, rounds: ROUNDS, kind: g.kind, data: g.data, phase: g.phase, ms: g.phase === 'go' ? Math.max(0, g.until - Date.now()) : 0, done: Object.keys(g.got), table: g.table, score: g.score }),
  // d.value: milliseconds or a count; d.fail: wrong answer or too early
  act(ctx, g, id, d) {
    if (g.phase !== 'go' || id in g.got) return;
    const v = Number(d.value), k = g.kind;
    const ok = !d.fail && Number.isFinite(v) && v >= (k === 'green' ? 80 : 0) && v <= (k === 'mash' ? 120 : KINDS[k].limit); // nobody reacts in under 80ms or taps 30 times a second
    g.got[id] = ok ? Math.round(v) : null;
    if (ctx.players.every(p => p.id in g.got)) score(ctx, g); else ctx.update();
  },
  leave(ctx, g) { if (g.phase === 'go' && ctx.players.every(p => p.id in g.got)) score(ctx, g); }
};
