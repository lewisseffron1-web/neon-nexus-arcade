'use strict';
/** Colour Clash: match the top card by colour or number and empty your hand first. Three hands, points by place. */
const HANDS = 3, DEAL_FIRST = 7000, DEAL = 3000, TURN = 20000, AUTO = 900, HAND_MS = 360000, WON = 1800, SCORE = 7000;
const GRACE = 1200, CATCH = 6000; // after going down to one card: nobody can catch you yet, then they can until this
const PTS = [6, 4, 3, 2, 1, 0];
const ANY = 4; // the "colour" of a rainbow card

function deck() {
  const all = [];
  for (let c = 0; c < 4; c++) for (const v of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'skip', 'back', 'two']) for (let k = v === 0 ? 1 : 2; k; k--) all.push([c, v]);
  all.push(...Array(4).fill([ANY, 'pick']), ...Array(2).fill([ANY, 'swap']));
  return all.map(([c, v], id) => ({ id, c, v }));
}
const top = g => g.pile[g.pile.length - 1];
const fits = (g, card) => g.stack ? card.v === 'two' : card.c === ANY || card.c === g.colour || card.v === top(g).v;
const playable = (g, id) => g.phase !== 'play' || g.turn !== id ? [] : g.hands[id].filter(c => (g.drew == null || c.id === g.drew) && fits(g, c));
const after = (g, steps) => { const n = g.order.length; return g.order[(g.order.indexOf(g.turn) + g.dir * steps + 2 * n) % n]; };
const note = (g, last) => { g.last = { ...last, n: (g.last ? g.last.n : 0) + 1 }; };

function refill(ctx, g) {
  if (g.draw.length || g.pile.length < 2) return;
  const t = g.pile.pop();
  g.draw = ctx.shuffle(g.pile); g.pile = [t];
}
// gives up to n cards; fewer when every card is already in someone's hand
function take(ctx, g, id, n) {
  let got = 0;
  for (; got < n; got++) { refill(ctx, g); if (!g.draw.length) break; g.hands[id].push(g.draw.pop()); }
  refill(ctx, g);
  if (got) { safe(ctx, g, id); g.said[id] = false; }
  return got;
}
function safe(ctx, g, id) { const r = g.risk[id]; if (r) { r.timers.forEach(ctx.cancel); delete g.risk[id]; } }
function downToOne(ctx, g, id) {
  safe(ctx, g, id);
  if (g.auto[id]) { g.said[id] = true; return; }
  const r = g.risk[id] = { open: false, until: Date.now() + CATCH };
  r.timers = [ctx.after(GRACE, () => { r.open = true; ctx.update(); }), ctx.after(CATCH, () => { delete g.risk[id]; ctx.update(); })];
}

