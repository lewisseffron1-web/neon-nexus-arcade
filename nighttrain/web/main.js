// Night Train: menus, controls, and the loop that ties the rules, the picture, the sound and friends together.
import { STATIONS, LEGS, UPS, CARS, HARD, ROOF, FROM, offer, place, newWorld, pack, unpack } from './sim.js';
import { Crew } from './crew.js';
import { Scene, Watch } from './draw.js';
import { CREW } from './art.js';
import { Net } from './net.js';
import * as audio from './audio.js';
const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); if (props.colour) e.style.setProperty('--c', props.colour); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };
const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k))); } catch (e) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const S = load('nighttrain', { name: 'Crew ' + (Math.random() * 90 + 10 | 0), hard: 1, mates: 1, volume: 60, music: true, hints: true, picture: 'auto', knows: {} }), best = load('nighttrain_best', {}), save = () => keep('nighttrain', S);
const scene = new Scene($('c')); let mode = 'menu', crew = null, demo = null, watch = new Watch(), paused = false, solo = 0, since = 0, over = 0, moved = 0;
export const now = () => ({ W: crew && crew.W, me: crew && crew.me, crew, net }); // for the tests

// ------------------------------------------------------------------ controls
const keys = new Set(), stick = { id: -1, x: 0, y: 0, cx: 0, cy: 0 }, mouse = { x: 0, y: 0, on: false }, hold = { use: false, touch: false }; let letGo = false, tapped = false, aimed = 'mouse', pad = null, padWas = [];
const WALK = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'act' }, release = () => { tapped = false; keys.clear(); hold.use = hold.touch = mouse.on = false; stick.id = -1; stick.x = stick.y = 0; knob(); $('act').classList.remove('on'); };
const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName), touching = on => { if (document.body.classList.contains('touch') !== on) document.body.classList.toggle('touch', on); };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e) && e.code !== 'Escape' || mode !== 'run') return; if (e.code === 'Escape') { e.preventDefault(); return pause(!paused); }
  if (!$('stop').hidden && /^Digit[123]$/.test(e.code)) return vote(+e.code[5] - 1); if (sheet()) return; touching(false); const k = WALK[e.code]; if (k) { e.preventDefault(); keys.add(k); if (k === 'act' && !e.repeat) tapped = true; if (k === 'left' || k === 'right') aimed = 'keys'; if (k === 'down' && !e.repeat) letGo = true; }
  if (e.code === 'KeyE' && !e.repeat) { if (crew.me && crew.me.man) letGo = true; else hold.use = tapped = true; }
});
addEventListener('keyup', e => { const k = WALK[e.code]; if (k) keys.delete(k); if (e.code === 'KeyE') hold.use = false; }); addEventListener('blur', release);
const point = e => { mouse.x = e.clientX; mouse.y = e.clientY; aimed = 'mouse'; };
$('c').addEventListener('pointermove', e => { if (e.pointerType !== 'touch') point(e); }); $('c').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return touching(true); if (e.button) return; touching(false); point(e); mouse.on = tapped = true; $('c').setPointerCapture(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) $('c').addEventListener(n, () => { mouse.on = false; });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touching(true); }, true); addEventListener('contextmenu', e => { if (mode === 'run' && !typing(e)) e.preventDefault(); });
const knob = () => { const s = $('stick').style; if (stick.id < 0) { for (const k of ['--x', '--y', '--dx', '--dy']) s.removeProperty(k); return; } const r = $('stick').getBoundingClientRect(); s.setProperty('--x', stick.cx - r.left + 'px'); s.setProperty('--y', stick.cy - r.top + 'px'); s.setProperty('--dx', stick.x * 90 + 'px'); s.setProperty('--dy', -stick.y * 90 + 'px'); };
$('stick').addEventListener('pointerdown', e => { if (stick.id >= 0) return; e.preventDefault(); $('stick').setPointerCapture(e.pointerId); Object.assign(stick, { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 }); aimed = 'stick'; knob(); });
$('stick').addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; const dx = (e.clientX - stick.cx) / 45, dy = (stick.cy - e.clientY) / 45, d = Math.max(1, Math.hypot(dx, dy)); stick.x = dx / d; stick.y = dy / d; knob(); });
for (const n of ['pointerup', 'pointercancel']) { $('stick').addEventListener(n, e => { if (e.pointerId === stick.id) { stick.id = -1; stick.x = stick.y = 0; knob(); } }); $('act').addEventListener(n, () => { hold.touch = false; $('act').classList.remove('on'); }); }
$('act').addEventListener('pointerdown', e => { e.preventDefault(); $('act').setPointerCapture(e.pointerId); hold.touch = tapped = true; $('act').classList.add('on'); }); $('drop').onclick = () => { letGo = true; };
function gamepad() {
  const g = navigator.getGamepads && [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard'); pad = null; if (!g) return; const on = i => !!g.buttons[i] && g.buttons[i].pressed, dead = v => Math.abs(v) < .25 ? 0 : v, hit = i => on(i) && !padWas[i]; pad = { x: dead(g.axes[0]) || on(15) - on(14), y: -dead(g.axes[1]) || on(12) - on(13), ax: dead(g.axes[2] || 0), ay: -dead(g.axes[3] || 0), act: on(0) || on(7) };
  if (mode === 'menu' || sheet()) { const step = hit(13) - hit(12), all = step && [...document.querySelectorAll(mode === 'menu' ? '#menu button, #menu input, #menu select' : '.over:not([hidden]) button, .over:not([hidden]) input')].filter(e => !e.disabled && e.offsetParent), at = step && all.indexOf(document.activeElement); if (step && all.length) all[at < 0 ? 0 : (at + step + all.length) % all.length].focus({ focusVisible: true }); if (hit(0) && document.activeElement !== document.body) document.activeElement.click(); }
  else if (hit(1) && crew.me && crew.me.man) letGo = true; if (hit(9) && mode === 'run') pause(!paused); if (pad.x || pad.y || pad.ax || pad.ay || pad.act) { aimed = 'pad'; touching(false); } padWas = g.buttons.map(b => b.pressed);
}
function read(me, dt) {
  const kx = keys.has('right') - keys.has('left'), ky = keys.has('up') - keys.has('down'), out = { x: kx || stick.x || pad && pad.x || 0, y: ky || stick.y || pad && pad.y || 0, act: tapped || keys.has('act') || hold.touch || mouse.on || hold.use && !(me && me.man) || !!(pad && pad.act), leave: letGo && !!(me && me.man), aim: null }; letGo = tapped = false; // tapped: a press shorter than one picture still counts
  if (Math.abs(out.x) < .3) out.x = 0; if (!ky && Math.abs(out.y) < .55) out.y = 0; if (!me || !me.man) return out; const s = STATIONS[me.man], to = (x, y) => Math.hypot(x, y) > .35 ? Math.atan2(y, x) : null;
  if (aimed === 'keys') out.aim = kx ? me.aim - kx * 2.1 * dt : null; else if (aimed === 'stick') out.aim = to(stick.x, stick.y); else if (aimed === 'pad' && pad) out.aim = to(pad.ax, pad.ay) ?? to(pad.x, pad.y); else if (aimed === 'mouse') { const p = scene.at(mouse.x, mouse.y); out.aim = Math.atan2(p.y - s.gy, p.x - s.gx); } return out;
}

// ------------------------------------------------------------------ telling people things
let said = { text: '', until: 0, rank: 0 }; const line = (text, loud) => { const e = $('say'); if (e.textContent !== text) e.textContent = text; e.classList.toggle('loud', !!loud); };
function say(text, secs = 3.4, rank = 1) { const t = performance.now() / 1000; if (t < said.until && rank < said.rank) return; said = { text, until: t + secs, rank }; }
const TIPS = [ // what to say, when, and when it has sunk in
  ['walk', () => true, () => moved > 90, t => t ? 'Slide your left thumb to walk. Slide it up or down at a ladder to climb.' : 'Walk with A and D. Climb ladders with W and S.'], ['coal', W => W.press < 66, (W, me) => me.n.coal, () => 'The boiler is cooling. Take coal from the tender, just behind the engine, and put it in.'],
  ['hole', W => W.holes.length, (W, me) => me.n.holes, t => `Holes slow the train. Take a plank from the stores, then hold ${t ? 'the button' : 'Space'} at the hole.`], ['fire', W => W.fires.length, (W, me) => me.n.fires, () => 'Fill a bucket in the tender and throw it on the fire.'], ['foes', W => W.foes.length, (W, me) => me.n.foes, () => 'Climb up and take a gun, or hit whatever gets close.'], ['lamp', (W, me) => me.man && me.man !== 'lamp' && W.foes.length, (W, me) => me.n.foes > 5, () => 'Shots do most in the light. Someone at the lamp helps.']
];
function talk(W, me, events) {
  for (const e of events) {
    if (e.k === 'swallow') say(`The Dark took the ${CARS[W.cars[0] - 1].toLowerCase()}.`, 4, 5); else if (e.k === 'boss') say('The Black Engine. Shoot its three cannons.', 5, 6); else if (e.k === 'part' && e.open) say('Its firebox is open. Shoot it!', 5, 6); else if (e.k === 'beaten') say('It’s beaten. Straight on to Morning.', 5, 6); else if (e.k === 'new' && e.foe === 'hand') say('Something huge is reaching for the train. Fire the tail gun.', 4, 4); else if (e.k === 'grab') say('It has hold of the train. Shoot it or hit it!', 4, 4); else if (e.k === 'new' && e.foe === 'rock') say('Rocks on the line. Shoot them with the nose gun.', 4, 4); else if (e.k === 'crash') say('We hit the rocks. The engine has holes.', 3.4, 4); else if (e.k === 'valve') say('Too much coal. The valve blew.', 3.4, 3); else if (e.k === 'aboard' && W.leg < 2) say('Something climbed in at the back.', 2.6, 2);
    else if (e.k === 'down') { const c = W.crew.find(c => c.seat === e.seat); if (c === me) say('You’re down. A friend can help you up, or you’ll be back in a moment.', 4, 5); else if (c) say(`${c.name} is down. Help them up.`, 3.4, 3); }
  }
  const t = performance.now() / 1000; if (W.phase !== 'run' || !me) { said.until = 0; return line(W.phase === 'ready' && W.wait > .2 ? `${FROM}. The train leaves in ${Math.ceil(W.wait)}.` : ''); } if (t < said.until) return line(said.text, said.rank > 3);
  if (S.hints) for (const [id, when, done, text] of TIPS) { if (S.knows[id]) continue; if (done(W, me)) { S.knows[id] = 1; save(); continue; } if (when(W, me)) return line(text(document.body.classList.contains('touch'))); } line('');
}

// ------------------------------------------------------------------ the run
// a station or the end can come while someone is hammering Space, so there no button has the focus yet
const sheet = () => !$('pause').hidden || !$('stop').hidden || !$('end').hidden, show = id => { for (const n of ['stop', 'pause', 'end']) $(n).hidden = n !== id; if (id) { release(); (id === 'pause' ? $('b-on') : $(id)).focus({ preventScroll: true }); } else if (mode === 'run') $('c').focus({ preventScroll: true }); };
const people = () => net.seat ? net.players.filter(p => p.connected).map(p => ({ seat: p.seat, name: p.name })) : [{ seat: 0, name: S.name }], seedOf = () => Math.random() * 1e9 + 1 | 0;
function begin(seat) { crew = new Crew(seat); watch = new Watch(); scene.reset(); said.until = 0; paused = false; since = performance.now(); over = 0; moved = 0; mode = 'run'; document.body.className = document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches ? 'touch' : ''; show(''); }
function alone() { audio.start(); begin(0); crew.begin({ hard: S.hard, seed: seedOf(), mates: S.mates }, people()); }
// alone, the run is kept in this browser at every station, and given up when it ends
const waiting = () => { try { const W = newWorld({ seed: seedOf() }); return unpack(W, JSON.parse(localStorage.getItem('nighttrain_run')), 0) && W.phase === 'stop' ? W : null; } catch (e) { return null; } };
function back() { const W = waiting(); if (!W) return alone(); audio.start(); begin(0); crew.W = W; crew.boss = true; }
function menu(tab) { mode = 'menu'; crew = null; paused = false; show(''); document.body.classList.add('menu'); line(''); audio.quiet(); picks(); drawBest(); if (!demo) { demo = new Crew(-1); demo.begin({ hard: 0, seed: 7, mates: 4 }, []); } watch = new Watch(); scene.reset(); open(tab); }
function pause(on) { if (mode !== 'run' || on && sheet()) return; paused = on; $('pause-t').textContent = net.seat ? 'The train keeps going' : 'Paused'; $('b-again').hidden = !!net.seat; show(on ? 'pause' : ''); if (on && !net.seat) audio.quiet(); }
$('b-pause').onclick = () => pause(true); $('b-on').onclick = () => pause(false); $('b-again').onclick = alone; $('b-quit').onclick = $('end-menu').onclick = () => { if (net.seat) { if (mode === 'run' && over && net.isHost()) return net.lobby(); net.leave(); } else menu('play'); };
$('b-go').onclick = () => net.seat ? open('friends') : alone(); $('b-back').onclick = () => net.seat ? open('friends') : back(); $('end-go').onclick = () => net.seat ? depart() : alone();
const vote = i => { const W = crew && crew.W, me = crew && crew.me; if (!W || !me || W.phase !== 'stop' || W.picked >= 0 || !W.cards[i]) return; audio.act.pick(); crew.does(['v', i]); W.votes[me.seat] = i; station(W); };
function station(W) {
  const left = Math.max(0, Math.ceil(W.wait)), key = [W.leg, W.cards, W.picked, JSON.stringify(W.votes)].join(), many = W.crew.filter(c => !c.bot).length > 1; $('stop-w').textContent = W.picked >= 0 ? 'All aboard.' : `The train leaves in ${left}.`; if ($('stop').dataset.key === key && !$('stop').hidden) return; $('stop').dataset.key = key; const to = LEGS[W.leg + 1];
  $('stop-t').textContent = LEGS[W.leg].to; $('stop-s').textContent = W.picked >= 0 ? `Next stop: ${to.to}.` : `Everything is mended. ${many ? 'Vote for' : 'Choose'} one thing to take along.`; const was = document.activeElement && document.activeElement.dataset.i;
  $('stop-b').replaceChildren(...W.cards.map((id, i) => { const u = UPS.find(u => u.id === id), b = el('button', { onclick: () => vote(i), disabled: W.picked >= 0, className: W.picked === i ? 'won' : '' }, el('kbd', {}, String(i + 1)), el('b', {}, u.name), el('small', {}, u.text), el('span', {}, ...W.crew.filter(c => W.votes[c.seat] === i).map(c => el('i', { colour: CREW[c.seat], title: c.name })))); b.dataset.i = i; b.setAttribute('aria-pressed', !!crew.me && W.votes[crew.me.seat] === i); return b; }));
  if ($('stop').hidden) { paused = false; show('stop'); if (!net.seat) keep('nighttrain_run', pack(W)); } else if (was !== undefined) { const b = $('stop-b').children[was]; if (b && !b.disabled) b.focus({ preventScroll: true }); }
}
const far = (W, won) => won ? 6 : W.leg, left = n => `${n} ${n === 1 ? 'carriage' : 'carriages'}`;
function finish(W) {
  const won = W.phase === 'won', was = best[W.hard], mine = { far: far(W, won), cars: won ? W.cars.length : 0 }, record = !was || mine.far > was.far || mine.far === was.far && mine.cars > was.cars; if (record) { best[W.hard] = mine; keep('nighttrain_best', best); }
  $('end').classList.toggle('dawn', won); $('end-t').textContent = won ? 'Morning' : 'The Dark has you'; $('end-s').textContent = (won ? `You made it, with ${left(W.cars.length)} left.` : `It caught the train between ${W.leg ? LEGS[W.leg - 1].to : FROM} and ${LEGS[W.leg].to}.`) + (record && was ? ` That’s your best run on ${HARD[W.hard]}.` : '');
  const cols = ['foes', 'coal', 'holes', 'fires', 'helped'], top = cols.map(k => Math.max(1, ...W.crew.map(c => c.n[k]))); $('end-b').replaceChildren(...W.crew.map(c => { const r = el('tr', { colour: CREW[c.seat] }, el('th', { scope: 'row' }, c.name)); cols.forEach((k, i) => r.append(el('td', { className: W.crew.length > 1 && c.n[k] === top[i] ? 'top' : '' }, String(c.n[k])))); return r; }));
  if (!net.seat && W.leg) try { localStorage.removeItem('nighttrain_run'); } catch (e) {} // before the first station, what's kept is from an earlier run
  if (net.seat && net.isHost()) net.tell({ t: 'end' }); after(); show('end');
}
const after = () => { const host = !net.seat || net.isHost(); $('end-go').hidden = !host; $('end-menu').textContent = !net.seat ? 'Back to the menu' : host ? 'Back to the lobby' : 'Leave this train'; $('end-w').textContent = host ? '' : 'The host picks what’s next.'; };

// ------------------------------------------------------------------ menus
const open = (tab = 'play') => { for (const b of document.querySelectorAll('nav button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('tab-' + b.dataset.tab).hidden = !on; } open.now = tab; $('menu').scrollTop = 0; if (tab === 'friends') looking(); };
document.querySelector('nav').onclick = e => { if (e.target.dataset.tab) open(e.target.dataset.tab); }; document.querySelector('nav').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const all = [...e.currentTarget.children], b = all[(all.indexOf(e.target) + d + all.length) % all.length]; open(b.dataset.tab); b.focus(); };
function picks() { // how hard, and how many bots: once for playing alone, once for the lobby
  for (const box of document.querySelectorAll('.picks')) { const lobby = box.dataset.for === 'net', at = lobby ? net.set : S, off = lobby && (!net.isHost() || net.live), key = JSON.stringify([at.hard, at.mates, off]); if (box.dataset.key === key) continue; box.dataset.key = key; const had = box.contains(document.activeElement) && document.activeElement.id;
    const row = (k, name, list) => el('fieldset', { className: 'pick', disabled: off }, el('legend', {}, name), ...list.map((t, i) => el('label', {}, el('input', { type: 'radio', name: box.dataset.for + k, id: box.dataset.for + k + i, checked: at[k] === i, onchange: () => { S[k] = i; save(); if (lobby) net.choose({ ...net.set, [k]: i }); picks(); } }), t)));
    box.replaceChildren(row('hard', 'Difficulty', HARD), row('mates', 'Bot mates', ['None', '1', '2', '3'])); if (had && $(had)) $(had).focus(); }
}
function drawBest() { const W = waiting(); $('b-back').hidden = !W; $('b-go').textContent = W ? 'New run' : 'Set off'; $('b-go').className = W ? '' : 'go'; if (W) { $('best').textContent = `Your train is waiting at ${LEGS[W.leg].to}, on ${HARD[W.hard]}, with ${left(W.cars.length)}.`; return; }
  const b = best[S.hard] || best[1] || best[0] || best[2], h = Object.keys(best).find(k => best[k] === b); $('best').textContent = !b ? '' : `Your best run on ${HARD[h]}: ${b.far > 5 ? `all the way to Morning, with ${left(b.cars)}` : b.far ? `past ${LEGS[b.far - 1].to}` : `out of ${FROM}`}.`; }
for (const i of document.querySelectorAll('[data-set]')) { const k = i.dataset.set, box = i.type === 'checkbox'; i[box ? 'checked' : 'value'] = S[k]; i.oninput = () => { S[k] = box ? i.checked : i.type === 'range' ? +i.value : i.value; if (k === 'name') S.name = i.value.trim().slice(0, 16) || 'Crew'; save(); for (const o of document.querySelectorAll(`[data-set=${k}]`)) if (o !== i) o[box ? 'checked' : 'value'] = S[k]; apply(); }; }
function apply() { audio.volume((S.volume / 100) ** 1.5); audio.songs(S.music); scene.quality = S.picture === 'fast' ? .6 : 1; scene.resize(); }

// ------------------------------------------------------------------ friends
const net = new Net({
  go: (seed, late) => { begin(net.seat.seat); if (!late && net.isHost()) crew.begin({ hard: net.set.hard, seed, mates: net.set.mates }, people()); }, state: (from, d) => { if (crew && mode === 'run' && d.r === net.seed) crew.hear(from, d, performance.now()); }, end: () => { if (mode === 'run' && !over) menu('friends'); },
  say: t => { $('net-msg').textContent = t; if (t && mode === 'menu') open('friends'); }, out: t => { menu(t ? 'friends' : 'play'); lobby(); $('net-msg').textContent = t; }, draw: again => { if (again && mode === 'run') menu('friends'); lobby(); if (!$('end').hidden) after(); }
});
const depart = () => { if (depart.busy) return; depart.busy = true; audio.start(); net.start(seedOf()).finally(() => { depart.busy = false; }); };
function lobby() {
  const on = !!net.seat; $('net-out').hidden = on; $('net-in').hidden = !on; picks(); if (!on) return; $('net-code').textContent = net.seat.code; const host = net.isHost(); $('net-go').disabled = !host || net.live; $('net-wait').textContent = net.live ? 'Getting you aboard…' : host ? net.players.length > 1 ? '' : 'Friends can also join after you set off.' : 'The host sets off when everyone is here.';
  $('net-who').replaceChildren(...net.players.map(p => el('li', {}, el('i', { colour: CREW[p.seat] }), p.name + (p.seat === net.seat.seat ? ' (you)' : ''), el('span', {}, p.connected ? p.seat === net.host() ? 'Host' : '' : 'reconnecting'))));
}
async function looking() { clearTimeout(looking.t); if (mode !== 'menu' || open.now !== 'friends' || net.seat || document.hidden) return; const list = await net.near(); if (net.seat) return; $('near').replaceChildren(...(list.length ? list.map(r => el('li', {}, `${r.players[0]}’s train, ${r.players.length} aboard${r.racing ? ', on its way' : ''}`, el('button', { onclick: () => join(r.code) }, 'Join'))) : [el('li', { className: 'why' }, 'No trains yet. When a friend here starts one, it shows up by itself.')])); looking.t = setTimeout(looking, 4000); }
const join = code => { audio.start(); net.enter('join', S.name, code); }; $('net-make').onclick = () => { audio.start(); net.enter('create', S.name, undefined, S); }; $('net-join').onsubmit = e => { e.preventDefault(); const c = $('net-code-in').value.trim().toUpperCase(); if (c) join(c); }; $('net-go').onclick = depart; $('net-leave').onclick = () => net.leave();
$('net-copy').onclick = async () => { const url = location.origin + location.pathname + '#' + net.seat.code; try { await navigator.clipboard.writeText(url); $('net-copy').textContent = 'Copied'; } catch (e) { prompt('Copy this link', url); } setTimeout(() => { $('net-copy').textContent = 'Copy link'; }, 1800); };
addEventListener('visibilitychange', () => { if (document.hidden) { release(); if (!net.seat) pause(true); audio.quiet(); } else looking(); });

// ------------------------------------------------------------------ the loop
function think(dt, t) { // the run itself. Also goes on while the tab is hidden, if friends are aboard.
  if (mode !== 'run' || paused && !net.seat) return; const me = crew.me, x = me ? me.x : 0, had = me && { carry: me.carry, swing: me.swing, man: me.man, foot: Math.floor(me.x / 15 + me.y / 12) }, input = sheet() ? { x: 0, y: 0, act: false, leave: false, aim: null } : read(me, dt); crew.frame(dt, input, people(), t); if (net.seat) net.cast(() => ({ ...crew.tell(), r: net.seed }), t);
  const W = crew.W; if (!W) { line('Getting you aboard…'); if (net.isHost() && t - since > 5000) { since = t; net.lobby(); } return; } const events = watch.look(W), I = crew.me; scene.react(events, W); audio.react(events); talk(W, I, events);
  if (me && I) { moved += Math.abs(I.x - x) < 40 ? Math.abs(I.x - x) : 0; if (I.carry && I.carry !== had.carry || I.man && !had.man) audio.act.take(); if (I.swing > had.swing) audio.act.swing(); if (Math.floor(I.x / 15 + I.y / 12) !== had.foot && !I.man) audio.act.step(I.y > ROOF / 2); const g = I.man && W.guns[I.man]; if (g && g.hot > 1.65) audio.act.hot(); }
  if (W.phase === 'stop') station(W); else if (!$('stop').hidden) show(''); if (W.phase === 'lost' || W.phase === 'won') { over += dt; if (over > (W.phase === 'won' ? 4 : 2.8) && $('end').hidden && !paused) finish(W); }
  if (!W || !I) return; const o = I.man ? null : offer(W, I), text = I.man === 'lamp' ? 'Aim with the stick' : I.man ? W.guns[I.man].hot ? 'Too hot' : 'Fire' : o ? o.text : 'Shovel'; if ($('act-t').textContent !== text) $('act-t').textContent = text; $('act').classList.toggle('idle', !o && (!I.man || I.man === 'lamp')); $('drop').hidden = !I.man;
}
let was = performance.now(), slow = 0; function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.25, (t - was) / 1000); if (dt <= 0) return; was = t; gamepad(); think(dt, t); if (!innerWidth) return; const live = mode === 'run' && crew.W, W = live || demo.W, still = paused && !net.seat; if (!live) { if (!scene.calm) demo.frame(Math.min(dt, .1), { x: 0, y: 0, act: false, leave: false, aim: null }, [], t); if (W.phase === 'lost' || W.phase === 'won') demo = Object.assign(new Crew(-1), {}), demo.begin({ hard: 0, seed: seedOf(), mates: 4 }, []); }
  const touch = document.body.classList.contains('touch'); scene.frame(W, still || !live && scene.calm ? 0 : Math.min(dt, .1), { me: live ? crew.seat : -1, menu: !live, hud: !!live && (W.phase === 'run' || W.phase === 'ready'), key: touch ? '' : pad && aimed === 'pad' ? 'A' : 'Space', leave: touch ? '' : pad && aimed === 'pad' ? 'B' : 'E', taught: touch || S.knows.lamp ? 3 : 0 }); if (live && !still) audio.update(W, crew.me, dt, W.phase === 'run' || W.phase === 'won' ? 1 : .5);
  if (S.picture === 'auto' && !document.hidden) { slow = slow * .97 + dt * .03; const least = Math.max(.5, .75 / Math.min(devicePixelRatio || 1, 2)); if (slow > .026 && scene.quality > least) { scene.quality = Math.max(least, scene.quality - .2); slow = .016; scene.resize(); } } // shortcut: the picture only gets coarser, never finer again; reload to go back
}
let tick = performance.now(); try { new Worker('/undercut/ticker.js').onmessage = () => { const t = performance.now(), dt = (t - tick) / 1000; tick = t; if (document.hidden && net.seat) { think(Math.min(dt, 1.5), t); was = t; } }; } catch (e) {}
addEventListener('resize', () => scene.resize()); apply();
try { await Promise.all([document.fonts.load('20px "Poller One"'), document.fonts.load('20px "Hammersmith One"')]); } catch (e) {}
let seat = null; try { seat = JSON.parse(sessionStorage.getItem('nighttrain_seat')); } catch (e) {} const code = /^#([A-Z2-9]{5})$/i.exec(location.hash); menu(code ? 'friends' : 'play'); lobby(); if (seat && seat.code && (!code || code[1].toUpperCase() === seat.code)) { open('friends'); net.attach(seat); } else if (code) $('net-code-in').value = code[1].toUpperCase();
requestAnimationFrame(frame);
