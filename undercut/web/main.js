// Undercut: menus, controls, cameras, and the loop that ties the race, the picture, the sound and friends together.
import * as T from './three.js';
import { TRACKS, track, find, rel, wrap, clamp, lerp, smooth, heightAt, pointAt, valueAt } from './track.js';
import { CARS, TYRES, WEATHER, rescue, makeCar, onGrid, order } from './sim.js';
import { LEVELS, speeds, gripNow, assist, turnIn } from './bots.js';
import { makeWorld, U } from './world.js';
import { loadScenery } from './scenery.js';
import { CarView, loadCars, PAINTS } from './cars.js';
import { Effects, makeView } from './fx.js';
import { Race, RULES, LAPS, ROUNDS, QUALI, TEAMS, makeGrid, goodRules, goodGrid, results, rank, tally, settle, firstStage, nextStage, kindOf, COUNTDOWN } from './race.js';
import { Net } from './net.js';
import { Hud, $, el, clock, signed, colours, disc } from './hud.js';
import { Ghost } from './ghost.js';
import * as audio from './audio.js';

// ------------------------------------------------------------------ what this browser remembers
const S = { name: 'Driver ' + (Math.random() * 90 + 10 | 0), help: 2, line: true, mouse: false, trial: false, units: 'mph', quality: 'auto', volume: 60, paint: 0, team: 0, tyre: -1, cam: 0, rules: { ...RULES } };
try { const o = JSON.parse(localStorage.getItem('undercut') || '{}'); for (const k in S) if (typeof o[k] === typeof S[k]) S[k] = o[k]; S.rules = { ...RULES, ...S.rules }; if (!goodRules(S.rules)) S.rules = { ...RULES }; if (!PAINTS[S.paint]) S.paint = 0; if (![0, 1, 2].includes(S.help)) S.help = 2; } catch (e) {}
const save = () => { try { localStorage.setItem('undercut', JSON.stringify(S)); } catch (e) {} };
const thumbs = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('thumbs', thumbs); $('touch').classList.toggle('hidden', !thumbs);

// ------------------------------------------------------------------ the picture
const canvas = $('gl'); let renderer; try { renderer = new T.WebGLRenderer({ canvas, antialias: S.quality === '0', powerPreference: 'high-performance' }); } catch (e) { $('wait-t').textContent = 'This browser can’t draw 3D. Try another browser, or turn on hardware acceleration.'; throw e; }
renderer.shadowMap.enabled = true; const camera = new T.PerspectiveCamera(50, 1, .12, 3600);
let world = null, view = null, fx = null, views = [], ghost = null, shadow = null, built = '', scale = 1, weak = 0; const quality = () => Math.max(0, (S.quality === 'auto' ? (thumbs ? 1 : 2) : +S.quality) - (S.quality === 'auto' ? weak : 0));
function resize() { const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), top = [1, 1.25, 1.5][quality()]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, top) * scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (view) view.resize(); }
addEventListener('resize', resize);
const paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
async function build({ track: k, night }) { // the scenery for a track. It takes a moment, so say so first.
  const key = [k, night, quality()].join(); if (built === key) return; if (built) { $('wait').classList.remove('off'); $('wait-t').textContent = TRACKS[k].name; await paint(); await paint(); } clearCars(); if (view) view.dispose(); if (world) { world.scene.remove(fx.points, fx.marks, fx.rain); world.dispose(); }
  world = makeWorld(renderer, track(k), k, quality(), night); fx = new Effects(world.scene, world.track, quality()); view = makeView(renderer, world.scene, camera, quality(), night); line.add(world.scene); built = key; resize(); $('wait').classList.add('off');
}
function clearCars() { for (const v of views) v.dispose(); views = []; if (shadow) shadow.view.dispose(); shadow = null; if (fx) { for (const j of fx.junk) world.scene.remove(j.m); fx.junk = []; fx.hits.clear(); fx.trail.clear(); fx.ma.fill(0); fx.dirty = true; fx.life.fill(0); for (let i = 3; i < fx.c.length; i += 4) fx.c[i] = 0; } }
const styleOf = n => n % 4;
function addCars(race) { clearCars(); const n = [0, 0]; race.W.cars.forEach(c => { const e = race.grid[c.id]; views.push(new CarView(c.kind, colours(race, c), race.R.teams ? styleOf(n[c.team]++) : styleOf(e.num), e.num, world.scene, U.uWet)); }); }
// keep it smooth: draw fewer pixels when frames take too long, and simpler pictures if that isn't enough
const pace = { t: 0, n: 0, ok: 0 }; function keepUp(dt) { if (S.quality !== 'auto' || document.hidden) return; pace.t += dt; if (++pace.n < 45) return; const ms = pace.t / pace.n * 1000; pace.t = pace.n = 0; if (ms > 100) return; if (ms > 21) { pace.ok = 0; if (scale > .56) { scale = Math.max(.55, scale * (ms > 30 ? .8 : .9)); resize(); } else if (ms > 27 && weak < 2 && !race) { weak++; built = built && 'old'; } } else if (ms < 17.5 && scale < 1 && ++pace.ok > 14) { pace.ok = 0; scale = Math.min(1, scale * 1.08); resize(); } }

// ------------------------------------------------------------------ the racing line, coloured by how fast you're going
const line = { n: 70, add(scene) {
  const g = new T.BufferGeometry(), n = this.n; this.p = new Float32Array(n * 6); this.c = new Float32Array(n * 8); const ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('aC', new T.BufferAttribute(this.c, 4));
  this.m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'attribute vec4 aC; varying vec4 c; void main(){ c = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec4 c; void main(){ gl_FragColor = c; }' })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); },
  draw(W, c) {
    const on = S.line && c && !c.out && !c.pit && !c.done; this.m.visible = !!on; if (!on) return; const t = W.t, grip = gripNow(c, W.wet), V = speeds(t, c.kind, grip), K = CARS[c.kind], v = Math.max(c.vx, 5), a = K.grip * grip * (9.81 + K.down * v * v / K.m) * .74, s0 = Math.ceil((c.s + 7) / 4) * 4;
    for (let i = 0; i < this.n; i++) { const s = s0 + i * 4, d = valueAt(t, t.line, s), far = s - c.s, y = heightAt(t, s, d) + .03, p = pointAt(t, s, d), cs = Math.cos(p.a) * .24, sn = Math.sin(p.a) * .24, over = Math.sqrt(Math.max(0, v * v - 2 * a * Math.max(0, far - v * .25))) - valueAt(t, V, s); this.p.set([p.x + cs, y, p.z - sn, p.x - cs, y, p.z + sn], i * 6);
      const col = over > 2.5 ? [.85, .06, .03] : over > -2 ? [.95, .62, .03] : [.05, .62, .18], al = .72 * smooth(280, 120, far) * smooth(4, 14, far) * (Math.floor(s / 4) % 3 ? 1 : .0); this.c.set([...col, al, ...col, al], i * 8); }
    const g = this.m.geometry.attributes; g.position.needsUpdate = g.aC.needsUpdate = true;
  } };