function deal(ctx, g) {
  g.hand++; g.phase = 'deal'; g.dir = 1; g.stack = 0; g.drew = null; g.turn = null; g.stuck = 0; g.table = null; g.risk = {}; g.said = {};
  g.draw = ctx.shuffle(deck());
  g.hands = Object.fromEntries(g.order.map(id => [id, g.draw.splice(-7)]));
  const i = g.draw.findIndex(c => typeof c.v === 'number'); // always start on a plain number
  g.pile = g.draw.splice(i, 1); g.colour = g.pile[0].c;
  note(g, { t: 'deal' });
  ctx.after(g.hand === 1 ? DEAL_FIRST : DEAL, () => {
    g.phase = 'play'; g.handUntil = Date.now() + HAND_MS;
    g.handTimer = ctx.after(HAND_MS, () => over(ctx, g, 'time'));
    turn(ctx, g, g.order[(g.first + g.hand) % g.order.length]);
  });
  ctx.update();
}
function turn(ctx, g, id) {
  ctx.cancel(g.timer);
  g.turn = id; g.drew = null; g.turnNo++;
  g.wait = g.auto[id] ? AUTO : TURN; g.until = Date.now() + g.wait;
  g.timer = ctx.after(g.wait, () => timeUp(ctx, g));
  ctx.update();
}
function timeUp(ctx, g) {
  const id = g.turn;
  if (g.auto[id]) return autoplay(ctx, g, id);
  if (g.drew != null) { note(g, { t: 'keep', by: id }); return turn(ctx, g, after(g, 1)); }
  if (++g.missed[id] >= 2) g.auto[id] = true;
  draw(ctx, g, id, true);
}
function autoplay(ctx, g, id) {
  if (!playable(g, id).length) { draw(ctx, g, id); if (g.phase !== 'play' || g.turn !== id || g.drew == null) return; }
  const card = playable(g, id).sort((a, b) => a.c - b.c)[0]; // keeps rainbow cards for last
  const many = c => g.hands[id].filter(x => x.c === c).length;
  play(ctx, g, id, card, [0, 1, 2, 3].sort((a, b) => many(b) - many(a))[0], g.order.filter(x => x !== id).sort((a, b) => g.hands[a].length - g.hands[b].length)[0]);
}
function draw(ctx, g, id, pass) {
  if (g.stack) { const n = take(ctx, g, id, g.stack); g.stack = 0; note(g, { t: 'took', by: id, n, late: pass }); return turn(ctx, g, after(g, 1)); }
  if (!take(ctx, g, id, 1)) { // no cards left anywhere: if everybody passes, the hand is over
    note(g, { t: 'none', by: id });
    return ++g.stuck >= g.order.length ? over(ctx, g, 'stuck') : turn(ctx, g, after(g, 1));
  }
  g.stuck = 0;
  note(g, { t: 'draw', by: id, late: pass });
  const card = g.hands[id][g.hands[id].length - 1];
  if (pass || !fits(g, card)) return turn(ctx, g, after(g, 1));
  g.drew = card.id; ctx.update();
}
function play(ctx, g, id, card, colour, target) {
  g.hands[id] = g.hands[id].filter(c => c !== card);
  g.pile.push(card); g.stuck = 0; g.drew = null; g.colour = card.c === ANY ? colour : card.c;
  const last = { t: 'play', by: id, card, colour: g.colour };
  if (!g.hands[id].length) { note(g, last); return over(ctx, g, 'out'); }
  let steps = 1;
  if (card.v === 'skip' || (card.v === 'back' && g.order.length === 2)) { steps = 2; last.to = after(g, 1); }
  else if (card.v === 'back') g.dir = -g.dir;
  else if (card.v === 'two') { g.stack += 2; last.to = after(g, 1); last.stack = g.stack; }
  else if (card.v === 'swap') {
    [g.hands[id], g.hands[target]] = [g.hands[target], g.hands[id]]; last.to = target;
    for (const x of [id, target]) { safe(ctx, g, x); g.said[x] = false; }
  }
  if (g.hands[id].length === 1) downToOne(ctx, g, id);
  note(g, last);
  turn(ctx, g, after(g, steps));
}
function over(ctx, g, why) {
  ctx.cancel(g.timer); ctx.cancel(g.handTimer);
  for (const id of g.order) safe(ctx, g, id);
  g.phase = 'won'; g.why = why; g.turn = null; g.stack = 0; g.drew = null;
  const left = id => g.hands[id].length;
  g.table = [...g.order].sort((a, b) => left(a) - left(b)).map(id => {
    const place = g.order.filter(x => left(x) < left(id)).length;
    g.score[id] += PTS[place]; g.left[id] += left(id);
    return { id, place: place + 1, left: left(id), pts: PTS[place] };
  });
  ctx.after(WON, () => {
    g.phase = 'score'; g.until = Date.now() + SCORE;
    ctx.after(SCORE, () => done(g) ? finish(ctx, g) : deal(ctx, g));
    ctx.update();
  });
  ctx.update();
}
// with two players the third hand is skipped when it can't change who wins
const done = g => g.hand >= HANDS || (g.order.length === 2 && Math.abs(g.score[g.order[0]] - g.score[g.order[1]]) > (PTS[0] - PTS[1]) * (HANDS - g.hand));
function finish(ctx, g) {
  const rank = id => g.score[id] * 1000 - g.left[id]; // level on points: fewest cards left over wins
  const ranks = [...new Set(g.order.map(rank))].sort((a, b) => b - a);
  ctx.end(ranks.map(r => g.order.filter(id => rank(id) === r)), `${g.hand} hands of Colour Clash.`);
}

