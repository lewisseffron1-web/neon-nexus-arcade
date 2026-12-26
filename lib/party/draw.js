'use strict';
/**
 * Draw and Guess. The picture is a list of items made of whole numbers (x 0..1000, y 0..750), so every browser
 * paints the same thing. The drawer sends numbered batches of ops, which are passed straight on:
 *   [1, colour, width, x, y, ...] start a line   [2, x, y, ...] carry it on   [3, colour, x, y] fill   [4] undo   [5] clear
 * Everyone keeps count of the batches (v), so a browser that missed some knows and gets the whole picture again.
 */
const WORDS = require('./draw-words');
const play = require('../play');
const PICK = 12000, SHOW = 6500, IDLE = 30000, COLOURS = 14, WIDTHS = [6, 14, 30, 60];
const MAX_ITEMS = 2000, MAX_NUMBERS = 40000; // far more than anyone can draw in one turn
const SHARE = [100, 130, 160]; // what the drawer gets if everyone guesses it: harder words are worth more

// view() leaves the picture out of these; someone who has just connected is sent it (see view)
function update(ctx, g) { ctx.quiet = true; ctx.update(); queueMicrotask(() => { ctx.quiet = false; }); }
function phase(ctx, g, name, ms, then) {
  g.phase = name; g.total = ms; g.until = ctx.now() + ms;
  const step = ++g.step;
  ctx.after(ms, () => { if (g.step === step) then(); });
  update(ctx, g);
}
function next(ctx, g) {
  g.queue = g.queue.filter(id => ctx.players.some(p => p.id === id));
  if (!g.queue.length) return gallery(ctx, g);
  g.by = g.queue.shift(); g.name = ctx.players.find(p => p.id === g.by).name; g.turn++;
  g.pic = []; g.v = 0; g.size = 0; g.open = false; g.word = null; g.got = {}; g.earned = 0; g.why = '';
  const blocked = (play.status.words || []).filter(Boolean).map(w => w.toLowerCase()); // chat stars these out, so nobody could guess them
  g.choices = WORDS.map(list => { const free = list.filter(w => !g.used.has(w) && !blocked.some(b => w.toLowerCase().includes(b))); return free.length ? free[ctx.rand(free.length)] : list[ctx.rand(list.length)]; });
  g.choices.forEach(w => g.used.add(w));
  phase(ctx, g, 'pick', PICK, () => choose(ctx, g, ctx.rand(3)));
}
function choose(ctx, g, i) {
  g.word = g.choices[i]; g.level = i; g.shown = new Set();
  phase(ctx, g, 'draw', g.drawMs, () => reveal(ctx, g, 'Time’s up.'));
  const step = g.step, letters = ctx.shuffle([...g.word].map((c, k) => k).filter(k => /[a-z]/i.test(g.word[k])));
  const hints = Math.min(4, Math.max(1, Math.floor(letters.length / 3)));
  for (let n = 0; n < hints; n++) ctx.after(g.drawMs * (0.4 + 0.45 * n / hints), () => { if (g.step === step) { g.shown.add(letters[n]); update(ctx, g); } });
  ctx.after(IDLE, () => { if (g.step === step && !g.pic.length) reveal(ctx, g, `${g.name} didn’t draw anything.`); });
}
function reveal(ctx, g, why) {
  g.why = why;
  g.drawings.push({ word: g.word, name: g.name, pic: g.pic });
  phase(ctx, g, 'show', SHOW, () => next(ctx, g));
}
function gallery(ctx, g) {
  g.drawings = g.drawings.filter(d => d.pic.length && d.pic.at(-1)[0] !== 5);
  const done = () => {
    const by = [...new Set(ctx.players.map(p => g.score[p.id]))].sort((a, b) => b - a);
    ctx.end(by[0] ? by.map(s => ctx.players.filter(p => g.score[p.id] === s).map(p => p.id)) : [], by[0] ? `${g.right} right ${g.right === 1 ? 'guess' : 'guesses'} from ${g.turn} turns.` : 'Nobody guessed a word this time.');
  };
  if (!g.drawings.length) return done();
  phase(ctx, g, 'gallery', 6000 + 1200 * g.drawings.length, done);
}
const allGot = (ctx, g) => ctx.players.every(p => p.id === g.by || p.id in g.got);