// ------------------------------------------------------------------ controls
const keys = {}, held = {}, input = { steer: 0, gas: 0, brake: 0 }; let race = null, hud = null, mode = 'menu', paused = false, wantPit = false, back = false, watch = -1;
const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' };
const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
addEventListener('keydown', e => {
  if (mode !== 'race' || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (!e.repeat) pause(!paused); return; } if (paused || !$('result').classList.contains('hidden')) return; const k = KEY[e.code]; if (k) { keys[k] = 1; e.preventDefault(); } if (e.repeat) return; const me = race.me;
  if (e.code === 'KeyC') { S.cam = (S.cam + 1) % 4; save(); } else if (e.code === 'KeyV') back = true; else if (e.code === 'KeyP') togglePit(); else if (e.code === 'KeyR' && me && !me.out && !me.pit && race.W.go) { rescue(race.W, me); } else if (/^Digit[1-5]$/.test(e.code)) pick(+e.code[5] - 1); if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && riding() !== me) look(e.code === 'ArrowLeft' ? -1 : 1);
});
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) keys[k] = 0; if (e.code === 'KeyV') back = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in held) held[k] = 0; back = false; });
for (const b of document.querySelectorAll('[data-hold]')) { const k = b.dataset.hold, on = v => e => { e.preventDefault(); held[k] = v; b.classList.toggle('down', !!v); }; b.addEventListener('pointerdown', on(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, on(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
// the mouse, if turned on in Settings: its place across the screen steers, and its buttons are the pedals
const mouse = { x: 0 }; addEventListener('mousemove', e => { mouse.x = clamp((e.clientX / innerWidth - .5) * 2.6, -1, 1); });
canvas.addEventListener('mousedown', e => { const k = ['gas', , 'brake'][e.button]; if (S.mouse && k && mode === 'race') held[k] = 1; }); addEventListener('mouseup', e => { if (S.mouse) held[e.button ? 'brake' : 'gas'] = 0; }); canvas.addEventListener('contextmenu', e => { if (S.mouse) e.preventDefault(); });
const pick = k => { if (race && race.me) race.me.next = k; }, togglePit = () => { wantPit = !wantPit; };
let padWas = 0;
function drive(dt) {
  const c = race.me; if (!c || c.done || !c.mine) return; const d = k => keys[k] || held[k] ? 1 : 0, pad = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected && p.axes.length > 1); let st = d('left') - d('right'), gas = d('gas'), brake = d('brake'), fine = false;
  if (S.mouse && !st && Math.abs(mouse.x) > .05) { st = -Math.sign(mouse.x) * ((Math.abs(mouse.x) - .05) / .95) ** 1.3; fine = true; }
  if (pad) { const x = pad.axes[0], b = i => pad.buttons[i] ? pad.buttons[i].value : 0; if (Math.abs(x) > .07) { st = -Math.sign(x) * ((Math.abs(x) - .07) / .93) ** 1.4; fine = true; } gas = Math.max(gas, b(7), b(0)); brake = Math.max(brake, b(6), b(2)); const now = (b(3) ? 1 : 0) + (b(1) ? 2 : 0) + (b(9) ? 4 : 0) + (b(5) ? 8 : 0) + (b(4) ? 16 : 0), hit = now & ~padWas; padWas = now; if (hit & 1) S.cam = (S.cam + 1) % 4; if (hit & 2) togglePit(); if (hit & 4) pause(true); if (hit & 24) pick(wrap(c.next + (hit & 8 ? 1 : -1), 5)); }
  if (paused) st = gas = brake = 0; input.steer = turnIn(input.steer, st, c.vx, fine, dt); input.gas += clamp(gas - input.gas, -9 * dt, 6 * dt); input.brake += clamp(brake - input.brake, -12 * dt, 7 * dt);
  c.wantPit = wantPit; assist(race.W, c, input.steer, input.gas, input.brake, S.help);
}

// ------------------------------------------------------------------ cameras
const cam = { a: 0, p: new T.Vector3(), v: new T.Vector3(), fov: 55, t: 0, id: -1 }, at = new T.Vector3(), up = new T.Vector3();
const riding = () => { if (!race) return null; const c = race.W.cars; if (watch >= 0 && c[watch]) return c[watch]; const me = race.me; if (me && me.out < 4) return me; return order(c).find(o => !o.out && !o.done) || order(c)[0]; };
const look = d => { const l = order(race.W.cars).filter(c => c.out < 4), i = l.indexOf(riding()); if (l.length) watch = l[wrap(i + d, l.length)].id; };
function place(x, y, z, tx, ty, tz, fov) { camera.position.set(x, y, z); camera.up.set(0, 1, 0); at.set(tx, ty, tz); camera.lookAt(at); if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); } }
function follow(c, dt) {
  const V = views[c.id], gt = c.kind === 'gt', v = Math.abs(c.vx); if (cam.id !== c.id) { cam.id = c.id; cam.a = c.a; } const slip = v > 6 ? Math.atan2(c.vy, Math.max(c.vx, 6)) : 0, want = c.a + clamp(slip, -.5, .5) * .55, d = Math.atan2(Math.sin(want - cam.a), Math.cos(want - cam.a)); cam.a += d * (1 - Math.exp(-dt * 7.5));
  const dir = back ? cam.a + Math.PI : cam.a, sn = Math.sin(dir), cs = Math.cos(dir), k = cam.now = c.pit || c.out ? 0 : S.cam, buzz = (c.jolt * .5 + (c.under.some(u => u > 1) ? .06 : 0) * Math.min(1, v / 20) + (v / 90) ** 3 * .012) * (k > 1 ? .35 : 1), jx = (Math.random() - .5) * buzz, jy = (Math.random() - .5) * buzz; cam.fov = lerp(cam.fov, (k > 1 ? 62 : 52) + clamp(v / 90, 0, 1) * 17, 1 - Math.exp(-dt * 4));
  if (k < 2) { const far = (k ? 9 : 6.5) + (gt ? .5 : 0) + v * .010 - clamp(c.ax, -30, 12) * .012, h = (k ? 3 : 2.1) + (gt ? .25 : 0), x = c.x - sn * far, z = c.z - cs * far, y = Math.max(c.y + h, world.ground ? world.ground(x, z) + .7 : 0); place(x + jx, y + jy, z + jx, c.x + sn * 5, c.y + .85 + jy * .5, c.z + cs * 5, cam.fov); return; }
  V.g.updateMatrixWorld(); const m = V.body.matrixWorld, f = k === 2 ? (gt ? [0, 1.03, .75] : [0, 1.17, -.42]) : gt ? [0, .62, 2.1] : [0, .42, 2.35], s = back ? -1 : 1; cam.v.set(f[0], f[1], back ? -f[2] - .6 : f[2]).applyMatrix4(m); at.set(f[0], f[1] - .35, f[2] + 14 * s).applyMatrix4(m); up.set(0, 1, 0).transformDirection(m); camera.position.copy(cam.v); camera.position.y += jy * .3; camera.up.copy(up); camera.lookAt(at); if (Math.abs(camera.fov - cam.fov) > .05) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}
function circle(x, y, z, dt, wide) { cam.t += dt; const a = cam.t * .13 + .7, room = (innerWidth - (innerWidth > 860 ? 480 : 0)) / innerHeight, r = wide ? 9 : 6.3 * clamp(1.5 / room, 1, 1.7); camera.position.set(x + Math.sin(a) * r, y + (wide ? 2.6 : 1.55) + Math.sin(cam.t * .21) * .35, z + Math.cos(a) * r); camera.up.set(0, 1, 0); // leave room for the sheet on the left
  const side = innerWidth > 860 && (mode === 'menu' || party) ? .28 * r * clamp(480 / innerWidth * 2.6, .6, 1.3) : 0; at.set(x - Math.cos(a) * side, y + .45, z + Math.sin(a) * side); camera.lookAt(at); if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); } }

