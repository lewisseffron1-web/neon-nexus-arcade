'use strict';
/**
 * Box Claim (dots and boxes). The board is one flat list, W = 2w+1 wide: a line sits where column + row is odd,
 * a box where both are odd, a dot where both are even. Each entry is the seat that owns it, or -1.
 */
const SIZE = { 2: [5, 5], 3: [6, 5], 4: [6, 6] };
const TURN = 20000, AWAY = 5000, END = 2600; // someone who let a turn run out gets short turns until they're back

const isLine = (g, i) => Number.isInteger(i) && i >= 0 && i < g.at.length && (i % g.W + Math.floor(i / g.W)) % 2 === 1;
const boxesBy = (g, i) => { const x = i % g.W, y = Math.floor(i / g.W); return (y % 2 ? [x > 0 && i - 1, x < g.W - 1 && i + 1] : [y > 0 && i - g.W, y < g.H - 1 && i + g.W]).filter(b => b !== false); };
const sides = (g, b) => [b - 1, b + 1, b - g.W, b + g.W].filter(i => g.at[i] >= 0).length;
const count = (g, s) => g.at.filter((o, i) => o === s && i % g.W % 2 && Math.floor(i / g.W) % 2).length;

function begin(ctx, g) {
  if (g.timer) ctx.cancel(g.timer);
  g.limit = g.away.has(g.turn) ? AWAY : TURN; g.until = Date.now() + g.limit;
  g.timer = ctx.after(g.limit, () => {
    g.away.add(g.turn);
    const open = g.at.map((o, i) => i).filter(i => isLine(g, i) && g.at[i] < 0), safe = open.filter(i => boxesBy(g, i).every(b => sides(g, b) !== 2));
    const from = safe.length ? safe : open;
    draw(ctx, g, from[ctx.rand(from.length)], true);
  });
}
function draw(ctx, g, i, auto) {
  g.at[i] = g.turn; g.last = i; g.auto = !!auto; g.moves++;
  const won = boxesBy(g, i).filter(b => sides(g, b) === 4);
  for (const b of won) g.at[b] = g.turn;
  g.run = won.length ? g.run + won.length : 0;
  if (g.at.every((o, i) => o >= 0 || !isLine(g, i))) {
    ctx.cancel(g.timer); g.phase = 'end';
    ctx.after(END, () => finish(ctx, g));
  } else { if (!won.length) pass(g); begin(ctx, g); }
  ctx.update();
}
function pass(g) { g.run = 0; do g.turn = (g.turn + 1) % g.seats.length; while (g.seats[g.turn].gone); }
function finish(ctx, g) {
  const n = Object.fromEntries(ctx.players.map(p => [p.id, count(g, g.seats.findIndex(s => s.id === p.id))]));
  const by = [...new Set(Object.values(n))].sort((a, b) => b - a);
  ctx.end(by.map(k => ctx.players.filter(p => n[p.id] === k).map(p => p.id)), `${by[0]} boxes was the best score.`);
}

module.exports = {
  id: 'boxes', name: 'Box Claim', min: 2, max: 4,
  start(ctx) {
    const [w, h] = SIZE[ctx.players.length], W = w * 2 + 1, H = h * 2 + 1;
    const g = { w, h, W, H, at: Array(W * H).fill(-1), seats: ctx.shuffle(ctx.players).map(p => ({ ...p, gone: false })), turn: 0, last: -1, run: 0, moves: 0, auto: false, phase: 'play', away: new Set() };
    begin(ctx, g); ctx.update();
    return g;
  },
  view: (ctx, g) => ({ w: g.w, h: g.h, at: g.at, seats: g.seats, score: g.seats.map((s, i) => count(g, i)), turn: g.turn, last: g.last, run: g.run, moves: g.moves, auto: g.auto, phase: g.phase, limit: g.limit, ms: g.phase === 'play' ? Math.max(0, g.until - Date.now()) : 0 }),
  // d.line: where on the board
  act(ctx, g, id, d) {
    if (g.phase !== 'play' || g.seats[g.turn].id !== id || !isLine(g, d.line) || g.at[d.line] >= 0) return;
    g.away.delete(g.turn);
    draw(ctx, g, d.line);
  },
  leave(ctx, g, id) {
    const i = g.seats.findIndex(s => s.id === id);
    if (i < 0) return;
    g.seats[i].gone = true; // their boxes stay on the board
    if (g.phase === 'play' && g.turn === i) { pass(g); begin(ctx, g); }
  }
};