// ---------- guesses ----------
const words = s => s.toLowerCase().normalize('NFD').replace(/['’\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
// one letter wrong, missing or extra, or two next to each other swapped
function oneOff(a, b) {
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y === x[1] + x[0]);
}
// 2: the text says the word ("is it an ice-cream?"), 1: one letter off, 0: neither
function match(text, word) {
  const t = words(text), w = words(word).join(''); let best = 0;
  for (let i = 0; i < t.length; i++) for (let j = i, s = ''; j < t.length && s.length <= w.length; j++) {
    s += t[j];
    if (s === w || s === w + 's' || s + 's' === w) return 2;
    if (w.length > 3 && oneOff(s, w)) best = 1;
  }
  return best;
}

// ---------- the picture ----------
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const points = (op, from) => op.length > from && (op.length - from) % 2 === 0 && op.every((v, i) => i < from || int(v, -50, (i - from) % 2 ? 800 : 1050));
function addOp(g, op) {
  if (!Array.isArray(op) || op.length > 1000) return false;
  const last = g.pic[g.pic.length - 1];
  if (op.length === 1 && op[0] === 4) { const gone = g.pic.pop(); if (gone) g.size -= gone.length; g.open = false; return true; }
  if (g.size + op.length > MAX_NUMBERS || g.pic.length >= MAX_ITEMS) return false;
  if (op[0] === 2) { if (!g.open || !points(op, 1)) return false; for (let i = 1; i < op.length; i++) last.push(op[i]); g.size += op.length - 1; return true; }
  const line = op[0] === 1 && int(op[1], 0, COLOURS - 1) && WIDTHS.includes(op[2]) && points(op, 3);
  const fill = op[0] === 3 && op.length === 4 && int(op[1], 0, COLOURS - 1) && int(op[2], 0, 999) && int(op[3], 0, 749);
  if (!line && !fill && !(op[0] === 5 && op.length === 1)) return false;
  g.pic.push(op.slice()); g.size += op.length; g.open = line;
  return true;
}
const sendPic = (ctx, g, id, full) => ctx.event('pic', { turn: g.turn, v: g.v, pic: g.pic, full }, { only: id });

module.exports = {
  id: 'draw', name: 'Draw and Guess', min: 3, max: 8,
  start(ctx) {
    const order = ctx.shuffle(ctx.players.map(p => p.id)), queue = order.length > 5 ? order : [...order, ...order];
    const g = { queue, turn: 0, step: 0, right: 0, drawMs: queue.length > 6 ? 65000 : 75000, used: new Set(), drawings: [], score: Object.fromEntries(order.map(id => [id, 0])) };
    next(ctx, g);
    return g;
  },
  view(ctx, g, id) {
    const v = { phase: g.phase, turn: g.turn, turns: g.turn + g.queue.length, by: g.by, name: g.name, ms: Math.max(0, g.until - ctx.now()), total: g.total, score: g.score };
    if (g.phase === 'gallery') return { ...v, drawings: g.drawings };
    v.got = g.got; v.earned = g.earned; v.v = g.v;
    if (!ctx.quiet) v.pic = g.pic;
    if (g.phase === 'pick') { if (id === g.by) v.choices = g.choices; return v; }
    if (g.phase === 'show') return { ...v, word: g.word, why: g.why, next: g.queue.find(x => ctx.players.some(p => p.id === x)) || null };
    if (id && (id === g.by || id in g.got)) v.word = g.word;
    else v.shape = [...g.word].map((c, i) => /[a-z]/i.test(c) && !g.shown.has(i) ? '_' : c).join('');
    return v;
  },
  act(ctx, g, id, d) {
    if (d.t === 'sync' && g.phase !== 'gallery') return sendPic(ctx, g, id);
    if (id !== g.by) return;
    if (d.t === 'pick' && g.phase === 'pick' && int(d.i, 0, 2)) return choose(ctx, g, d.i);
    // the last bit of a line can arrive just after time is up
    if (d.t !== 'draw' || !['draw', 'show'].includes(g.phase) || d.turn !== g.turn || !Array.isArray(d.ops) || d.ops.length > 300) return;
    if (d.n === g.v + 1) {
      const ops = d.ops.filter(op => addOp(g, op));
      g.v++;
      ctx.event('ops', { turn: g.turn, v: g.v, ops }, { except: id });
      if (ops.length < d.ops.length) sendPic(ctx, g, id, true);
    }
    if (int(d.n, 1, g.v)) ctx.event('ack', { turn: g.turn, n: d.n }, { only: id });
  },
  // the guess box sends chat too, so both follow the same rules
  chat(ctx, g, id, text) {
    const secrets = g.phase === 'draw' ? [g.word] : g.phase === 'pick' && id === g.by ? g.choices : [];
    const hit = Math.max(0, ...secrets.map(w => match(text, w)));
    if (!secrets.length) return false;
    if (id === g.by || id in g.got || !id) {
      if (hit && id) ctx.event('note', 'That would give the word away, so nobody else saw it.', { only: id });
      return hit > 0;
    }
    if (hit === 1) { ctx.event('note', `“${text}” is close!`, { only: id }); return true; }
    if (!hit) { ctx.event('guess', { id, text }); return false; }
    const pts = 50 + 10 * Math.round(10 * Math.max(0, g.until - ctx.now()) / g.total);
    const share = Math.round(SHARE[g.level] / Math.max(1, ctx.players.length - 1));
    g.got[id] = pts; g.score[id] += pts; g.right++;
    if (ctx.players.some(p => p.id === g.by)) { g.earned += share; g.score[g.by] += share; }
    if (allGot(ctx, g)) reveal(ctx, g, 'Everyone got it!'); else update(ctx, g);
    return true;
  },
  leave(ctx, g, id) {
    if (g.phase === 'pick' && id === g.by) next(ctx, g);
    else if (g.phase === 'draw' && id === g.by) reveal(ctx, g, `${g.name} left.`);
    else if (g.phase === 'draw' && allGot(ctx, g)) reveal(ctx, g, 'Everyone got it!');
  },
  match
};
