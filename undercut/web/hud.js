// The race display: running order, map, tyres and damage, warning lights, pit choices.
import { TYRES, CARS, lost, repairs, tyreGrip, bestTyre } from './sim.js';
import { PIT, rel, valueAt } from './track.js';
import { PAINTS } from './cars.js';
import { TEAMS, rank } from './race.js';
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k === 'style' ? Object.entries(props[k]).forEach(([a, v]) => e.style.setProperty(a, v)) : k in e ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids); return e; };
const text = (e, t) => { if (e.textContent !== t) e.textContent = t; }, svg = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
export const clock = (t, n = 1) => { t = +t.toFixed(n); const m = Math.floor(t / 60), s = (t - m * 60).toFixed(n); return m ? `${m}:${s.padStart(n + 3, '0')}` : s; };
export const signed = t => (t < 0 ? '−' : '+') + Math.abs(t).toFixed(2);
export const colours = (race, c) => race.R.teams ? TEAMS[c.team].paint : PAINTS[race.grid[c.id].paint];
export const disc = k => el('span', { className: 'tyre', style: { '--c': TYRES[k].color } }, TYRES[k].id);
const CORNERS = ['Front left', 'Front right', 'Rear left', 'Rear right'];
const ICON = { engine: 'M3 7h3V4h9v3h3l3 3v5h-3v2H8l-3-3H3zM10 4V2M8 2h5', wheel: 'M12 1a8 8 0 1 0 .01 0M12 6a3 3 0 1 0 .01 0', wing: 'M2 5h20M2 5v7M22 5v7M6 9h12', rain: 'M5 10a4 4 0 0 1 1-8 5 5 0 0 1 9 1 3.500 3.500 0 0 1 2 7zM7 13l-1 4M12 13l-1 4M17 13l-1 4' };

