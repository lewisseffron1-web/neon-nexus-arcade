// What goes by outside: the sky from dusk to sunrise, and a different country on every leg.
import { C, canvas, lin, shape, disc, box, line, glow } from './art.js';
import { LEGS } from './sim.js';
// top, middle, horizon at the start of each leg. The sky slides from one to the next.
const SKY = [['#1d2c5c', '#6a3a62', '#e88352'], ['#16264c', '#3b3f68', '#a87870'], ['#111d3c', '#22405f', '#5f8390'], ['#101f45', '#1f4a6e', '#86b0ba'], ['#161332', '#4a2342', '#b04a34'], ['#121a3e', '#31355f', '#8a5a6c'], ['#4a78a8', '#f0b27c', '#fff0c0']];
const mix = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), q = p(b); return '#' + p(a).map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const sky = (leg, part) => SKY[leg].map((c, i) => mix(c, SKY[leg + 1][i], leg === 5 ? Math.max(0, part * 1.5 - .5) : part * .9));
const W = 1600, H = 230, Q = 1.25; // a strip of land is W wide and repeats
const TONES = { pines: ['#4d3a66', '#2c2f58', '#16254a'], fen: ['#6a6a80', '#35506a', '#17304a'], bridge: ['#4a6a7e', '#28475f', '#122a45'], snow: ['#a9cbd0', '#5f92a8', '#2a5570'], burnt: ['#7a3a42', '#48243f', '#221634'], plain: ['#5a4a6c', '#34365c', '#1a2448'] };
function strip(land, layer) {
  const c = canvas(W * Q, H * Q), g = c.getContext('2d'), tone = TONES[land][layer]; let s = land.length * 31 + layer * 97 + 7; const r = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); }; g.scale(Q, Q); g.translate(0, H);
  const light = mix(tone, '#ffd9a0', land === 'snow' ? .55 : .34), low = mix(tone, '#0c1632', .35), twice = f => { for (const o of [-W, 0, W]) { g.save(); g.translate(o, 0); f(); g.restore(); } };
  const hill = (x, w, h) => twice(() => { shape(g, lin(g, 0, -h, 0, 0, light, [.3, tone], [1, low]), [x - w, 0], [x - w * .45, -h * .1, x - w * .3, -h, x, -h], [x + w * .3, -h, x + w * .45, -h * .1, x + w, 0]); });
  const peak = (x, w, h) => twice(() => { shape(g, lin(g, 0, -h, 0, 0, tone, low), [x - w, 0], [x, -h], [x + w, 0]); shape(g, lin(g, x - w, 0, x, 0, low, [.55, tone], [1, light]), [x - w, 0], [x, -h], [x - w * .12, -h * .45], [x + w * .08, 0]); if (land === 'snow') shape(g, '#eef6ee', [x - w * .26, -h * .74], [x, -h], [x + w * .22, -h * .78], [x + w * .06, -h * .7], [x - w * .05, -h * .8]); });
  const pine = (x, h) => twice(() => { for (let i = 0; i < 3; i++) { const y = -h * (.12 + i * .27), w = h * (.27 - i * .065); shape(g, lin(g, x - w, 0, x + w, 0, low, [.5, tone], [1, light]), [x - w, y], [x, y - h * .42], [x + w, y]); } });
  if (layer === 0) { for (let i = 0; i < 9; i++) (land === 'snow' || land === 'burnt' ? peak : hill)(i * 178 + r(-40, 40), r(130, 230), land === 'fen' ? r(20, 50) : land === 'plain' ? r(16, 40) : r(70, 170)); }
  else if (layer === 1) {
    if (land === 'pines') { for (let i = 0; i < 6; i++) hill(i * 270 + r(-40, 40), r(200, 300), r(30, 70)); for (let i = 0; i < 46; i++) pine(i * 35 + r(-12, 12), r(40, 95)); }
    else if (land === 'bridge') for (let i = 0; i < 4; i++) { hill(i * 400 + 200, 210, r(60, 120)); if (i % 2) twice(() => { const x = i * 400 + 20; box(g, low, x, -84, 7, 84); shape(g, light, [x - 4, -84], [x + 3.5, -98], [x + 11, -84]); glow(g, C.lamp, x + 3, -80, 34, .9); }); }
    else if (land === 'snow') { for (let i = 0; i < 6; i++) peak(i * 270 + r(-50, 50), r(140, 210), r(60, 120)); for (let i = 0; i < 16; i++) pine(i * 100 + r(-40, 40), r(24, 50)); }
    else if (land === 'burnt') { for (let i = 0; i < 7; i++) hill(i * 230 + r(-40, 40), r(140, 240), r(20, 60)); for (let i = 0; i < 5; i++) twice(() => { const x = i * 320 + 120, h = 60 + i * 13 % 50; shape(g, lin(g, x, 0, x + 20, 0, low, light), [x, 0], [x + 4, -h], [x + 15, -h], [x + 20, 0]); glow(g, '#ff6a2a', x + 9, -h - 6, 26, .8); }); }
    else { for (let i = 0; i < 6; i++) hill(i * 270, r(200, 300), r(12, 32)); if (land === 'fen') for (let i = 0; i < 9; i++) twice(() => { const x = i * 177 + 60, h = 60 + i * 29 % 50; g.lineCap = 'round'; line(g, low, 5, [x, 0], [x + 3, -h * .6], [x - 2, -h]); line(g, low, 3, [x + 2, -h * .5], [x + 22, -h * .8]); line(g, low, 3, [x + 2, -h * .62], [x - 20, -h * .86]); }); }
  } else {
    if (land === 'pines' || land === 'snow') for (let i = 0; i < 20; i++) pine(i * 80 + r(-28, 28), r(70, 165));
    else if (land === 'fen') for (let i = 0; i < 150; i++) twice(() => { const x = i * 10.7, h = 14 + (i * 37 % 26); line(g, i % 3 ? tone : light, 1.6, [x, 0], [x + 4, -h]); if (i % 5 === 0) box(g, low, x + 2.4, -h - 7, 3.4, 9, 1.7); });
    else if (land === 'burnt') for (let i = 0; i < 17; i++) twice(() => { const x = i * 94 + 20, h = 40 + i * 41 % 80; shape(g, lin(g, x - 5, 0, x + 6, 0, low, [.7, tone], [1, '#ff8a4a']), [x - 5, 0], [x - 2, -h], [x + 1, -h - 12], [x + 3, -h + 4], [x + 6, 0]); line(g, tone, 2.4, [x + 1, -h * .6], [x + 14, -h * .8]); });
    else for (let i = 0; i < 90; i++) twice(() => { const x = i * 17.8, h = 6 + i * 23 % 13; shape(g, i % 2 ? tone : light, [x - 5, 0], [x + 5, -h], [x + 7, 0]); });
  }
  return c;
}
let have = '', strips = [];
const speed = [.035, .1, .32], rise = [46, 26, 4];
export function backdrop(g, v, leg, part, scroll, t) { // v: { l, r, t, b } what is in view, in units
  const [top, mid, low] = sky(leg, part), land = LEGS[leg].land, w = v.r - v.l, ground = 20; g.fillStyle = lin(g, 0, v.t, 0, ground, top, [.55, mid], [1, low]); g.fillRect(v.l, v.t, w, v.b - v.t);
  if (leg !== 2) { g.fillStyle = '#fff3cf'; for (let i = 0; i < 60; i++) { const x = v.l + ((i * 137.5 - scroll * .004) % w + w) % w, y = v.t + (i * 71 % 97) / 97 * (ground - v.t) * .62; g.globalAlpha = (leg === 5 ? Math.max(0, .8 - part * 1.4) : leg === 1 ? .3 : .75) * (.45 + .55 * Math.sin(t * .8 + i * 2) ** 2); g.fillRect(x, y, i % 7 ? 1 : 1.7, i % 7 ? 1 : 1.7); } g.globalAlpha = 1; }
  const cx = v.l + w * (.86 - leg * .035), night = (leg + part) / 6;
  if (leg < 5 || part < .6) { const y = v.t + (ground - v.t) * (.64 - Math.sin(night * Math.PI) * .24), q = Math.min(46, w * .075); glow(g, '#f3e6c8', cx, y, q * 3.4, .28); disc(g, lin(g, cx - q, y - q, cx + q, y + q, '#fff8e0', [.5, '#efd9ae'], [1, '#b08a86']), cx, y, q); g.save(); g.beginPath(); g.arc(cx, y, q, 0, 7); g.clip(); disc(g, 'rgb(90 60 95 / .22)', cx + q * .35, y + q * .3, q * .9); g.restore(); }
  if (leg === 5) { const y = ground - 10 - Math.max(0, part - .45) * 150, q = 70, x = v.l + w * .82, a = Math.min(1, Math.max(0, part * 2 - .8)); glow(g, '#ffe6a0', x, y, 330, a); g.globalAlpha = a; disc(g, lin(g, 0, y - q, 0, y + q, '#fffbe8', '#ffc46a'), x, y, q); g.globalAlpha = 1; }
  if (have !== land) { have = land; strips = [0, 1, 2].map(i => strip(land, i)); }
  strips.forEach((c, i) => { let x = -((scroll * speed[i]) % W); x += Math.floor((v.l - x) / W) * W; for (; x < v.r; x += W) g.drawImage(c, x, ground - rise[i] - H + 2, W, H); const under = mix(TONES[land][i], '#0c1632', .35); g.fillStyle = under; g.fillRect(v.l, ground - rise[i], w, rise[i] + 40); g.fillStyle = lin(g, 0, ground - rise[i] - 60, 0, ground - rise[i] + 4, low + '00', low + (i === 2 ? '18' : land === 'fen' ? '99' : '55')); g.fillRect(v.l, ground - rise[i] - 60, w, 64); });
}
export function trackbed(g, v, leg, scroll, day) {
  const land = LEGS[leg].land, w = v.r - v.l, y = 20;
  if (land === 'bridge') { // arches under the line, and the water far below
    g.fillStyle = lin(g, 0, y, 0, v.b, '#22405f', '#0e2038'); g.fillRect(v.l, y, w, v.b - y); for (let i = 0; i < 16; i++) { const wy = y + 34 + i * 11; g.globalAlpha = .28; line(g, '#9fc0c8', 1.3, [v.l + (i * 173 - scroll * (.35 + i * .03) % w + w * 9) % w, wy], [v.l + (i * 173 - scroll * (.35 + i * .03) % w + w * 9) % w + 40 + i * 5, wy]); } g.globalAlpha = 1;
    const p = 210; for (let x = Math.floor((v.l + scroll) / p) * p - scroll; x < v.r + p; x += p) { g.beginPath(); g.rect(x, y, p, v.b - y); g.moveTo(x + 22, v.b); g.lineTo(x + 22, y + 96); g.bezierCurveTo(x + 22, y + 10, x + p - 22, y + 10, x + p - 22, y + 96); g.lineTo(x + p - 22, v.b); g.closePath(); g.fillStyle = lin(g, x, 0, x + p, 0, '#6f8893', [.08, '#a9bdb8'], [.14, '#3b5668'], [.86, '#2b4559'], [1, '#6f8893']); g.fill('evenodd'); }
    box(g, '#c4cfc2', v.l, y + 1, w, 5); box(g, '#2b4559', v.l, y + 6, w, 4);
  } else {
    const [a, b] = { pines: ['#3a4a5a', '#101c36'], fen: ['#3f6070', '#0f2436'], snow: ['#dbe9e6', '#4f7f96'], burnt: ['#6a3a3e', '#160f26'], plain: [day > .5 ? '#a08a7a' : '#4a4a66', '#141c38'] }[land]; g.fillStyle = lin(g, 0, y, 0, y + 90, a, [.3, mix(a, b, .6)], [1, b]); g.fillRect(v.l, y, w, v.b - y);
    for (let i = 0; i < 26; i++) { const d = i / 26, x = v.r - ((scroll * (1 + d) + i * i * .618 * (w + 160)) % (w + 160)) + 60, yy = y + 12 + d * d * 80; g.globalAlpha = .5; if (land === 'snow') shape(g, '#ffffff', [x, yy], [x + 30, yy - 5, x + 70, yy], [x + 30, yy + 3, x, yy]); else line(g, i % 2 ? b : a, 1.4 + d * 2, [x, yy], [x + 26 + d * 30, yy]); } g.globalAlpha = 1;
  }
  for (let x = Math.floor((v.l + scroll) / 17) * 17 - scroll; x < v.r; x += 17) box(g, land === 'snow' ? '#5a4a52' : '#2a1f30', x, y + .6, 10, 3.4); box(g, '#e9dcc0', v.l, y - 1, w, 1.4); box(g, '#6a7a88', v.l, y + .4, w, 1);
}
// telegraph poles, quick and close
export function poles(g, v, scroll) { const p = 640; for (let x = Math.floor((v.l + scroll) / p) * p - scroll; x < v.r + 40; x += p) { box(g, '#0f1a33', x, -150, 5, 175); box(g, '#0f1a33', x - 15, -140, 35, 3.6); box(g, '#0f1a33', x - 11, -128, 27, 3.2); g.globalAlpha = .55; for (const o of [-13, 15]) { g.beginPath(); g.moveTo(x + o, -141); g.quadraticCurveTo(x + p / 2 + o, -112, x + p + o, -141); g.strokeStyle = '#0f1a33'; g.lineWidth = 1; g.stroke(); } g.globalAlpha = 1; } }
export function weather(g, v, leg, part, scroll, t, calm) {
  const L = LEGS[leg], w = v.r - v.l, h = v.b - v.t;
  if (L.rain) { g.beginPath(); for (let i = 0; i < 110; i++) { const x = v.l + ((i * 97.3 - t * 520) % w + w) % w, y = v.t + (i * 53.7 + t * 760) % h; g.moveTo(x, y); g.lineTo(x - 9, y + 15); } g.strokeStyle = 'rgb(190 220 230 / .34)'; g.lineWidth = 1; g.stroke(); }
  if (L.land === 'snow') { g.fillStyle = '#f4fbf6'; for (let i = 0; i < 120; i++) { const x = v.l + ((i * 97.3 - t * (170 + i % 5 * 40)) % w + w) % w, y = v.t + (i * 53.7 + t * (40 + i % 7 * 12) + Math.sin(t + i) * 8) % h, s = 1 + i % 3 * .7; g.globalAlpha = .75; g.fillRect(x, y, s * 1.6, s); } g.globalAlpha = 1; }
  if (L.land === 'burnt') for (let i = 0; i < 34; i++) { const x = v.l + ((i * 97.3 - t * (90 + i % 5 * 30)) % w + w) % w, y = v.b - (i * 53.7 + t * (24 + i % 7 * 9)) % h; g.globalAlpha = .4 + .5 * Math.sin(t * 5 + i) ** 2; g.fillStyle = i % 3 ? '#ff8a4a' : '#ffd27a'; g.fillRect(x, y, 1.8, 1.8); } g.globalAlpha = 1;
  if (L.fog) for (let i = 0; i < 9; i++) { const x = v.l + ((i * 260 - scroll * (.2 + i % 3 * .12)) % (w + 700) + w + 700) % (w + 700) - 350; glow(g, '#9fb4b8', x, -20 - i % 4 * 46, 300, .3, 50); }
}
