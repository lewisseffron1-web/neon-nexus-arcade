'use strict';
// Rules of the three solo arcade games (src/games/solo-*.js), run without a browser: only their plain functions are used.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
// everything above the first DOM-using line of each file is plain functions
const load = (f, upTo) => { const c = vm.createContext({ Math }); const src = fs.readFileSync(path.join(__dirname, '../src/games', f), 'utf8'); assert.ok(src.includes(upTo)); vm.runInContext(src.split(upTo)[0] + ';globalThis.K = { bricksPoints: typeof bricksPoints === "undefined" ? 0 : bricksPoints, LEVELS: typeof BRICK_LEVELS === "undefined" ? 0 : BRICK_LEVELS };', c); return c; };
const seed = a => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };

test('mines: right count, right numbers, first square always opens an area', () => {
  const m = load('solo-mines.js', 'Object.keys(MINE_SIZES)');
  for (const [w, h, n] of [[9, 9, 10], [16, 16, 40], [30, 16, 99], [16, 30, 99]]) for (let s = 0; s < 40; s++) {
    const first = [0, w - 1, w * h - 1, Math.floor(w * h / 2)][s % 4], g = m.minesLay(w, h, n, first, seed(s + 1));
    assert.equal(g.filter(v => v < 0).length, n);
    assert.equal(g[first], 0);
    g.forEach((v, i) => { if (v >= 0) assert.equal(v, m.minesAround(i, w, h).filter(j => g[j] < 0).length); });
    const open = m.minesFlood(g, w, h, first, () => false);
    assert.ok(open.length >= 4 && open.every(i => g[i] >= 0), 'never opens a mine');
    for (const i of open) if (g[i] === 0) assert.ok(m.minesAround(i, w, h).every(j => open.includes(j)));
  }
});
test('mines: edges do not wrap, flags stay shut', () => {
  const m = load('solo-mines.js', 'Object.keys(MINE_SIZES)');
  assert.deepEqual([...m.minesAround(0, 9, 9)], [1, 9, 10]);
  assert.equal(m.minesAround(17, 9, 9).includes(18), false);
  assert.equal(m.minesFlood(Array(81).fill(0), 9, 9, 0, i => i === 40).length, 80);
});
test('stack: cut, perfect, grow back, miss', () => {
  const s = load('solo-stack.js', 'const Stack ='), base = { x: 0, z: 0, w: 130, d: 130 };
  let r = s.stackDrop(base, 'x', 30, 4);
  assert.equal(r.block.w, 100); assert.equal(r.block.x, 15); assert.equal(r.cut.w, 30); assert.equal(r.chain, 0);
  assert.equal(r.block.x + r.block.w / 2, base.x + 65); assert.equal(r.cut.x - r.cut.w / 2, 65); // the cut is at the edge of the block below
  r = s.stackDrop(r.block, 'x', 18, 0); assert.ok(r.perfect); assert.equal(r.block.w, 100); assert.equal(r.block.x, 15);
  r = s.stackDrop(r.block, 'x', 15, 2); assert.equal(r.chain, 3); assert.equal(r.block.w, 105);
  assert.equal(s.stackDrop(base, 'z', 1, 9).block.d, 130, 'never bigger than it began');
  assert.equal(s.stackDrop(base, 'z', -131, 9).block, null);
  assert.equal(s.stackSlide(0), -165); assert.equal(s.stackSlide(330), 165); assert.equal(s.stackSlide(660), -165);
});
test('bricks: levels, points and bounces', () => {
  const b = load('solo-bricks.js', 'const Bricks =');
  assert.ok(b.K.LEVELS.length >= 8);
  for (const [name, rows] of b.K.LEVELS) assert.ok(rows.split(' ').every(r => /^[roygbpwROYGBPW#.]{10}$/.test(r)), name);
  for (let n = 1; n < 60; n++) { const l = b.bricksLevel(n, seed(n)), soft = l.cells.filter(c => !c.steel).length; assert.ok(soft >= 20 && soft <= 90, `level ${n}: ${soft}`); assert.ok(Math.max(...l.cells.map(c => c.r)) < 12); }
  assert.deepEqual([1, 2, 10, 50].map(b.K.bricksPoints), [10, 20, 100, 100]);
  for (const off of [-3, -1, 0, 0.5, 1]) { const v = b.bricksAngle(off); assert.ok(v.vy < -0.4); assert.ok(Math.abs(Math.hypot(v.vx, v.vy) - 1) < 1e-9); assert.equal(Math.sign(v.vx), Math.sign(off)); }
  const hit = (x, y, vx, vy) => { const k = { x, y, vx, vy }; return [b.bricksReflect(k, 100, 100, 46, 22, 7), k.vx, k.vy]; };
  assert.deepEqual(hit(120, 128, 0.6, -0.8), [true, 0.6, 0.8]);   // from below
  assert.deepEqual(hit(95, 110, 0.6, -0.8), [true, -0.6, -0.8]);  // from the left
  assert.deepEqual(hit(120, 128, 0.6, 0.8), [false, 0.6, 0.8]);   // already leaving
  assert.equal(hit(120, 140, 0, -1)[0], false);
});