export class Hud {
  constructor(race, pick, name) {
    this.race = race; this.lead = []; this.gap = {}; this.rows = {}; this.shown = ''; $('order').replaceChildren(...race.R.trial ? ['This lap', 'Best lap', 'Ghost'].map(t => el('li', {}, el('span', {}, t), el('em'))) : []); $('order').classList.toggle('trial', !!race.R.trial); $('sums').classList.toggle('hidden', !race.R.teams && !race.R.quali); $('map').width = $('map').height = 320;
    this.w = [[9, 32], [101, 32], [7, 110], [103, 110]].map(([x, y]) => { const g = svg('g'), r = svg('rect', { x, y, width: 22, height: 40, rx: 4 }), f = svg('rect', { x: x + 3, width: 16, y, height: 0 }), t = svg('text', { x: x + 11, y: y + 25 }); g.append(r, f, t); return { g, f, t, y }; }); $('wheels').replaceChildren(...this.w.map(w => w.g));
    $('next-b').replaceChildren(...TYRES.map((t, k) => el('button', { title: `${t.name} (key ${k + 1})`, 'aria-label': `${t.name} tyres`, onclick: () => pick(k) }, disc(k)))); this.lamps = ''; this.outline();
  }
  outline() {
    const t = this.race.W.t, c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); }
    const k = 280 / Math.max(x1 - x0, z1 - z0); this.at = (x, z) => [160 - (x - (x0 + x1) / 2) * k, 160 - (z - (z0 + z1) / 2) * k]; // seen from above, with +x to the left
    g.lineJoin = 'round'; for (const [w, col] of [[15, 'rgba(12,14,17,.78)'], [7, '#fff']]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let i = 0; i < t.N; i += 3) g.lineTo(...this.at(t.x[i], t.z[i])); g.closePath(); g.stroke(); }
    const a = this.at(t.x[0], t.z[0]), dx = Math.cos(t.a[0]) * 11, dz = Math.sin(t.a[0]) * 11; g.strokeStyle = '#e8322b'; g.lineWidth = 6; g.beginPath(); g.moveTo(a[0] - dx, a[1] + dz); g.lineTo(a[0] + dx, a[1] - dz); g.stroke(); this.base = c;
  }
  // seconds behind the leader, from when each car passed the same point on the track
  gaps() { for (const c of this.race.W.cars) { const n = Math.floor(c.prog / 40), g = this.gap[c.id] || (this.gap[c.id] = { n: -9, s: 0 }); if (n === g.n || n < 1) continue; g.n = n; if (this.lead[n] === undefined) this.lead[n] = this.race.W.time; g.s = this.race.W.time - this.lead[n]; } }
  warnings(c) {
    const W = this.race.W, H = c.hurt, out = [], add = (icon, t, bad, why = 1) => out.push({ icon, t, bad, why }); if (c.out) return [{ icon: 'engine', t: 'Your race is over', bad: true }];
    if (H.engine > .2) add('engine', H.engine > .6 ? 'Check engine: about to blow' : 'Check engine', H.engine > .6); H.w.forEach((v, k) => { if (v >= 1) add('wheel', CORNERS[k] + ' wheel gone', true); else if (v > .12) add('wheel', CORNERS[k] + ' wheel bent', v > .5); }); if (H.front > .15) add('wing', H.front >= 1 ? 'Front wing gone' : 'Front wing damaged', H.front > .6); if (H.rear > .15) add('wing', H.rear >= 1 ? 'Rear wing gone' : 'Rear wing damaged', H.rear > .6);
    const w = Math.max(...c.wear), best = bestTyre(W.wet, W.laps - c.prog / W.t.len, W.laps); if (w > .75) add('wheel', w >= 1 ? 'Tyres finished' : 'Tyres nearly finished', w > .9); if (tyreGrip(best, W.wet) - tyreGrip(c.tyre, W.wet) > .1) add('rain', c.tyre < 3 ? 'Too wet for these tyres' : W.wet > .5 ? 'You need full wets' : 'Track is drying: wrong tyres', false);
    else if (Math.max(...c.temp) < TYRES[c.tyre].temp - 26 && W.go) add('wheel', 'Tyres are cold', false, 0); return out;
  }
  draw(c, o) { // c: the car we're riding with. o: { pit, units, own }
    const race = this.race, W = race.W, Q = race.R.quali, list = rank(race), lead = list[0], lap = Math.min(W.laps, Math.max(1, c.laps)); this.gaps();
    if (this.lapOf !== lap || this.nameOf !== c.id) { this.lapOf = lap; this.nameOf = c.id; $('lap').replaceChildren(race.R.trial ? `Lap ${lap}` : Q ? `Qualifying ${lap}/${W.laps}` : `Lap ${lap} of ${W.laps}`, el('span')); } text($('lap').lastChild, race.R.trial ? 'Time trial' : `P${list.indexOf(c) + 1}`);
    if (o.trial) { const { now, best, gap } = o.trial; [now ? clock(now, 2) : '', best ? clock(best, 2) : 'None yet', gap === null ? '' : signed(gap)].forEach((t, i) => text($('order').children[i].lastChild, t)); $('order').lastChild.className = gap === null ? '' : gap < 0 ? 'up' : 'down'; }
    else list.forEach((k, i) => {
      let r = this.rows[k.id]; if (!r) { const [a, b] = colours(race, k); r = this.rows[k.id] = el('li', { style: { '--a': a, '--b': b } }, el('b'), el('i'), el('span', {}, k.name), el('em'), el('u')); if (k.seat >= 0) r.style.fontWeight = 800; }
      if ($('order').children[i] !== r) $('order').insertBefore(r, $('order').children[i] || null); r.className = (k === c ? 'me ' : '') + (k.out ? 'gone' : ''); text(r.children[0], String(i + 1)); const back = Math.floor((lead.prog - k.prog) / W.t.len);
      text(r.children[3], Q ? k.best ? i ? '+' + (k.best - lead.best).toFixed(2) : clock(k.best, 2) : k.out ? 'Out' : '' : k.out ? 'Out' : k.pit ? 'Pit' : k.done ? (i ? '+' + (k.done - lead.done).toFixed(1) : clock(k.done)) : W.time < 0 ? '' : !i ? 'Leader' : back > 0 ? `+${back} lap` : '+' + (this.gap[k.id] ? this.gap[k.id].s : 0).toFixed(1)); r.children[4].style.setProperty('--c', TYRES[k.tyre].color);
    });
    if (Q) text($('sums'), c.done || c.out ? c.best ? `Best lap ${clock(c.best, 2)}` : 'No lap time' : `${c.laps ? `This lap ${clock(W.time - c.lapAt)}` : 'Warm-up'}${c.best ? `   ·   Best ${clock(c.best, 2)}` : ''}`); else if (race.R.teams && o.sums) text($('sums'), `${TEAMS[0].name} ${o.sums[0]}   ·   ${TEAMS[1].name} ${o.sums[1]}`);
    const g = $('map').getContext('2d'); g.clearRect(0, 0, 320, 320); g.drawImage(this.base, 0, 0); for (const k of [...list].reverse()) { if (k.out > 8) continue; const [x, y] = this.at(k.x, k.z), me = k === c; g.beginPath(); g.arc(x, y, me ? 12 : 8, 0, 7); g.fillStyle = colours(race, k)[0]; g.fill(); g.lineWidth = me ? 5 : 2.5; g.strokeStyle = me ? '#fff' : '#101214'; g.stroke(); if (me) { g.lineWidth = 2; g.strokeStyle = '#101214'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); } }
    const nx = race.fc.next(Math.max(0, W.time)), state = W.wet < .1 ? 'Dry track' : W.wet < .5 ? 'Damp track' : 'Wet track', soon = nx && nx.in < 100 ? `${nx.rain ? 'Rain' : 'Rain stops'} in ${Math.ceil(nx.in / 5) * 5}s` : W.rain > .12 ? 'Raining' : ''; text($('sky'), soon ? `${state}. ${soon}` : state);
    // tyres and damage
    const H = c.hurt, T = TYRES[c.tyre]; this.w.forEach((w, k) => { const left = 1 - c.wear[k], h = Math.round(38 * left), hot = c.temp[k] - T.temp; w.f.setAttribute('height', h); w.f.setAttribute('y', w.y + 39 - h); w.g.style.setProperty('--c', T.color); w.g.style.setProperty('--t', hot > 24 ? '#ff5a4d' : hot < -24 ? '#6fb4ff' : '#fff'); text(w.t, H.w[k] >= 1 ? '' : String(Math.round(left * 100))); w.g.setAttribute('class', H.w[k] >= 1 ? 'lost' : ''); w.g.style.transform = `rotate(${H.w[k] >= 1 ? 0 : H.w[k] * (k % 2 ? 22 : -22)}deg)`; w.g.style.transformOrigin = `${k % 2 ? 112 : 20}px ${w.y + 20}px`; });
    for (const [id, v] of [['p-front', H.front], ['p-rear', H.rear], ['p-engine', H.engine], ['p-body', Math.max(...c.dents) * .55]]) $(id).setAttribute('class', v >= 1 && id !== 'p-engine' ? 'lost' : v > .6 ? 'bad' : v > .15 ? 'hurt' : '');
    const warn = o.own ? this.warnings(c) : [], key = warn.map(w => w.t + w.bad).join(); if (key !== this.lamps) { this.lamps = key; $('lamps').replaceChildren(...warn.slice(0, 5).map(w => { const s = svg('svg', { viewBox: '0 0 24 18' }); s.append(svg('path', { d: ICON[w.icon] })); return el('li', { className: w.bad ? 'bad' : '' }, s, w.t); })); }
    // dial
    const S = CARS[c.kind], q = c.rpm / S.rpm; $('revs').firstElementChild.style.transform = `scaleX(${Math.min(1, q)})`; $('revs').className = q > .93 ? 'high' : ''; text($('gear'), c.vx < -.5 ? 'R' : W.go || c.pit ? String(c.gear + 1) : 'N'); text($('speed'), String(Math.abs(Math.round(c.vx * (o.units === 'mph' ? 2.237 : 3.6))))); text($('unit'), o.units === 'mph' ? 'mph' : 'km/h');
    // pits
    $('next').classList.toggle('hidden', !o.own || c.out > 0 || c.done > 0); [...$('next-b').children].forEach((b, k) => b.setAttribute('aria-pressed', c.next === k)); $('b-pit').setAttribute('aria-pressed', !!o.pit);
    const s = rel(c.s, W.t.len); let head = '', line = ''; if (c.pit === 2) { head = c.wait.toFixed(1); line = repairs(c).map(r => r[0]).join(', '); } else if (c.pit) { head = 'Pit lane'; line = c.pit === 1 ? `${TYRES[c.next].name} tyres are ready` : 'Merging back in'; } else if (o.own && o.pit && !c.out && !c.done && s > PIT.inn - 330 && s < PIT.from + 30) { head = 'Keep right →'; const m = Math.max(0, Math.round((PIT.inn + 12 - s) / 10) * 10); line = m ? `Pit lane in ${m} m` : 'Into the pit lane'; }
    $('box').classList.toggle('hidden', !head); text($('box-t'), head); text($('box-l'), line);
  }
}
