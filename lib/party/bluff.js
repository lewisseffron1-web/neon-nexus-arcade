'use strict';
/** Bluff Master: a strange fact with a gap. Everyone writes a lie, then tries to spot the truth among them. */
const QUESTIONS = require('./bluff-questions');
const WRITE = 45000, PICK = 30000, LIE = 2200, FOOLED = 4500, TRUTH = 5000, SUM = 9000;

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
// comparing answers: no capitals, accents, punctuation or "a/an/the", plurals the same as singles, "three" the same as "3"
const words = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/&/g, ' and ').split(/[^\p{L}\p{N}]+/u)
  .filter(w => w && !['a', 'an', 'the'].includes(w)).map(w => NUMBERS.includes(w) ? String(NUMBERS.indexOf(w)) : w.length > 3 ? w.replace(/s$/, '') : w);
const key = t => words(t).join(' ');
function typos(a, b) { // how many letters apart
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce((out, _, j) => { out.push(j ? Math.min(row[j] + 1, out[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i); return out; }, []);
  return row[b.length];
}
function tooClose(text, item) {
  const t = key(text), answer = key(item.a);
  if (t.length > 2 && ` ${answer} `.includes(` ${t} `)) return true; // a piece of the answer
  return [item.a, ...item.alt].some(x => {
    const k = key(x);
    return k === t || (k.length > 2 && ` ${t} `.includes(` ${k} `)) || (k.length > 4 && !/\d/.test(k) && typos(k, t) <= (k.length > 7 ? 2 : 1));
  });
}
// everything is shown in capitals, so the way someone types doesn't give them away
function tidy(text, q) {
  const s = text.replace(/^["“”'.\s]+|["“”.\s]+$/g, '');
  return (/\b(a|an|the) “?____/i.test(q) ? s.replace(/^(a|an|the) /i, '') : s).toUpperCase();
}

const everyone = (ctx, o) => ctx.players.every(p => p.id in o);
function phase(ctx, g, name, ms, next) {
  ctx.cancel(g.timer);
  g.phase = name; g.until = ctx.now() + ms;
  g.timer = ctx.after(ms, next);
  ctx.update();
}
function next(ctx, g) {
  if (g.item) { const w = gains(ctx, g); for (const id in w) g.score[id] += w[id].points; }
  if (g.round >= g.rounds) {
    const by = [...new Set(ctx.players.map(p => g.score[p.id]))].sort((a, b) => b - a);
    return ctx.end(by.map(s => ctx.players.filter(p => g.score[p.id] === s).map(p => p.id)), 'And every one of those facts was true.');
  }
  g.item = g.items[g.round++]; g.lies = {}; g.picks = {}; g.likes = {}; g.options = g.order = null; g.shown = 0;
  phase(ctx, g, 'write', WRITE, () => pick(ctx, g));
}
function pick(ctx, g) {
  const { q, a, lies } = g.item, found = new Map(); // the same lie twice is one answer with two writers
  for (const [id, text] of Object.entries(g.lies)) { const k = key(text); if (found.has(k)) found.get(k).by.push(id); else found.set(k, { text: tidy(text, q), by: [id] }); }
  for (const text of ctx.shuffle(lies)) if (found.size < Math.max(3, ctx.players.length) && !found.has(key(text))) found.set(key(text), { text: tidy(text, q), by: [], house: true });
  g.options = ctx.shuffle([...found.values(), { text: tidy(a, q), by: [], truth: true }]);
  phase(ctx, g, 'pick', PICK, () => reveal(ctx, g));
}
const pickers = (g, i) => Object.keys(g.picks).filter(id => g.picks[id] === i);
// the lies nobody believed first, then the best ones, and the truth last
function reveal(ctx, g) {
  g.order = g.options.map((o, i) => i).sort((a, b) => !!g.options[a].truth - !!g.options[b].truth || pickers(g, a).length - pickers(g, b).length);
  const step = () => {
    if (g.shown >= g.order.length) return phase(ctx, g, 'sum', SUM, () => next(ctx, g));
    const i = g.order[g.shown++];
    phase(ctx, g, 'reveal', g.options[i].truth ? TRUTH : pickers(g, i).length ? FOOLED : LIE, step);
  };
  step();
}
function gains(ctx, g) {
  const x = g.round === g.rounds ? 2 : 1, w = Object.fromEntries(ctx.players.map(p => [p.id, { truth: false, fooled: 0, likes: 0, points: 0 }]));
  for (const [id, i] of Object.entries(g.picks)) { if (g.options[i].truth && w[id]) w[id].truth = true; for (const b of g.options[i].by) if (w[b]) w[b].fooled++; }
  for (const i of Object.values(g.likes)) for (const b of g.options[i].by) if (w[b]) w[b].likes++;
  for (const r of Object.values(w)) r.points = x * ((r.truth ? 3 : 0) + 2 * r.fooled + r.likes);
  return w;
}
const no = (ctx, id, text) => ctx.event('no', text, { only: id });

module.exports = {
  id: 'bluff', name: 'Bluff Master', min: 3, max: 8,
  tooClose,
  start(ctx) {
    const rounds = ctx.players.length >= 7 ? 5 : 7;
    const g = { round: 0, rounds, items: ctx.shuffle(QUESTIONS).slice(0, rounds), score: Object.fromEntries(ctx.players.map(p => [p.id, 0])) };
    next(ctx, g);
    return g;
  },
  view(ctx, g, id) {
    const o = g.options, mine = v => id && id in v ? v[id] : null;
    return {
      round: g.round, rounds: g.rounds, phase: g.phase, ms: Math.max(0, g.until - ctx.now()), q: g.item.q, score: g.score,
      done: Object.keys(g.phase === 'write' ? g.lies : g.picks), lie: mine(g.lies), pick: mine(g.picks), like: mine(g.likes),
      options: o && o.map(x => x.text), own: o && id ? o.findIndex(x => x.by.includes(id)) : -1,
      shown: o && g.order && g.shown ? g.order.slice(0, g.shown).map(i => ({ i, text: o[i].text, by: o[i].by, house: !!o[i].house, truth: !!o[i].truth, picks: pickers(g, i), likes: Object.values(g.likes).filter(x => x === i).length })) : [],
      gains: g.phase === 'sum' ? gains(ctx, g) : null
    };
  },
  act(ctx, g, id, d) {
    if (d.t === 'lie' && g.phase === 'write' && !(id in g.lies)) {
      const text = ctx.clean(typeof d.text === 'string' ? d.text : '', 40);
      if (!key(text)) return no(ctx, id, 'Write something first.');
      if (text.includes('**')) return no(ctx, id, 'That has a blocked word in it. Try another.');
      if (tooClose(text, g.item)) return no(ctx, id, 'Too close to the truth. Try another.');
      g.lies[id] = text;
      return everyone(ctx, g.lies) ? pick(ctx, g) : ctx.update();
    }
    const i = d.i;
    if (!g.options || !Number.isInteger(i) || !g.options[i] || g.options[i].by.includes(id)) return;
    if (d.t === 'pick' && g.phase === 'pick') {
      g.picks[id] = i;
      return everyone(ctx, g.picks) ? reveal(ctx, g) : ctx.update();
    }
    if (d.t === 'like' && (g.phase === 'reveal' || g.phase === 'sum') && !g.options[i].truth && g.order.slice(0, g.shown).includes(i)) {
      g.likes[id] = i;
      ctx.update();
    }
  },
  // Keeps the true answer out of the party chat. Once the answers are on screen, players can say any of them:
  // stopping only the true one would tell them which it is.
  chat(ctx, g, id, text) {
    const secret = id ? g.phase === 'write' : g.phase !== 'sum' && !g.options?.some((o, i) => o.truth && g.order?.slice(0, g.shown).includes(i));
    if (!secret || !` ${key(text)} `.includes(` ${key(g.item.a)} `)) return false;
    if (id) no(ctx, id, 'Too close to the truth, so it wasn’t sent.'); // an event for null would go to everyone
    return true;
  },
  leave(ctx, g, id) {
    if (g.phase === 'write') delete g.lies[id];
    if (g.phase === 'write' && everyone(ctx, g.lies)) return pick(ctx, g);
    if (g.phase === 'pick') { delete g.picks[id]; if (everyone(ctx, g.picks)) reveal(ctx, g); }
  }
};