module.exports = {
  id: 'shed', name: 'Colour Clash', min: 2, max: 6, deck,
  start(ctx) {
    const order = ctx.players.map(p => p.id), zero = () => Object.fromEntries(order.map(id => [id, 0]));
    const g = { order, hand: 0, turnNo: 0, first: ctx.rand(order.length), score: zero(), left: zero(), missed: zero(), auto: {} };
    deal(ctx, g);
    return g;
  },
  view(ctx, g, id) {
    const now = Date.now(), ms = t => Math.max(0, t - now), mine = id && g.hands[id];
    return {
      phase: g.phase, hand: g.hand, hands: HANDS, final: g.phase === 'score' && done(g), why: g.why,
      turn: g.turn, turnNo: g.turnNo, ms: g.phase === 'play' || g.phase === 'score' ? ms(g.until) : 0, wait: g.phase === 'score' ? SCORE : g.wait, handMs: g.phase === 'play' ? ms(g.handUntil) : null,
      dir: g.dir, colour: g.colour, stack: g.stack, deck: g.draw.length, pile: g.pile.slice(-4), last: g.last, table: g.table, score: g.score,
      seats: g.order.map(x => ({ id: x, n: g.hands[x].length, auto: !!g.auto[x], said: !!g.said[x], risk: g.risk[x] ? { open: g.risk[x].open, ms: ms(g.risk[x].until) } : null })),
      mine: mine || null, can: mine ? playable(g, id).map(c => c.id) : [], drew: mine && g.turn === id ? g.drew : null
    };
  },
  act(ctx, g, id, d) {
    if (!g.hands[id]) return;
    g.missed[id] = 0;
    if (g.auto[id]) { g.auto[id] = false; if (g.turn === id) turn(ctx, g, id); else ctx.update(); }
    if (g.phase !== 'play') return;
    const mine = g.turn === id;
    if (d.t === 'say' && g.risk[id]) { safe(ctx, g, id); g.said[id] = true; note(g, { t: 'said', by: id }); ctx.update(); }
    else if (d.t === 'catch' && d.who !== id && g.order.includes(d.who) && g.risk[d.who] && g.risk[d.who].open) { note(g, { t: 'caught', by: id, to: d.who, n: take(ctx, g, d.who, 2) }); safe(ctx, g, d.who); ctx.update(); }
    else if (d.t === 'draw' && mine && g.drew == null) draw(ctx, g, id);
    else if (d.t === 'pass' && mine && g.drew != null) { note(g, { t: 'keep', by: id }); turn(ctx, g, after(g, 1)); }
    else if (d.t === 'play') {
      const card = playable(g, id).find(c => c.id === d.card);
      if (!card || (card.c === ANY && ![0, 1, 2, 3].includes(d.colour))) return;
      if (card.v === 'swap' && g.hands[id].length > 1 && (d.who === id || !g.order.includes(d.who))) return;
      play(ctx, g, id, card, d.colour, d.who);
    }
  },
  leave(ctx, g, id) {
    const i = g.order.indexOf(id), wasTurn = g.phase === 'play' && g.turn === id;
    safe(ctx, g, id);
    g.pile.unshift(...g.hands[id]); delete g.hands[id]; // their cards go under the pile
    g.order = g.order.filter(x => x !== id);
    if (g.table) g.table = g.table.filter(r => r.id !== id);
    const n = g.order.length;
    if (wasTurn) turn(ctx, g, g.order[(g.dir > 0 ? i : i - 1 + n) % n]); else ctx.update();
  }
};
