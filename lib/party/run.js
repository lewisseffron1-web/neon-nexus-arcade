'use strict';
/**
 * Runs one party game so that it can be carried on after a restart. Time and chance come from here, and
 * everything the players do is written down. Doing it all again in the same order gives the same game.
 */
const crypto = require('node:crypto');
const SPEED = Number(process.env.PARTY_SPEED) || 1; // the tests run party games faster
const LATE = 400; // ms behind before the game's clock waits for the server instead of rushing to catch up
const LIMIT = 700000; // characters of record; a round longer than that can't be carried on
const START = 1e6; // the clock's first reading: not 0, so a game can use 0 for "never"
const sha = s => crypto.createHash('sha256').update(s);
const plain = (k, v) => v instanceof Set || v instanceof Map || ArrayBuffer.isView(v) ? [...v] : v;

// saved: { players } for a new game, or what save() gave. on: { update(), event(name, data, to), end(groups, summary), changed(), clean(text, max) }
module.exports = function run(mod, saved, on) {
  const { seed = crypto.randomBytes(16).toString('hex'), log = [], at = START, check } = saved, first = JSON.stringify(saved.players);
  const timers = new Map(); // id → { id, due, every, fn }
  let ids = 0, dice = 0, clock = START, offset = 0, size = JSON.stringify(log).length, wake = null, over = false, live = false, looking = false, state, replay = !!check;
  const real = () => Date.now() - offset;
  const add = (ms, fn, every) => { timers.set(++ids, { id: ids, due: clock + ms / SPEED, every: every && ms / SPEED, fn }); return ids; };
  const rand = n => sha(seed + ':' + ++dice).digest().readUIntBE(0, 6) % n;
  const end = (groups, summary = '') => { if (over) return; stop(); if (!replay) on.end(groups, summary); };
  const ctx = {
    players: JSON.parse(first), rand,
    now: () => looking && live ? Math.max(clock, real()) : clock,
    after: (ms, fn) => add(ms, fn), every: (ms, fn) => add(ms, fn, true), cancel(t) { timers.delete(t); },
    update() { if (!replay) on.update(); },
    event(name, data, to = {}) { if (!replay) on.event(name, data, to); },
    clean: (v, max = 60) => on.clean(v, max), // for anything someone typed
    shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rand(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
    end // groups: best first, each a list of player ids that share the place, e.g. [['a'], ['b', 'c']]
  };
  // a crash inside one game ends that game, not the party or the server
  function safe(fn) { try { return fn(); } catch (e) { if (replay) throw e; console.error('party game crashed', mod.id, e); end([], 'Something went wrong, so that round doesn’t count.'); } }
  function stop() { over = true; clearTimeout(wake); timers.clear(); }
  const next = () => { let n = null; for (const t of timers.values()) if (!n || t.due < n.due) n = t; return n; };
  function advance(to) {
    for (let t; !over && (t = next()) && t.due <= to;) { clock = Math.max(clock, t.due); if (t.every) t.due += t.every; else timers.delete(t.id); safe(t.fn); }
    clock = Math.max(clock, to);
  }
  function catchUp() { const t = next(), late = t ? real() - t.due : 0; if (late > LATE) offset += late; advance(real()); }
  function tick() {
    clearTimeout(wake); const t = next(); if (over || !live || !t) return;
    wake = setTimeout(() => { catchUp(); if (!over) on.changed(); tick(); }, Math.max(0, Math.ceil(t.due - real()))); if (wake && wake.unref) wake.unref();
  }
  const DO = {
    act: (id, d) => mod.act(ctx, state, id, d),
    chat: (id, text) => mod.chat(ctx, state, id, text),
    leave(id) { ctx.players = ctx.players.filter(p => p.id !== id); if (mod.leave) mod.leave(ctx, state, id); }
  };
  function input(kind, id, d) {
    if (over || !live && kind !== 'leave') return; if (live) catchUp(); if (over) return; // people can leave while it stands still
    const line = JSON.stringify([clock, kind, id, d]); size += line.length + 1; if (size <= LIMIT) log.push(JSON.parse(line));
    const r = safe(() => DO[kind](id, d)); if (!over) on.changed(); tick(); return r;
  }
  const print = () => sha(JSON.stringify([state, ctx.players, dice, [...timers.values()]], plain)).digest('hex').slice(0, 16);

  state = mod.start(ctx);
  if (replay) {
    for (const [t, kind, id, d] of JSON.parse(JSON.stringify(log))) { advance(t); if (!over) DO[kind](id, d); }
    if (!over) advance(at);
    if (over || print() !== check) throw new Error('the game has changed'); // its rules or words, in the update
    replay = false;
  }
  return {
    ctx, get state() { return state; }, get live() { return live; },
    go() { if (over || live) return; live = true; offset = Date.now() - clock; tick(); },
    act: (id, d) => input('act', id, d), chat: (id, text) => input('chat', id, text), leave: id => input('leave', id),
    view(id) { looking = true; try { return mod.view(ctx, state, id); } finally { looking = false; } },
    get size() { return size; }, // of the record so far
    save: () => size > LIMIT ? null : { seed, players: JSON.parse(first), log, at: clock, check: print() },
    stop
  };
};