// ------------------------------------------------------------------ the menu: your car on the grid, in the weather you chose
let stage = null; const showing = () => net.seat ? net.rules : S.trial ? { ...S.rules, trial: 1, teams: 0, weather: 0, size: 1, cup: 0 } : S.rules;
let bests = {}; try { bests = JSON.parse(localStorage.getItem('undercut_best')) || {}; } catch (e) {} const lapKey = R => TRACKS[R.track].name + ' ' + kindOf(R), bestOf = R => new Ghost(bests[lapKey(R)]).best;
let cup = null; try { const c = JSON.parse(localStorage.getItem('undercut_cup')); if (c && goodRules(c.R) && goodGrid(c.grid) && c.grid.some(e => e.seat === 0)) cup = c; } catch (e) {} const keepCup = c => { cup = c; try { c ? localStorage.setItem('undercut_cup', JSON.stringify(c)) : localStorage.removeItem('undercut_cup'); } catch (e) {} }; // your own championship, so you can carry on another day
const stageName = R => `${R.quali ? 'Qualifying' : 'Race'} at ${TRACKS[R.track].name}`;
async function dress() {
  if (mode !== 'menu' || dress.busy) return void (dress.again = true); dress.busy = true; const R = showing(); await build(R); if (mode === 'menu') { const k = kindOf(R), t = world.track, c = onGrid(t, makeCar(0, k, { tyre: S.tyre < 0 ? R.weather === 1 ? 4 : 1 : S.tyre }), 1); clearCars(); c.steer = .16; stage = { c, R, wet: R.weather === 1 ? 1 : 0 }; const p = R.teams ? TEAMS[S.team].paint : PAINTS[S.paint]; views = [new CarView(k, p, styleOf(R.teams ? 0 : S.paint), 1 + S.paint * 7, world.scene, U.uWet)]; world.lights(0); }
  dress.busy = false; if (dress.again) { dress.again = false; dress(); }
}
const seg = (items, value, choose, cls = '') => el('div', { className: 'seg ' + cls }, ...items.map(([v, label, p = {}]) => el('button', { type: 'button', 'aria-pressed': v === value, 'data-v': v, onclick: () => choose(v), ...p }, ...[].concat(label))));
const opt = (name, body, off = false) => { const f = el('fieldset', { className: 'opt', disabled: off }, el('legend', {}, name), body); return f; };
const shape = k => { const t = track(k), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); let d = 'M', x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.N; i += 6) { const x = -t.x[i], z = -t.z[i]; d += `${x | 0} ${z | 0}L`; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } p.setAttribute('d', d.slice(0, -1) + 'Z'); s.setAttribute('viewBox', `${x0 - 20} ${z0 - 20} ${x1 - x0 + 40} ${z1 - z0 + 40}`); s.append(p); return s; }; const shapes = [];
function setup() {
  const inNet = !!net.seat, R = showing(), lock = inNet && (!net.isHost() || net.live), trial = !!R.trial, rule = (k, v) => { if (inNet) net.setRules({ ...R, [k]: v }); else { S.rules = { ...S.rules, [k]: v }; save(); setup(); } if (['track', 'kind', 'weather', 'teams', 'night'].includes(k)) dress(); }, mine = (k, v) => { S[k] = v; save(); if (inNet) net.choose(me()); setup(); dress(); };
  const secs = (k, laps) => laps * (R.kind ? 74 : 57) * (k === 2 ? 1.25 : 1) * (R.weather === 1 ? 1.2 : 1), mins = Math.max(1, Math.round((R.cup ? TRACKS.reduce((a, t, k) => a + secs(k, LAPS[R.laps] + QUALI), 0) : secs(R.track, LAPS[R.laps])) / 60)), body = [
    opt('Race', seg([[0, 'Everyone for themselves'], [1, 'Two teams'], ...inNet ? [] : [[2, 'Time trial']]], trial ? 2 : R.teams, v => { if (!inNet) S.trial = v === 2; if (v < 2) rule('teams', v); else { save(); setup(); dress(); } }), lock),
    !trial && opt('Length', seg([[0, 'One race'], [1, 'Championship']], R.cup, v => rule('cup', v)), lock), !!R.cup && el('p', { className: 'note' }, `${ROUNDS} races, one on each track. Your fastest of ${QUALI} laps decides where you start each one.`),
    !R.cup && opt('Track', seg(TRACKS.map((t, k) => [k, [shapes[k] ? shapes[k].cloneNode(true) : '', t.name]]), R.track, v => rule('track', v)), lock), opt('Cars', seg([[0, 'Formula'], [1, 'GT']], R.kind, v => rule('kind', v)), lock), !trial && opt(R.cup ? 'Race laps' : 'Laps', seg(LAPS.map((n, k) => [k, String(n)]), R.laps, v => rule('laps', v)), lock), !trial && opt('Weather', seg(WEATHER.map((n, k) => [k, n]), R.weather, v => rule('weather', v)), lock),
    opt('Time of day', seg([[0, 'Day'], [1, 'Night']], R.night, v => rule('night', v)), lock),
    !trial && opt(R.teams ? 'Teams' : 'Cars racing', seg([4, 6, 8, 10, 12].map(n => [n, R.teams ? `${n / 2}v${n / 2}` : String(n)]), R.size, v => rule('size', v)), lock), !trial && opt('Bots', seg(LEVELS.map((l, k) => [k, l.name]), R.level, v => rule('level', v)), lock),
    R.teams ? opt('Your team', seg(TEAMS.map((t, k) => [k, t.name]), S.team, v => mine('team', v))) : opt('Your paint', seg(PAINTS.map((p, k) => [k, '', { style: { '--a': p[0], '--b': p[1] }, 'aria-label': 'Paint ' + (k + 1) }]), S.paint, v => mine('paint', v), 'paints')),
    opt('Driving help', seg([[0, 'Off'], [1, 'Some'], [2, 'Full']], S.help, v => mine('help', v))),
    el('p', { className: 'note' }, ['You do everything. Easy to spin, as in real life.', 'You steer and brake. The car stays within its grip.', 'Also slows for corners and helps you steer.'][S.help]),
    opt('Start on', seg([[-1, 'Pick for me'], ...TYRES.map((t, k) => [k, disc(k), { title: `${t.name}. ${t.about}`, 'aria-label': t.name + ' tyres' }])], S.tyre, v => mine('tyre', v), 'tyres')),
    el('p', { className: 'note' }, trial ? bestOf(R) ? `Your best lap here is ${clock(bestOf(R).t, 2)}. The ghost drives it.` : 'Set a lap, then race its ghost.' : `About ${mins} minutes. ${R.cup ? '' : inNet || R.teams ? 'Bots fill the empty places.' : 'You start a little behind the middle.'}`)].filter(Boolean);
  const go = el('button', { className: 'go', onclick: () => inNet ? hostStart() : solo() }, R.cup ? 'Start a championship' : inNet ? 'Start the race' : 'Race'), on = R.cup && (inNet ? net.isHost() && !net.live && ahead(0) : cup); if (on) body.push(el('button', { className: 'go', onclick: () => inNet ? hostNext() : begin(cup.R, seed(), cup.grid, 0) }, `Carry on: ${stageName(on.R)}`)); if (on) go.className = 'plain'; if (!inNet || net.isHost() && !net.live) body.push(go); $(inNet ? 'set-net' : 'set-here').replaceChildren(...body); if (inNet) $('set-here').replaceChildren(el('p', {}, 'You’re in a race with friends. Leave it to race on your own.'), el('button', { className: 'plain', onclick: () => tab('friends') }, 'Go to your friends'));
}
const me = () => ({ team: S.team, paint: S.paint, tyre: S.tyre });
const tab = n => { for (const b of $('tabs').children) { const on = b.dataset.tab === n; b.setAttribute('aria-selected', on); $('tab-' + b.dataset.tab).classList.toggle('hidden', !on); } tab.now = n; document.querySelector('#menu .scroll').scrollTop = 0; if (n === 'friends') looking(); };
$('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) tab(b.dataset.tab); };
for (const i of document.querySelectorAll('[data-set]')) { const k = i.dataset.set, box = i.type === 'checkbox'; i[box ? 'checked' : 'value'] = S[k]; i.addEventListener(i.tagName === 'INPUT' && i.type === 'text' ? 'change' : 'input', () => { S[k] = box ? i.checked : typeof S[k] === 'number' ? +i.value : k === 'name' ? i.value.replace(/\s+/g, ' ').trim().slice(0, 16) || S.name : i.value; save(); if (k === 'name') for (const j of document.querySelectorAll('[data-set=name]')) j.value = S.name; if (k === 'volume') audio.volume(S.volume / 100); if (k === 'quality') { weak = 0; scale = 1; if (mode === 'menu') dress(); } }); }
$('tyre-help').replaceChildren(...TYRES.map((t, k) => el('li', {}, disc(k), el('span', {}, el('b', {}, t.name), `. ${t.about}.`))));
const show = id => { for (const s of ['menu', 'pause', 'result']) $(s).classList.toggle('hidden', s !== id); };
function menu(t) { mode = 'menu'; race = hud = party = null; $('result').classList.remove('party'); paused = false; $('hud').classList.add('hidden'); $('tags').replaceChildren(); line.m && (line.m.visible = false); audio.quiet(); show('menu'); if (t) tab(t); setup(); drawNet(); dress(); }

// ------------------------------------------------------------------ racing
async function begin(R, seed, grid, seat, late) {
  audio.start(); audio.volume(S.volume / 100); mode = 'loading'; begin.id = (begin.id || 0) + 1; const id = begin.id; show(''); $('hud').classList.add('hidden'); $('wait').classList.remove('off'); $('wait-t').textContent = TRACKS[R.track].name; await paint(); while (dress.busy) await paint(); await build(R); if (id !== begin.id || mode !== 'loading') return;
  race = new Race(R, seed, grid, seat, late); begin.last = { R, seat, grid }; if (R.cup && !net.seat) keepCup({ R, grid }); party = null; $('result').classList.remove('party'); addCars(race); ghost = R.trial ? new Ghost(bests[lapKey(R)]) : null; hud = new Hud(race, pick); wantPit = back = false; watch = -1; input.steer = input.gas = input.brake = 0; cam.id = -1; told = {}; mode = 'race'; paused = false; $('hud').classList.remove('hidden'); $('wait').classList.add('off'); $('b-watch').classList.remove('hidden'); $('tags').replaceChildren(); say(late ? 'Joining the race…' : R.quali ? `Qualifying: your fastest of ${QUALI} laps counts` : '', R.quali ? 6 : 2.4); canvas.focus();
}
const seed = () => Math.random() * 1e9 | 0;
const solo = (R = showing()) => { const s = seed(), I = me(); if (R.trial && I.tyre < 0) I.tyre = 0; if (R.cup) { const st = firstStage(R, [{ seat: 0, name: S.name, ...I }], s); return begin(st.R, s, st.grid, 0); } begin(R, s, makeGrid(R, [{ seat: 0, name: S.name, ...I }], s), 0); };
function pause(on) { if (mode !== 'race' || !$('result').classList.contains('hidden')) return; paused = on; show(on ? 'pause' : ''); $('pause-t').textContent = net.seat ? 'The race goes on' : 'Paused'; $('b-restart').classList.toggle('hidden', !!net.seat); $('b-restart').textContent = race.R.quali ? 'Start qualifying again' : 'Start this race again'; $('b-end').classList.toggle('hidden', !race.R.quali || !race.me || !!race.me.done || !!race.me.out); if (on) { if (!net.seat) audio.quiet(); $('b-on').focus(); } else canvas.focus(); }
$('b-pause').onclick = () => pause(true); $('b-on').onclick = () => pause(false); $('b-pit').onclick = () => { togglePit(); canvas.focus(); }; $('b-restart').onclick = () => begin.last.R.cup ? begin(begin.last.R, seed(), begin.last.grid, 0) : solo(begin.last.R); $('b-end').onclick = () => { pause(false); if (race.me && !race.me.done) race.me.done = Math.max(.01, race.W.time); };
$('b-quit').onclick = () => { if (net.seat) net.leave(); else menu('race'); }; $('b-help2').onclick = () => { if (net.seat) { pause(false); return; } menu('settings'); };
let sayT = 0; function say(t, secs = 2.4) { $('msg').textContent = t; $('msg').classList.toggle('show', !!t); clearTimeout(sayT); if (t) sayT = setTimeout(() => $('msg').classList.remove('show'), secs * 1000); }
let told = {}; const once = (k, f) => { if (!told[k]) { told[k] = 1; f(); } };
function events() { // things worth saying or hearing
  const W = race.W, c = race.me, n = clamp(Math.floor(W.time - COUNTDOWN - .5), 0, 5); if (W.time < 0) { if (n && told.n !== n) { told.n = n; audio.beep(440); } world.lights(n); } else { world.lights(0); if (W.time < 2) once('go', () => { audio.beep(880, .5, .24); say('Go!', 1.2); }); }
  if (c) {
    const h = c.hit; if (h && h.n !== told.hit) { told.hit = h.n; audio.crash(h.dv); }
    if (c.lapTimes.length !== (told.laps || 0)) { told.laps = c.lapTimes.length; const t = c.lapTimes.at(-1); if (ghost) say(ghost.best.t === t ? `New best lap: ${clock(t, 2)}${ghost.gain ? ` (${signed(ghost.gain)})` : ''}` : `Lap ${clock(t, 2)} (${signed(ghost.gain)})`, 3.5); else if (race.R.quali) say(c.done ? '' : `Lap ${clock(t, 2)}. P${rank(race).indexOf(c) + 1}`, 3.5); else say(c.done ? '' : c.laps === W.laps ? `Final lap. Last one ${clock(t)}` : t === c.best && told.laps > 1 ? `Your best lap: ${clock(t)}` : `Lap ${clock(t)}`); }
    if (c.pit === 2 && told.pit !== c.stops) { told.pit = c.stops; audio.gun(); wantPit = false; } if (c.out) once('out', () => { say(ghost ? 'Car wrecked. Starting again' : race.R.quali ? 'Your qualifying is over' : 'You’re out of the race', 3.5); audio.crash(14); setTimeout(() => { if (race && race.me === c) ghost ? solo(race.R) : sheet(); }, ghost ? 3000 : 4200); }); if (c.done) once('done', () => { const p = rank(race).indexOf(c) + 1; say(race.R.quali ? c.best ? `P${p} so far, with ${clock(c.best, 2)}` : 'No lap time set' : p === 1 ? 'You win!' : `You finished ${['', '1st', '2nd', '3rd'][p] || p + 'th'}`, 3); audio.beep(660, .2); setTimeout(() => audio.beep(990, .5), 180); setTimeout(() => race && race.me === c && sheet(), 3200); });
    if (c.vx > 6 && Math.cos(c.a - W.t.a[c.i]) < -.4 && !c.pit) say('Wrong way', .6);
    const w = hud.warnings(c).filter(x => x.why); if (!told.offer && w.length && !c.done && !c.out && W.time > 5 && c.laps < W.laps && w.some(x => x.bad || x.icon === 'rain')) { told.offer = 1; wantPit = true; } if (c.pit) told.offer = 0;
  }
  if (race.over) once('over', () => { if (net.seat) { if (net.isHost()) net.tell({ t: 'end', o: tally(race) }); } else if (race.R.cup) keepCup(ahead(seed())); if (!c) sheet(); });
}
function sheet() { if (!race) return; show('result'); $('hud').classList.add('hidden'); $('result').dataset.key = ''; table(); $('b-again').focus(); }
// ---- the championship: what comes next, and the line-up at the end
let party = null; const people = () => net.seat ? net.players.filter(p => p.connected).map(p => ({ seat: p.seat, name: p.name, team: p.seat % 2, paint: p.seat, tyre: -1, ...pickOf(p.seat) })) : [{ seat: 0, name: S.name, ...me() }];
const ahead = s => net.seat ? net.last && net.last.o && net.last.r.cup ? nextStage(net.last.r, net.last.g, net.last.o, people(), s) : null : nextStage(race.R, race.grid, tally(race), people(), s);
const hostNext = () => { const s = seed(), st = ahead(s); if (st && !hostStart.busy) { hostStart.busy = true; net.start(s, st.grid, st.R).finally(() => { hostStart.busy = false; }); } };
async function skip() { const r = race; $('b-again').disabled = true; while (race === r && !r.over) { const t = performance.now(); while (!r.over && performance.now() - t < 40) r.advance(1); await paint(); } } // see the result without waiting for the bots
function finale() { // everyone lines up behind the champion
  const rows = results(race).rows.sort((a, b) => b.total - a.total || a.pos - b.pos), t = race.W.t; race.still = true; party = rows; watch = rows[0].id; rows.forEach((x, i) => { const c = race.W.cars[x.id]; onGrid(t, c, i + 1); Object.assign(c, { pit: 0, steer: 0, thr: 0, brk: 0, w: [0, 0, 0, 0], slip: [0, 0, 0, 0], jolt: 0 }); if (c.out) c.out = i ? 9 : 0; /* wrecks stay away, unless it's the champion's */ }); audio.beep(660, .2); setTimeout(() => audio.beep(990, .6), 180); $('result').classList.add('party'); $('result').dataset.key = ''; table(); $('b-again').focus();
}
function confetti(dt) { const c = race.W.cars[party[0].id], R = Math.random; for (let n = dt * 90; n > R(); n--) { const [r, g, b] = [[.9, .08, .06], [.95, .7, .05], [.1, .35, .9], [.95, .95, .95]][R() * 4 | 0]; fx.add(c.x + (R() - .5) * 13, c.y + 5 + R() * 3, c.z + (R() - .5) * 13, (R() - .5) * 1.5, -1.3 - R(), (R() - .5) * 1.5, .09, 0, 5, r, g, b, 1, 1, 0); } }
function partyTable() {
  const key = 'party' + net.isHost(); if ($('result').dataset.key === key) return; $('result').dataset.key = key; const win = party[0], sums = [0, 0]; for (const x of party) sums[x.team] += x.total; const teams = race.R.teams, k = sums[0] >= sums[1] ? 0 : 1;
  $('res-t').textContent = teams ? sums[0] === sums[1] ? 'The championship is a draw' : `${TEAMS[k].name} win the championship` : race.me && win.id === race.me.id ? 'You’re the champion' : `${win.name} is the champion`; $('res-s').textContent = teams ? `${TEAMS[0].name} ${sums[0]}, ${TEAMS[1].name} ${sums[1]}.` : `${win.total} points from ${ROUNDS} races.`;
  sheetRows(['Pos', 'Driver', 'Points', 'Behind'], party.map((x, i) => [x.id, i + 1, x.name, String(x.total), i ? String(win.total - x.total) : '']));
  const b = $('b-again'); b.disabled = !!net.seat && !net.isHost(); b.textContent = !net.seat ? 'New championship' : net.isHost() ? 'Back to the lobby' : 'The host picks what’s next'; $('b-watch').classList.add('hidden');
}
function sheetRows(head, rows) { $('res-h').replaceChildren(...head.map(h => el('th', {}, h))); $('res-b').replaceChildren(...rows.map(([id, pos, name, ...cells]) => el('tr', { className: race.me && id === race.me.id ? 'me' : '', style: { '--a': colours(race, race.W.cars[id])[0] } }, el('td', {}, String(pos)), el('td', {}, el('i'), name), ...cells.map(c => el('td', {}, c))))); }
function table() {
  if (party) return partyTable(); const Q = race.R.quali, C = race.R.cup;
  const r = results(race), over = race.over || race.W.cars.every(c => c.done || c.out), mine = r.rows.find(x => race.me && x.id === race.me.id), key = JSON.stringify(r) + over + net.isHost() + net.live + !!(net.last && net.last.o); if ($('result').dataset.key === key) return; $('result').dataset.key = key; const win = r.rows[0];
  $('res-t').textContent = Q ? over ? mine && mine.pos === 1 ? 'You’re on pole' : mine && mine.best ? `You start ${['', '1st', '2nd', '3rd'][mine.pos] || mine.pos + 'th'}` : `${win.name} is on pole` : 'Still qualifying' : r.teams && !C ? over ? r.win < 0 ? 'It’s a draw' : `${TEAMS[r.win].name} wins` : 'Still racing' : mine && mine.out ? 'Out of the race' : win.done ? (mine && mine.pos === 1 ? 'You win' : `${win.name} wins`) : 'Still racing';
  $('res-s').textContent = [C ? `${Q ? 'Qualifying for race' : 'Race'} ${race.R.round + 1} of ${ROUNDS}.` : '', r.teams && (!Q || r.teams[0] + r.teams[1]) ? `${TEAMS[0].name} ${r.teams[0]}, ${TEAMS[1].name} ${r.teams[1]}.` : '', `${TRACKS[race.R.track].name}, ${race.W.laps} laps.`, over ? '' : 'Some cars are still on the track.'].filter(Boolean).join(' ');
  sheetRows(Q ? ['Pos', 'Driver', 'Fastest lap', 'Behind'] : ['Pos', 'Driver', 'Time', 'Best lap', 'Stops', 'Points', ...C ? ['Total'] : []], r.rows.map(x => Q ? [x.id, x.pos, x.name, x.best ? clock(x.best, 2) : 'No time', x.best && x.pos > 1 ? `+${(x.best - win.best).toFixed(2)}` : ''] : [x.id, x.pos, x.name, x.done ? x.pos === 1 ? clock(x.done) : `+${x.gap.toFixed(1)}` : x.out ? 'Out' : over ? `${x.laps} lap${x.laps > 1 ? 's' : ''} down` : 'Racing', x.best ? clock(x.best) : '', String(x.stops), x.done || over ? String(x.points) : '', ...C ? [String(x.done || over ? x.total : x.total - x.points)] : []]));
  const b = $('b-again'), host = net.isHost(); b.disabled = !!net.seat && (!host || !over); b.textContent = !net.seat ? 'Race again' : host ? over ? 'Back to the lobby' : 'Waiting for the finish' : 'The host picks the next race'; $('b-menu').textContent = net.seat ? 'Leave' : 'Back to the menu'; $('b-watch').classList.toggle('hidden', !!over);
  if (C) { const end = !Q && race.R.round === ROUNDS - 1, next = race.R.quali ? 'Start the race' : end ? 'Final standings' : `Next: ${TRACKS[race.R.track + 1].name}`; b.disabled = !!net.seat && (!over || !end && !(host && net.last && net.last.o)); b.textContent = !over ? net.seat ? 'Waiting for the finish' : 'Skip to the result' : net.seat && !host && !end ? 'The host starts the next part' : next; }
}
$('b-again').onclick = () => {
  if (race.R.cup && !party) { if (!race.over && !net.seat) return skip(); if (!race.R.quali && race.R.round === ROUNDS - 1) return finale(); if (net.seat) return hostNext(); return begin(cup.R, seed(), cup.grid, 0); }
  if (!net.seat) return solo(begin.last.R); net.lobby();
}; $('b-menu').onclick = () => { if (net.seat) net.leave(); else menu('race'); }; $('b-watch').onclick = () => { show(''); $('hud').classList.remove('hidden'); const c = riding(); if (race.me && (race.me.done || race.me.out) && c === race.me) look(1); say('← and → change car', 3); canvas.focus(); told.watch = 1; };
function tags() { // names over friends' cars
  const box = $('tags'), list = race.W.cars.filter(c => c.seat >= 0 && c !== race.me && c.out < 4); while (box.children.length > list.length) box.lastChild.remove(); list.forEach((c, i) => { let b = box.children[i]; if (!b) box.append(b = el('b')); if (b.textContent !== c.name) { b.textContent = c.name; b.style.setProperty('--a', colours(race, c)[0]); } at.set(c.x, c.y + 1.75, c.z); const d = at.distanceTo(camera.position); at.project(camera); const on = at.z < 1 && d < 170 && d > 3 && Math.abs(at.x) < 1.1; b.style.display = on ? '' : 'none'; if (on) b.style.transform = `translate(${((at.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - at.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; });
}

// ------------------------------------------------------------------ friends
const net = new Net({ go: (R, s, g, late) => begin(R, s, g, g.some(e => e.seat === net.seat.seat) ? net.seat.seat : -1, late), state: (from, m) => race && race.hear(from, m, net.host()), say: t => { $('net-msg').textContent = t; if (t && mode === 'menu') tab('friends'); }, out: t => { menu('friends'); net.on.say(t); },
  end: o => { if (!race) return; race.over = race.over || race.W.time; settle(race, o); if (mode === 'race' && $('result').classList.contains('hidden')) sheet(); }, draw: again => { if (again && mode !== 'menu') menu('friends'); else if (mode === 'menu') { setup(); drawNet(); const R = net.rules; if (net.seat && stage && ['track', 'kind', 'weather', 'teams', 'night'].some(k => R[k] !== stage.R[k])) dress(); } else if (mode === 'race' && !$('result').classList.contains('hidden')) table(); } });
const hostStart = () => { if (hostStart.busy) return; hostStart.busy = true; const s = seed(), st = net.rules.cup ? firstStage(net.rules, people(), s) : { R: net.rules, grid: makeGrid(net.rules, people(), s) }; net.start(s, st.grid, st.R).finally(() => { hostStart.busy = false; }); };
const pickOf = seat => { const m = net.mine[seat]; return m ? { team: m.team, paint: m.paint, tyre: m.tyre } : {}; };
function drawNet() {
  const on = !!net.seat; $('net-out').classList.toggle('hidden', on); $('net-in').classList.toggle('hidden', !on); if (!on) return; $('net-code').textContent = net.seat.code; const teams = net.rules.teams;
  $('net-who').replaceChildren(...net.players.map(p => { const m = pickOf(p.seat), c = teams ? TEAMS[m.team ?? p.seat % 2].paint : PAINTS[m.paint ?? p.seat]; return el('li', { style: { '--a': c[0], '--b': c[1] } }, el('i'), p.name + (p.seat === net.seat.seat ? ' (you)' : ''), el('span', {}, [p.seat === net.host() ? 'Host' : '', teams ? TEAMS[m.team ?? p.seat % 2].name : '', p.connected ? '' : 'reconnecting'].filter(Boolean).join(', '))); }));
  $('net-wait').textContent = net.live ? 'A race is on. You’ll be in the next one.' : net.isHost() ? '' : 'The host picks the race and starts it.';
}
async function looking() { if (mode !== 'menu' || tab.now !== 'friends' || net.seat || document.hidden) return; clearTimeout(looking.t); const list = await net.near(); if (net.seat) return; $('near').replaceChildren(...(list.length ? list.map(r => el('li', {}, el('span', {}, el('b', {}, `${r.players[0]}’s race`), ` · ${r.players.length} here${r.racing ? ', racing now' : ''}`), el('button', { onclick: () => join(r.code) }, 'Join'))) : [el('li', { className: 'none' }, 'No races yet. Start one, and it shows up here for everyone on this Wi-Fi.')])); clearTimeout(looking.t); looking.t = setTimeout(looking, 4000); }
const join = code => { audio.start(); net.enter('join', S.name, code, null, { t: 'me', ...me() }); };
$('net-make').onclick = () => { audio.start(); net.enter('create', S.name, undefined, S.rules, { t: 'me', ...me() }); }; $('net-join').onsubmit = e => { e.preventDefault(); const c = $('net-code-in').value.trim().toUpperCase(); if (c) join(c); }; $('net-leave').onclick = () => net.leave();
$('net-copy').onclick = async () => { const url = location.origin + location.pathname + '#' + net.seat.code; try { await navigator.clipboard.writeText(url); $('net-copy').textContent = 'Copied'; } catch (e) { prompt('Copy this link', url); } setTimeout(() => { $('net-copy').textContent = 'Copy link'; }, 1800); };
addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'race' && !net.seat) pause(true); } else looking(); });

// ------------------------------------------------------------------ the loop
let was = performance.now(), hudAt = 0; const vel = new T.Vector3(), eye0 = new T.Vector3();
function think(dt, now) { // the race itself. Also runs while the tab is hidden, if friends are racing.
  if (mode !== 'race' || (paused && !net.seat)) return; if (net.seat) race.own(net.here(), net.host()); else race.own(null); drive(Math.min(dt, .1)); race.advance(dt); if (ghost && ghost.step(race.W, race.me)) { bests[lapKey(race.R)] = ghost.best; try { localStorage.setItem('undercut_best', JSON.stringify(bests)); } catch (e) {} } if (net.seat && !race.late && !race.still) net.cast(() => race.pack(), now); if (race) events();
}
function haunt(dt) { // draw the ghost of your best lap, fading it out when it's in the way
  const W = race.W, me = race.me, p = ghost && me.laps && !me.out ? ghost.at(W.time - me.lapAt) : null; if (!p) { if (shadow) shadow.view.g.visible = false; return; }
  if (!shadow) { shadow = { c: makeCar(-1, me.kind), view: new CarView(me.kind, ['#dff1ff', '#8fc7ee'], 0, 0, world.scene, U.uWet) }; shadow.view.ghost(); } const c = shadow.c; Object.assign(c, p, { vx: p.v, w: Array(4).fill(p.v / CARS[me.kind].R) }); find(W.t, c.x, c.z, -1, c); c.y = pointAt(W.t, c.s, c.d).y;
  shadow.view.update(c, W.t, dt, camera.position, 0); shadow.view.fade(.5 * smooth(4, 11, Math.hypot(c.x - camera.position.x, c.z - camera.position.z)));
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.25, (now - was) / 1000); if (dt <= 0) return; was = now; keepUp(dt); think(dt, now); if (!world || !view || !innerWidth) return; const stop = paused && !net.seat, step = stop ? 0 : Math.min(dt, .1); let eye = camera.position, focus = null, hurt = 0, speed = 0, wet = 0, rain = 0;
  if (mode === 'race' && race) {
    const c = riding(), W = race.W; wet = W.wet; rain = W.rain; race.W.cars.forEach((k, i) => { views[i].update(k, W.t, step, eye, wet); if (!stop) fx.car(k, views[i], step, wet, Math.hypot(k.x - eye.x, k.z - eye.z)); });
    const over = !$('result').classList.contains('hidden'); if (party) confetti(step); if (over) circle(c.x, c.y, c.z, step, !party); else if (!stop) follow(c, step); views.forEach((v, i) => { const inside = i === c.id && !over && cam.now === 2; if (v.kind === 'gt' && v.parts.glass) v.parts.glass.visible = true; v.inside = inside; });
    focus = c; speed = over ? 0 : smooth(35, 95, Math.abs(c.vx)); hurt = c === race.me ? clamp(c.jolt * .8, 0, 1) : 0; line.draw(W, c === race.me && !over ? c : null); tags(); haunt(step); world.beams(W.cars, eye);
    if (now - hudAt > 75) { hudAt = now; hud.draw(c, { pit: wantPit, units: S.units, own: c === race.me, sums: race.R.teams ? results(race).teams : null, trial: ghost && { now: c.laps ? W.time - c.lapAt : 0, best: ghost.best && ghost.best.t, gap: c.laps ? ghost.gap(W.time - c.lapAt, c.prog - (c.laps - 1) * W.t.len) : null } }); if (over) table(); else if (told.watch && race.over) { told.watch = 0; sheet(); } }
    const a = c.a; if (!stop) audio.update(c, W.cars, { x: c.x, z: c.z, vx: Math.sin(a) * c.vx, vz: Math.cos(a) * c.vx, right: [-Math.cos(a), Math.sin(a)] }, wet, rain, cam.now > 1);
  } else if (stage && views[0] && mode === 'menu') { const c = stage.c; wet = stage.wet; rain = stage.wet * .7; views[0].update(c, world.track, step, eye, wet); circle(c.x, c.y, c.z, step, false); focus = c; }
  if (step > 0) { vel.subVectors(camera.position, eye0).divideScalar(step); if (vel.length() > 130) vel.set(0, 0, 0); } eye0.copy(camera.position); fx.update(step, camera.position, vel, renderer.domElement.height); world.update(step, camera.position, rain, wet, focus); view.set({ uSpeed: speed, uDrops: rain * (mode === 'race' && cam.now > 1 ? 1 : .45), uHurt: hurt }); view.render();
}
let tick0 = performance.now(); try { new Worker('ticker.js').onmessage = () => { const now = performance.now(), dt = (now - tick0) / 1000; tick0 = now; if (document.hidden && net.seat) { think(Math.min(dt, 1.5), now); was = now; } }; } catch (e) {}

// ------------------------------------------------------------------ start
(async () => {
  try { await Promise.all([document.fonts.load('800 20px "Undercut Condensed"'), document.fonts.load('600 16px "Undercut Sans"')]); } catch (e) {} await Promise.all([loadCars(), loadScenery()]);
  let seat = null; try { seat = JSON.parse(sessionStorage.getItem('undercut_seat')); } catch (e) {} const code = /^#([A-Z2-9]{5})$/i.exec(location.hash); menu('race'); if (seat && seat.code && (!code || code[1].toUpperCase() === seat.code)) { tab('friends'); net.me = { t: 'me', ...me() }; net.attach(seat); } else if (code) { tab('friends'); $('net-code-in').value = code[1].toUpperCase(); }
  requestAnimationFrame(frame); while (dress.busy) await paint(); shapes[0] = shape(0); await paint(); shapes[1] = shape(1); await paint(); shapes[2] = shape(2); if (mode === 'menu') setup();
})().catch(e => { $('wait').classList.remove('off'); $('wait-t').textContent = 'The game didn’t load. Refresh the page to try again.'; throw e; });
window.undercut = { get race() { return race; }, get mode() { return mode; }, get ghost() { return ghost; }, input, net, S }; // for the browser tests
