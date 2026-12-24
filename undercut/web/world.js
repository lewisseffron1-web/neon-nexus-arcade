// Everything you see that isn't a car: road, land, sea, trees, buildings, sky and weather.
import * as T from './three.js';
import { PIT, pointAt, heightAt, inPitZone, rel, wrap, clamp, lerp, smooth, random } from './track.js';

export const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;
const SKY = `
uniform vec3 uSun; uniform float uGloom, uTime; uniform vec3 uHigh, uLow, uGlow;
vec3 sky(vec3 d, float clouds){
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uLow, uHigh, pow(h, .46)); c += uGlow * (pow(s, 6.) * .22 + pow(s, 48.) * .4) * (1. - uGloom);
  vec3 grey = mix(vec3(.46,.50,.54), vec3(.27,.31,.36), pow(h, .5)); c = mix(c, grey, uGloom * .93);
  if (clouds > 0. && d.y > .015) { vec2 p = d.xz / (d.y + .12) * 1.5 + uTime * .004; float n = fbm(p) , m = fbm(p * 2.7 + 9.); float k = smoothstep(.62 - uGloom * .42, .92 - uGloom * .30, n + m * .22) * smoothstep(.015, .16, d.y);
    vec3 lit = mix(vec3(1.12,1.08,1.02), vec3(.40,.44,.49), clamp(uGloom * .9 + (n - .55) * .7, 0., 1.)); c = mix(c, lit, k * clouds * .92); }
  c += vec3(1.,.93,.8) * smoothstep(.99935, .99975, s) * 30. * (1. - smoothstep(.1, .5, uGloom)); return c; }`;

const LOOK = [
  { sun: [.50, .60, .42], high: [.075, .24, .62], low: [.52, .72, .90], glow: [1, .82, .55], light: 0xfff0d8, power: 3.7, gloom: .06, fog: .00042, grass: [[.17, .27, .06], [.34, .36, .12]], rock: [.47, .42, .35] },
  { sun: [.62, .44, -.40], high: [.12, .28, .55], low: [.66, .74, .80], glow: [1, .74, .45], light: 0xffe6c4, power: 3.3, gloom: .26, fog: .00125, grass: [[.09, .17, .045], [.20, .25, .08]], rock: [.30, .29, .28] }
];
export const U = { uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uGloom: { value: 0 }, uSun: { value: new T.Vector3() }, uHigh: { value: new T.Color() }, uLow: { value: new T.Color() }, uGlow: { value: new T.Color() }, uFog: { value: new T.Color() } };
const share = s => Object.assign(s.uniforms, U);

// ------------------------------------------------------------------ small geometry helpers
const col = c => new T.Color(c);
export function tint(g, c) { const k = c.isColor ? c : col(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }
const box = (w, h, l, c, x = 0, y = 0, z = 0) => tint(new T.BoxGeometry(w, h, l).translate(x, y + h / 2, z), c);
const pole = (r, h, c, x = 0, y = 0, z = 0, r2 = r, n = 8) => tint(new T.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), c);
function strip(rows, idx) { // rows of { p: [x, y, z][], extra attributes }, joined into a sheet
  const n = rows[0].p.length, pos = [], ind = [], more = {};
  for (const r of rows) { for (const p of r.p) pos.push(...p); for (const k in r) if (k !== 'p' && k !== 'gap') (more[k] = more[k] || []).push(...r[k]); }
  for (let i = 0; i < rows.length - 1; i++) { if (rows[i].gap) continue; for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; ind.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); for (const k in more) g.setAttribute(k, new T.Float32BufferAttribute(more[k], more[k].length / (rows.length * n)));
  g.setIndex(ind); g.computeVertexNormals(); return g;
}

export function makeWorld(renderer, t, k, quality) {
  const scene = new T.Scene(), look = LOOK[k], sea = k === 0, rnd = random(k * 91 + 7), N = t.N, world = { scene, look, track: t };
  const P = (i, d, y = 0) => { i = wrap(i, N); return [t.x[i] + Math.cos(t.a[i]) * d, heightAt(t, i * t.ds, d) + y, t.z[i] - Math.sin(t.a[i]) * d]; };
  U.uSun.value.set(...look.sun).normalize(); U.uHigh.value.setRGB(...look.high); U.uLow.value.setRGB(...look.low); U.uGlow.value.setRGB(...look.glow);
  scene.fog = new T.FogExp2(0xffffff, look.fog);

  // ---- sky, sun and reflections
  const skyMat = c => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { ...U, uClouds: { value: c } }, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float uClouds; ${NOISE}${SKY} void main(){ vec3 v = normalize(d); vec3 c = sky(v, uClouds); if (v.y < 0.) c = mix(sky(vec3(v.x, .001, v.z), 0.), vec3(.10,.12,.08) * (1. - uGloom * .4), smoothstep(0., -.25, v.y)); gl_FragColor = vec4(c, 1.); }` });
  const dome = new T.Mesh(new T.SphereGeometry(10, 40, 24), skyMat(1)); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);
  const envScene = new T.Scene(), envMat = skyMat(1); envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 20), envMat)); envMat.vertexShader = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const pmrem = new T.PMREMGenerator(renderer); let env = null, envAt = -9;
  const sun = new T.DirectionalLight(look.light, look.power); sun.castShadow = quality > 0; const sh = quality > 1 ? 3072 : 1536, R = quality > 1 ? 85 : 60;
  sun.shadow.mapSize.set(sh, sh); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 420 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target);
  const fill = new T.HemisphereLight(0xbcd4ff, 0x4a4a35, .35); scene.add(fill);

  // ---- road
  const road = new T.MeshStandardMaterial({ roughness: .92, metalness: 0 });
  road.onBeforeCompile = s => { share(s); s.uniforms.uLen = { value: t.len };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; varying vec4 vR; varying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvR = aRoad; vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vR; varying vec3 vW; uniform float uTime, uWet, uRain, uLen; ${NOISE}
      float line(float x, float c, float w){ float e = fwidth(x) + 1e-4; return 1. - smoothstep(w * .5 - e * .5, w * .5 + e * .5, abs(x - c)); }
      float gPud, gPaint; vec2 ring(vec2 p, float t){ vec2 i = floor(p), f = fract(p) - .5; float h = hash(i), a = fract(t * (.7 + h * .6) + h * 7.); vec2 o = (vec2(hash(i + 3.), hash(i + 8.)) - .5) * .5; f -= o; float r = length(f); return normalize(f + 1e-4) * sin((r - a * .42) * 62.) * smoothstep(.09, 0., abs(r - a * .42)) * (1. - a); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float d = vR.x, s = vR.y, far = smoothstep(260., 40., length(vW - cameraPosition)), px = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))), fine = mix(.5, noise(vW.xz * 22.), smoothstep(.040, .012, px)) * .6 + mix(.5, noise(vW.xz * 61.), smoothstep(.015, .005, px)) * .4, /* grain fades out before it gets smaller than a pixel */ big = fbm(vW.xz * .11), lane = fbm(vec2(d * 1.3, s * .045));
      vec3 tar = vec3(.092,.092,.097) * (.80 + .30 * big + .22 * (lane - .5)) * (.80 + .40 * mix(.5, fine, far));
      float ld = d - vR.z, rub = exp(-ld * ld / 1.9) * (.55 + .45 * noise(vec2(d * 5., s * .02))) * step(vR.w, .5); tar *= 1. - .42 * rub;
      float crack = smoothstep(.030, .0, abs(fbm(vW.xz * .30) - .5)) * far * .09; tar *= 1. - crack;
      gPaint = 0.; if (vR.w < .5) { gPaint = max(line(d, 6.72, .16), line(d, -6.72, .16));
        float g = s > uLen * .5 ? s - uLen : s; // start line, and a box for every car on the grid
        if (g > -1. && g < 1.2 && abs(d) < 6.6) { vec2 c = floor(vec2(d, g) / .55); gPaint = max(gPaint, mod(c.x + c.y, 2.) * step(-.0, g) * step(g, 1.1)); }
        float q = -g - 8.0, slot = floor(q / 8.); if (q > 0. && slot < 12.) { float sd = mod(slot, 2.) < .5 ? 3.3 : -3.3, f = q - slot * 8.; float bx = abs(d - sd); gPaint = max(gPaint, max(line(f, .3, .14) * step(bx, 1.25), line(bx, 1.2, .12) * step(f, 1.6) * step(.3, f))); } }
      else { float g = s > uLen * .5 ? s - uLen : s; gPaint = max(line(d, -14.4, .14), line(d, -20.9, .12) * step(-125., g) * step(g, 126.)) * step(-190., g) * step(g, 180.); float b = mod(g + 122.25, 20.5); gPaint = max(gPaint, max(line(b, 5.2, .16), line(b, 15.3, .16)) * step(d, -20.9) * step(-25.6, d) * step(-122., g) * step(g, 124.)); }
      gPaint *= .55 + .45 * smoothstep(.25, .6, noise(vW.xz * 3.)) ; tar = mix(tar, vec3(.74), gPaint);
      gPud = uWet * smoothstep(.62 - .30 * uWet, .80 - .24 * uWet, fbm(vW.xz * .16 + 31.) + .10 * rub);
      diffuseColor.rgb = tar * mix(1., .50, uWet) * mix(1., .72, gPud);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.93 - .13 * rub, .55, gPaint), mix(.34, .035, gPud), uWet * (.86 + .14 * gPud));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 b = vec2(noise(vW.xz * 24.) - noise(vW.xz * 24. + vec2(.35, 0.)), noise(vW.xz * 24.) - noise(vW.xz * 24. + vec2(0., .35))) * .42 * smoothstep(.036, .010, max(length(dFdx(vW.xz)), length(dFdy(vW.xz)))) * (1. - uWet * .75) * (1. - gPud); if (uRain > .02 && far > .3) b += (ring(vW.xz * 2.6, uTime * 1.6) + ring(vW.xz * 3.9 + 5., uTime * 1.9)) * uRain * .20 * uWet * far; normal = normalize(normal + (viewMatrix * vec4(b.x, 0., b.y, 0.)).xyz); }`);
  };
  const cols = [-7, -5.2, -3, -1, 1, 3, 5.2, 7], rr = []; for (let i = 0; i <= N; i++) rr.push({ p: cols.map(d => P(i, d)), aRoad: cols.flatMap(d => [d, i * t.ds, t.line[wrap(i, N)], 0]) });
  // pit lane tarmac, from the edge of the road to the garages
  const pr = []; for (let i = Math.ceil(PIT.inn / t.ds); i <= PIT.out / t.ds; i++) { const j = wrap(i, N), w = -t.wallR[j] - .3, c = [0, .25, .5, .75, 1].map(f => lerp(w, -7, f)); pr.push({ p: c.map(d => P(j, d, -.01)), aRoad: c.flatMap(d => [d, wrap(i * t.ds, t.len), 0, 1]) }); }
  const roadMesh = new T.Mesh(T.mergeGeometries([strip(rr), strip(pr)]), road); roadMesh.receiveShadow = true; scene.add(roadMesh);

  // ---- kerbs
  const kerb = []; for (const [flag, sd] of [[t.kerbL, 1], [t.kerbR, -1]]) for (let i = 0; i < N; i++) { if (!flag[i]) continue; const on = flag[(i + 1) % N];
    const ds = sd > 0 ? [7, 7.12, 7.75, 8.4, 8.5] : [-8.5, -8.4, -7.75, -7.12, -7], hs = sd > 0 ? [0, .045, .06, .07, -.05] : [-.05, .07, .06, .045, 0];
    kerb.push({ p: ds.map((d, j) => P(i, d, hs[j])), aKerb: ds.flatMap(d => [Math.abs(d), i * t.ds]), gap: 0 }, { p: ds.map((d, j) => P(i + 1, d, hs[j])), aKerb: ds.flatMap(d => [Math.abs(d), (i + 1) * t.ds]), gap: 1 }); }
  const kerbMat = new T.MeshStandardMaterial({ roughness: .7 }), A = sea ? 'vec3(.70,.035,.03)' : 'vec3(.80,.36,.02)';
  kerbMat.onBeforeCompile = s => { share(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aKerb; varying vec2 vK; varying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvK = aKerb; vW = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vK; varying vec3 vW; uniform float uWet; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat q = fract(vK.y / 4.), e = fwidth(vK.y / 4.); float b = smoothstep(.5 - e, .5 + e, q) - smoothstep(1. - e, 1., q); diffuseColor.rgb = mix(vec3(.72), ${A}, b) * (.62 + .38 * noise(vW.xz * 2.5)) * (1. - .35 * uWet);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.72, .16, uWet);'); };
  const km = new T.Mesh(strip(kerb), kerbMat); km.receiveShadow = true; scene.add(km);

  // ---- land. A grid follows the track near it and turns into hills further away; grass strips beside the road cover the join.
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); }
  const pad = 420, cell = quality > 0 ? 7 : 10; x0 -= pad; z0 -= pad; x1 += pad; z1 += pad; const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
  const H = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
  const F = (x, z) => H(x, z) * .55 + H(x * 2.1, z * 2.1) * .27 + H(x * 4.3, z * 4.3) * .13 + H(x * 9, z * 9) * .05;
  const wild = sea ? (x, z) => { const land = F(x * .006 + 3, z * .006) * 46 - 8 + smooth(-150, -900, x) * 60 + smooth(500, 900, z) * 40 * smooth(100, -300, x), shore = 58 + F(z * .008, 4) * 50 - 18; return lerp(land, -12, smooth(shore - 34, shore + 26, x)); }
    : (x, z) => { const cx = (x + 370) / 620, cz = (z - 20) / 640, r = Math.hypot(cx, cz); return 14 + F(x * .005 + 8, z * .005) * 60 + smooth(.55, 1.6, r) * (90 + 170 * F(x * .0035, z * .0035 + 5)) + (z > 150 ? 12 : 0) * smooth(150, 400, z); };
  const hgt = new Float32Array((nx + 1) * (nz + 1)), edge = new Float32Array(hgt.length), pos = new Float32Array(hgt.length * 3), S = 4;
  for (let j = 0, q = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, q++) {
    const x = x0 + i * cell, z = z0 + j * cell; let best = 1e12, bi = 0, sw = 0, sy = 0; for (let m = 0; m < N; m += S) { const dx = t.x[m] - x, dz = t.z[m] - z, d = dx * dx + dz * dz, w = 1 / (d * d * d + 1); sw += w; sy += w * t.y[m]; if (d < best) { best = d; bi = m; } }
    const sd = (x - t.x[bi]) * Math.cos(t.a[bi]) - (z - t.z[bi]) * Math.sin(t.a[bi]), dist = Math.sqrt(best), e = dist - (sd > 0 ? t.wallL[bi] : t.wallR[bi]), base = sy / sw;
    edge[q] = e; const y = hgt[q] = e < 2 ? base - 1.3 : lerp(base - .15, wild(x, z), smooth(4, sea ? 60 : 80, e)); pos.set([x, y, z], q * 3);
  }
  const at = (v, x, z) => { const fx = clamp((x - x0) / cell, 0, nx - .01), fz = clamp((z - z0) / cell, 0, nz - .01), i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, o = j * (nx + 1) + i; return lerp(lerp(v[o], v[o + 1], u), lerp(v[o + nx + 1], v[o + nx + 2], u), w); };
  world.ground = (x, z) => at(hgt, x, z);
  const ind = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ind.push(a, b, a + 1, a + 1, b, b + 1); }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(pos, 3)); lg.setAttribute('aTrap', new T.BufferAttribute(new Float32Array(hgt.length), 1)); lg.setIndex(ind); lg.computeVertexNormals();
  const verge = []; for (const sd of [1, -1]) for (let i = 0; i <= N; i++) { const j = wrap(i, N), s = rel(j * t.ds, t.len), w = sd > 0 ? t.wallL[j] : t.wallR[j], pit = sd < 0 && s > PIT.inn + 4 && s < PIT.out - 4, far = Math.min(w + 7, t.curve[j] * sd > 0 ? .93 / Math.abs(t.curve[j]) : 99);
    const c = pit ? [w, w + .1, w + .2, w + .4, w + 1, w + 7] : [7, 7 + (w - 7) * .25, 7 + (w - 7) * .5, 7 + (w - 7) * .75, w + .4, far], trap = c.map((d, m) => t.trap === 'gravel' && !pit && m > 1 && m < 4 && Math.abs(t.curve[j]) > .004 && t.curve[j] * sd < 0 ? 1 : 0);
    const row = c.map((d, m) => P(j, sd * d, m === 5 ? -1.0 : m === 0 ? -.012 : -.02)); if (sd > 0) verge.push({ p: row, aTrap: trap, gap: i === N ? 1 : 0 }); else verge.push({ p: row.reverse(), aTrap: trap.reverse(), gap: i === N ? 1 : 0 }); }
  const land = new T.MeshStandardMaterial({ roughness: 1 }), g3 = v => `vec3(${v.map(n => n.toFixed(3))})`;
  land.onBeforeCompile = s => { share(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTrap; varying float vT; varying vec3 vW, vN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvT = aTrap; vW = transformed; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vT; varying vec3 vW, vN; uniform float uWet; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      float far = smoothstep(150., 15., length(vW - cameraPosition)), a = fbm(vW.xz * .035), b = noise(vW.xz * 1.7), c = mix(.5, noise(vW.xz * 13.) * .5 + noise(vW.xz * 37.) * .5, far);
      vec3 grass = mix(${g3(look.grass[0])}, ${g3(look.grass[1])}, smoothstep(.25, .75, a * .8 + b * .2)) * (.62 + .76 * c);
      vec3 rock = ${g3(look.rock)} * (.55 + .7 * fbm(vec2(vW.x + vW.z, vW.y * 3.) * .22)) * (.8 + .4 * c); grass = mix(rock, grass, smoothstep(.70, .86, normalize(vN).y + (a - .5) * .12));
      ${sea ? 'vec3 sand = vec3(.62,.52,.36) * (.8 + .4 * c); grass = mix(sand, grass, smoothstep(-1.4, .9, vW.y + (a - .5) * 2.));' : 'grass = mix(grass, vec3(.13,.095,.055) * (.6 + .8 * c), smoothstep(.45, .65, fbm(vW.xz * .09 + 4.)) * .65);'}
      vec3 grit = vec3(.50,.43,.33) * (.50 + 1. * mix(.5, noise(vW.xz * 9.) * .4 + noise(vW.xz * 31.) * .6, far)) * (.86 + .28 * smoothstep(.3, .7, sin(vW.x * 1.3 + vW.z * 1.7 + b * 3.) * .5 + .5) * far);
      diffuseColor.rgb = mix(grass, grit, smoothstep(.35, .65, vT + (b - .5) * .35)) * (1. - .38 * uWet);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., .55, uWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 p = vW.xz * 7.; float n0 = noise(p); normal = normalize(normal + (viewMatrix * vec4(noise(p + vec2(.4, 0.)) - n0, 0., noise(p + vec2(0., .4)) - n0, 0.)).xyz * .55 * far); }'); };
  const lm = new T.Mesh(lg, land), vm = new T.Mesh(strip(verge), land); lm.receiveShadow = vm.receiveShadow = true; scene.add(lm, vm);

  // ---- sea
  if (sea) {
    const g = new T.PlaneGeometry(2600, 3200, 130, 160).rotateX(-Math.PI / 2).translate(1250, -2.2, 0), a = g.attributes.position, dp = new Float32Array(a.count); for (let i = 0; i < a.count; i++) dp[i] = -2.2 - at(hgt, a.getX(i), a.getZ(i));
    g.setAttribute('aDeep', new T.BufferAttribute(dp, 1));
    scene.add(new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...U, uDens: { get value() { return scene.fog.density; }, set value(v) {} } }, vertexShader: 'attribute float aDeep; varying float vD; varying vec3 vW; void main(){ vD = aDeep; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying float vD; varying vec3 vW; uniform vec3 uFog; uniform float uDens, uRain; ${NOISE}${SKY}
      void main(){ vec3 v = vW - cameraPosition; float l = length(v); v /= l; float near = 1. / (1. + l * .012), t = uTime; vec2 p = vW.xz;
        vec2 n = vec2(0.); for (int i = 0; i < 4; i++) { float f = float(i), k = .09 * pow(2.1, f), a = .9 / (1. + f * .6); vec2 q = p * k + vec2(t * (.5 + f * .2), -t * (.32 + f * .17)) * (f < 1.5 ? 1. : -1.2); float h = noise(q); n += vec2(noise(q + vec2(.3, 0.)) - h, noise(q + vec2(0., .3)) - h) * a * mix(1., near, f * .3); }
        vec3 N = normalize(vec3(-n.x * .62, 1., -n.y * .62)), r = reflect(v, N); r.y = abs(r.y); float fr = .02 + .98 * pow(1. - max(dot(-v, N), 0.), 5.);
        vec3 deep = mix(vec3(.008,.095,.155), vec3(.05,.09,.11), uGloom), shallow = mix(vec3(.03,.36,.36), vec3(.12,.22,.22), uGloom); vec3 c = mix(shallow, deep, smoothstep(0., 6., vD)); c *= .8 + .5 * max(dot(N, uSun), 0.);
        c = mix(c, sky(r, 0.), clamp(fr, 0., .85)); c += vec3(1.,.9,.7) * pow(max(dot(r, uSun), 0.), 380.) * 14. * (1. - uGloom);
        float foam = smoothstep(.75, .0, vD + sin(t * .8 + noise(p * .08) * 9.) * .35) * smoothstep(.35, .7, noise(p * .9 + t * .25)); c = mix(c, vec3(.85), foam * .8);
        c = mix(uFog, c, exp(-uDens * uDens * l * l)); gl_FragColor = vec4(c, 1.); }` })));
  }

  // ---- walls
  const conc = [], rail = [], boards = [], props = [], WALL = 1.05;
  const wallAt = (i, sd) => (sd > 0 ? t.wallL : t.wallR)[wrap(i, N)];
  for (const sd of [1, -1]) for (let i = 0; i <= N; i++) { const s = rel(i * t.ds, t.len), garage = sd < 0 && s > PIT.from + 25 && s < PIT.to - 15, w = wallAt(i, sd), last = i === N || garage, m = sd > 0 ? 1 : -1;
    const prof = sea || Math.abs(s) < 330 ? [[0, 0], [.06, .5], [.08, WALL], [.34, WALL], [.36, 0]] : [[.0, .30], [-.05, .42], [.05, .52], [-.05, .62], [0, .76], [.08, .76], [.08, .30]];
    let row = prof.map(([o, h]) => P(i, m * (w + o), h)); if (sd < 0) row = row.reverse(); (sea || Math.abs(s) < 330 ? conc : rail).push({ p: row, gap: last ? 1 : 0, aWall: prof.flatMap(() => [i * t.ds, sd]) });
    if (!sea && Math.abs(s) >= 330 && i % 2 === 0) { const p = P(i, m * (w + .16)); props.push(box(.12, .8, .12, 0x6d7072, p[0], p[1], p[2])); } }
  const pw = []; for (let i = Math.ceil(PIT.from / t.ds); i <= PIT.to / t.ds; i++) pw.push({ p: [[-.22, 0], [-.2, WALL], [.2, WALL], [.22, 0]].map(([o, h]) => P(i, PIT.wall + o, h)), aWall: [0, 0, 0, 0].flatMap(() => [i * t.ds + 1000, 0]) });
  const joined = rows => { const by = {}; for (const r of rows) (by[r.p.length] = by[r.p.length] || []).push(r); return T.mergeGeometries(Object.values(by).map(strip_)); };
  const strip_ = rows => { for (let i = 0; i < rows.length - 1; i++) { const a = rows[i].p[0], b = rows[i + 1].p[0]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 8) rows[i].gap = 1; } return strip(rows); };
  const wallMat = new T.MeshStandardMaterial({ roughness: .85, side: T.DoubleSide }); wallMat.onBeforeCompile = s => { share(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWall; varying vec2 vA; varying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvA = aWall; vW = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vA; varying vec3 vW; uniform float uWet; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat j = smoothstep(.03, .0, abs(fract(vA.x / 4.) - .5) * 4. - 1.985); diffuseColor.rgb = mix(vec3(.60,.60,.58), ${sea ? 'vec3(.80,.80,.78)' : 'vec3(.52)'}, .5) * (.70 + .42 * fbm(vec2(vA.x, vW.y * 2.) * .8)) * (1. - .5 * j) * (1. - .3 * uWet);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.85, .42, uWet);'); };
  const railMat = new T.MeshStandardMaterial({ color: 0xa9adb0, roughness: .42, metalness: .75, side: T.DoubleSide });
  const cm = new T.Mesh(T.mergeGeometries([joined(conc), strip(pw)]), wallMat); cm.castShadow = cm.receiveShadow = true; scene.add(cm); if (rail.length) { const m = new T.Mesh(joined(rail), railMat); m.castShadow = m.receiveShadow = true; scene.add(m); }

  // ---- signs: boards on the walls, and 150 / 100 / 50 m markers before the big braking zones
  const ads = [['LS ARCADE', '#10131a', '#ffffff'], ['UNDERCUT', '#e2e6e2', '#14161a'], ['NIMBUS NINE', '#2f7fd6', '#ffffff'], ['BLOCK ARENA', '#3c7a2c', '#ffffff'], ['SALTLINE TYRES', '#f0b90a', '#14161a'], ['PINEFALL', '#12473a', '#e9f3dc'], ['BOX BOX BOX', '#c8281e', '#ffffff'], ['150', '#f4f4f0', '#14161a'], ['100', '#f4f4f0', '#14161a'], ['50', '#f4f4f0', '#14161a']];
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1280; const cx = cv.getContext('2d'); ads.forEach(([w, b, f], i) => { cx.fillStyle = b; cx.fillRect(0, i * 128, 1024, 128); cx.fillStyle = f; cx.font = '800 118px "Undercut Condensed", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; if (i > 6) { cx.save(); cx.translate(512, i * 128 + 70); cx.scale(6, 1); cx.fillText(w, 0, 0); cx.restore(); } else { cx.save(); cx.translate(512, i * 128 + 70); cx.scale(1.7, 1); cx.fillText(w, 0, 0, 570); cx.restore(); } });
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const sign = (p0, p1, h0, h1, row) => { const g = new T.BufferGeometry(), a = [p0[0], p0[1] + h0, p0[2]], b = [p1[0], p1[1] + h0, p1[2]], c = [p1[0], p1[1] + h1, p1[2]], d = [p0[0], p0[1] + h1, p0[2]], v0 = 1 - (row + 1) / 10 + .002, v1 = 1 - row / 10 - .002;
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, v0, 1, v0, 1, v1, 0, v1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); boards.push(g); };
  for (let s = -300, n = 0; s < t.len - 320; s += sea ? 15 : 17, n++) for (const sd of [1, -1]) { const i = Math.round(s / t.ds), c = t.curve[wrap(i, N)] * sd, main = Math.abs(rel(s, t.len)) < 320; if (sd < 0 && inPitZone(t, s)) continue; if (!main && c > -.004 && (n * 7 + (sd > 0 ? 3 : 0)) % 11 > 1) continue; const row = (main ? Math.floor(n / 3) : Math.floor(n / 2)) % 7, L = Math.round(11 / t.ds), a = P(i, sd * (wallAt(i, sd) - .10)), b = P(i + L, sd * (wallAt(i + L, sd) - .10)), mid = P(i + (L >> 1), sd * (wallAt(i + (L >> 1), sd))); if (Math.hypot((a[0] + b[0]) / 2 - mid[0], (a[2] + b[2]) / 2 - mid[2]) > .5) continue; sd > 0 ? sign(a, b, .12, 1.0, row) : sign(b, a, .12, 1.0, row); }
  for (let i = 0; i < N; i++) { const c = Math.abs(t.bend[i]); if (c < .014 || Math.abs(t.bend[wrap(i - 1, N)]) >= .014) continue; let clear = true; for (let q = 4; q < 60; q++) if (Math.abs(t.bend[wrap(i - q, N)]) > .016) clear = false; if (!clear) continue; [150, 100, 50].forEach((m, r) => { const j = i - Math.round(m / t.ds), sd = t.bend[i] > 0 ? -1 : 1, s = wrap(j, N) * t.ds; if (sd < 0 && inPitZone(t, s)) return; const a = P(j, sd * 9.2), b = P(j, sd * 10.7); sd > 0 ? sign(b, a, .7, 1.9, 7 + r) : sign(a, b, .7, 1.9, 7 + r); const q = P(j + 1, sd * 9.95); props.push(box(.1, 1.9, .1, 0x333538, q[0], q[1] - .03, q[2])); }); }
  const pt = (s, d) => pointAt(t, s, d), put = (g, s, d, y = 0) => { const p = pt(s, d); return g.rotateY(p.a).translate(p.x, p.y + y, p.z); };

  // ---- start gantry, pit building, grandstands
  props.push(put(box(.5, 6.6, .5, 0x2b2e33), 6, 11), put(box(.5, 6.6, .5, 0x2b2e33), 6, -9.6), put(box(21.4, 1.3, .8, 0x15181d), 6, .7, 6.1));
  const L1 = pt(5.55, 7), L2 = pt(5.55, -7); sign([L1.x, L1.y, L1.z], [L2.x, L2.y, L2.z], 6.2, 7.3, 1);
  const lampMat = Array.from({ length: 5 }, () => new T.MeshBasicMaterial({ color: 0x220404 })); lampMat.forEach((m, i) => { for (const y of [5.35, 5.8]) { const g = new T.Mesh(new T.CylinderGeometry(.19, .19, .1, 16).rotateX(Math.PI / 2), m), p = pt(5.45, 2.2 - i * 1.1); g.position.set(p.x, p.y + y, p.z); g.rotation.y = p.a; scene.add(g); } }); props.push(put(box(6.4, 1.1, .3, 0x08090b), 5.7, 0, 5.05));
  world.lights = n => lampMat.forEach((m, i) => m.color.setRGB(...(i < n ? [9, .25, .12] : [.05, .01, .01])));
  const tones = [0xc8281e, 0x2f7fd6, 0xf0b90a, 0x1f8a5b, 0xe06a1b, 0x7a4fc4, 0xe9e9e4, 0x18a3b8, 0xd14b8f, 0x8fbf3f, 0x4a5a7a, 0xb8895a];
  for (let i = 0; i < 12; i++) { const s = -112 + i * 20.5, d = -PIT.garage; props.push(put(box(9, 4.6, 20.3, 0xd9dad6, d - 9, 0, 0), s, 0), put(box(.3, 3.2, 13, 0x0b0c0e, d - 4.45, 0, 0), s, 0), put(box(.34, .55, 20.3, tones[i], d - 4.45, 3.6, 0), s, 0), put(box(8, 3.2, 20.4, 0x1c2a36, d - 9.6, 4.6, 0), s, 0), put(box(12, .35, 20.5, 0xf2f2ee, d - 8, 7.8, 0), s, 0), put(box(1.2, 1.1, 2.2, 0x9a2018, d - 3.6, 0, 7), s, 0), put(box(.9, .9, .9, 0x33363b, d - 3.4, 0, -7.4), s, 0)); }
  const seats = [], stand = (s, d, len, rows, sd) => { for (let r = 0; r < rows; r++) { props.push(put(box(.95, .5 + r * .55, len, r % 2 ? 0xb9bcc0 : 0xa8abb0, sd * (d + r * .95), 0, 0), s, 0)); for (let q = -len / 2 + .5; q < len / 2 - .4; q += .62) if (rnd() < .82) { const p = pt(s + q, sd * (d + r * .95)); seats.push([p.x, p.y + .5 + r * .55, p.z, p.a + (sd > 0 ? -1 : 1) * Math.PI / 2]); } }
    const w = rows * .95; props.push(put(box(w + 2.5, .22, len + 1, 0xf2f2ee, sd * (d + w / 2 - .6), rows * .55 + 3.6, 0), s, 0)); for (const q of [-len / 2, -len / 6, len / 6, len / 2]) props.push(put(box(.3, rows * .55 + 3.7, .3, 0x4b4f55, sd * (d + w - .4), 0, q), s, 0)); };
  stand(-70, 17, 58, 12, 1); stand(-5, 17, 58, 12, 1); stand(60, 17, 58, 12, 1);
  { // one more stand on the outside of the slowest corner
    let slow = 0; for (let i = 0; i < N; i++) if (Math.abs(rel(i * t.ds, t.len)) > 420 && Math.abs(t.curve[i]) > Math.abs(t.curve[slow])) slow = i; const sd = t.curve[slow] > 0 ? -1 : 1, i = wrap(slow + 45, N); if (Math.abs(t.curve[i]) < .01) stand(i * t.ds, wallAt(i, sd) + 4, 40, 8, sd); }
  const man = T.mergeGeometries([new T.BoxGeometry(.42, .62, .26).translate(0, .62, 0), new T.SphereGeometry(.13, 6, 5).translate(0, 1.07, 0)]), crowdMat = new T.MeshStandardMaterial({ roughness: .9 }); crowdMat.onBeforeCompile = s => { share(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += max(0., sin(uTime * 7. + instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 5.1)) * .12 * step(.6, fract(instanceMatrix[3].x * 7.3 + uTime * .05));'); };
  const M = new T.Matrix4(), Q = new T.Quaternion(), V3 = T.Vector3, up = new V3(0, 1, 0), C = new T.Color(); const crowd = new T.InstancedMesh(man, crowdMat, seats.length); seats.forEach(([x, y, z, a], i) => { crowd.setMatrixAt(i, M.compose(new V3(x, y, z), Q.setFromAxisAngle(up, a), new V3(1, .9 + rnd() * .2, 1))); crowd.setColorAt(i, C.set(rnd() < .4 ? tones[rnd() * 12 | 0] : [0xe8e4da, 0x2a2d33, 0x8a9099, 0xd9b48a, 0x37506e][rnd() * 5 | 0])); }); scene.add(crowd);

  // ---- trees and towns, in blocks so the ones behind you are skipped
  const cone = (r, h, y, c, n = 7) => tint(new T.ConeGeometry(r, h, n).translate(0, y + h / 2, 0), c), blob = (r, x, y, z, c) => tint(new T.IcosahedronGeometry(r, 1).translate(x, y, z), c);
  const kinds = sea ? [ // cypress, umbrella pine, palm, bush
    [cone(.95, 7.5, .8, 0x24401f, 8), cone(.7, 5, 2.4, 0x2c4c25, 8), pole(.16, 1, 0x4d3a28)], [pole(.22, 5.2, 0x5a4330, 0, 0, 0, .15), blob(2.1, 0, 5.9, 0, 0x33562a).scale(1.25, .62, 1.25).translate(0, 2.2, 0), blob(1.4, 1.2, 4, .5, 0x3c6330).scale(1.1, .6, 1.1).translate(0, 3, 0)],
    [pole(.17, 6.4, 0x7d6549, 0, 0, 0, .12), ...Array.from({ length: 9 }, (_, i) => tint(new T.ConeGeometry(.34, 3.1, 4).scale(1, 1, .22).rotateX(1.95 + (i % 2) * .28).translate(0, 6.2, 1.25).rotateY(i * .698), i % 2 ? 0x3f6b2c : 0x4d7a33))], [blob(1.0, 0, .55, 0, 0x3b5d2a), blob(.7, .8, .4, .3, 0x4a6b30)]
  ] : [[cone(2.3, 3.6, 1.5, 0x173021), cone(1.85, 3.4, 3.5, 0x1b3826), cone(1.35, 3.2, 5.6, 0x20412b), cone(.8, 2.8, 7.7, 0x274b31), pole(.24, 2, 0x3f2e20)], [cone(1.7, 4.2, 1.8, 0x1a3423, 6), cone(1.2, 4, 4.6, 0x203e2a, 6), cone(.65, 3.4, 7.8, 0x284a32, 6), pole(.2, 2.4, 0x45321f)], [pole(.2, 4, 0x6a5a48, 0, 0, 0, .12), blob(1.9, 0, 5, 0, 0x4a5f26), blob(1.4, 1.1, 4.1, .4, 0x566b2a), blob(1.2, -1, 4.4, -.5, 0x3f5522)], [blob(.8, 0, .4, 0, 0x27402a), blob(.6, .7, .3, .2, 0x314c30)]];
  const plain = g => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }, treeGeo = kinds.map(k => { const g = T.mergeGeometries(k.map(plain)); return g; });
  const leaf = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }); leaf.onBeforeCompile = s => { share(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uRain; varying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y; float sw = sin(uTime * 1.3 + instanceMatrix[3].x * .3 + instanceMatrix[3].z * .2) * (.012 + .03 * uRain) * position.y * position.y * .12; transformed.x += sw; transformed.z += sw * .6;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= (.75 + .75 * smoothstep(0., 7., vH));'); };
  const blocks = {}, drop = (k, x, z, s) => { const y = at(hgt, x, z); if (sea && y < -1) return; const key = Math.floor(x / 190) + ',' + Math.floor(z / 190); ((blocks[key] = blocks[key] || {})[k] = blocks[key][k] || []).push([x, y - .15, z, s]); };
  const count = (sea ? 2600 : 11000) * [.35, .7, 1][quality]; for (let i = 0, made = 0; i < count * 4 && made < count; i++) { let x = lerp(x0 + 10, x1 - 10, rnd()), z = lerp(z0 + 10, z1 - 10, rnd()); if (i % 5 < (sea ? 1 : 3)) { const q = rnd() * N | 0, p = P(q, (rnd() < .5 ? 1 : -1) * (16 + rnd() ** 1.6 * 110)); x = p[0]; z = p[2]; } const e = at(edge, x, z); if (e < (sea ? 12 : 5) || sea && x > 20 && Math.abs(z) < 130 || Math.abs(z) < 150 && x > -48 && x < 40) continue; const clump = F(x * .012 + 40, z * .012); if (clump < (sea ? .50 : .33) || rnd() > (e < 90 ? 1 : .45)) continue; made++; const r = rnd(); drop(sea ? (r < .34 ? 0 : r < .72 ? 1 : 3) : (r < .5 ? 0 : r < .82 ? 1 : r < .92 ? 2 : 3), x, z, .8 + rnd() * .75); }
  if (sea) for (let s = 150; s < 330; s += 9) { const p = pt(s, 17.5 + rnd() * 2); drop(2, p.x, p.z, .9 + rnd() * .3); } if (sea) for (let s = -310; s < -110; s += 10) { const p = pt(s, 18 + rnd() * 2); drop(2, p.x, p.z, .9 + rnd() * .3); }
  for (const b of Object.values(blocks)) for (const kk in b) { const l = b[kk], m = new T.InstancedMesh(treeGeo[kk], leaf, l.length); l.forEach(([x, y, z, s], i) => { m.setMatrixAt(i, M.compose(new V3(x, y, z), Q.setFromAxisAngle(up, rnd() * 6.3), new V3(s, s * (.9 + rnd() * .25), s))); m.setColorAt(i, C.setHSL(.25 + rnd() * .1, .15, .82 + rnd() * .16)); }); m.computeBoundingSphere(); m.castShadow = quality > 0; m.receiveShadow = false; scene.add(m); }
  const houses = []; if (sea) { const tone = [0xe9d3b0, 0xe6b98c, 0xf1e6d2, 0xd99a78, 0xeccb8f, 0xcf8a6a]; for (let i = 0; i < 900 && houses.length < 210 * (quality ? 1 : .6); i++) { const a = rnd(), x = a < .5 ? lerp(-230, 5, rnd()) : lerp(-900, -640, rnd()), z = a < .5 ? lerp(430, 640, rnd()) : lerp(-200, 420, rnd()), y = at(hgt, x, z); if (at(edge, x, z) < 22 || y < 1) continue; if (houses.some(h => (h[0] - x) ** 2 + (h[1] - z) ** 2 < 190)) continue; houses.push([x, z]); const w = 7 + rnd() * 5, l = 7 + rnd() * 6, h = 5 + rnd() * 7, r = rnd() * 6.3, g = [box(w, h + 5, l, tone[rnd() * 6 | 0], 0, -5, 0), tint(new T.ConeGeometry(Math.hypot(w, l) / 2 * 1.06, 2.4, 4, 1).rotateY(Math.PI / 4).scale(w / Math.hypot(w, l) * 1.42, 1, l / Math.hypot(w, l) * 1.42).translate(0, h + 1.2, 0), 0xa84f32)];
      for (let f = 1; f < h - 1.5; f += 2.6) for (const q of [-.28, .28]) for (const [ox, oz, bx, bz] of [[w / 2, q * l, .1, 1.1], [-w / 2, q * l, .1, 1.1], [q * w, l / 2, 1.1, .1], [q * w, -l / 2, 1.1, .1]]) g.push(box(bx, 1.4, bz, 0x2b4a52, ox, f, oz)); for (const e of g) props.push(e.rotateY(r).translate(x, y, z)); }
    for (let i = 0; i < 26; i++) { const x = 95 + rnd() * 260, z = -380 + rnd() * 900, r = rnd() * 6.3, s = .8 + rnd() * 1.6; for (const g of [box(2.6, 1.2, 8, 0xf4f4f0, 0, -.5, 0), box(1.7, 1.1, 3.2, 0x27333d, 0, .7, -.6), box(1.8, .2, 3.6, 0xf4f4f0, 0, 1.8, -.6), ...(i % 2 ? [pole(.07, 9, 0xd8d8d4, 0, .6, .8), tint(new T.ConeGeometry(2.1, 7.5, 3, 1).scale(.05, 1, 1).translate(0, 5.6, -.6), 0xf6f3ea)] : [])]) props.push(g.scale(s, s, s).rotateY(r).translate(x, -2.2, z)); } }
  else for (let i = 0; i < 14; i++) { const x = lerp(x0 + 200, x1 - 200, rnd()), z = lerp(z0 + 200, z1 - 200, rnd()); if (at(edge, x, z) < 16) continue; const y = at(hgt, x, z), r = rnd() * 6.3; for (const g of [box(8, 5, 6, 0x6b4a30, 0, -1.5, 0), tint(new T.ConeGeometry(6.4, 3.4, 4).rotateY(Math.PI / 4).scale(1.1, 1, .85).translate(0, 5.1, 0), 0x3b3f40), box(1.2, 1.2, .1, 0xffd27a, 2, 1, 3.02), box(1.2, 1.2, .1, 0xffd27a, -2, 1, 3.02)]) props.push(g.rotateY(r).translate(x, y, z)); }
  // tyre stacks where cars are most likely to hit the wall
  for (let i = 0; i < N; i += 1) { const c = t.curve[i], sd = c > 0 ? -1 : 1; if (Math.abs(c) < .012 || inPitZone(t, i * t.ds)) continue; const p = P(i, sd * (wallAt(i, sd) - .42)); props.push(tint(new T.CylinderGeometry(.44, .44, 1.0, 9).translate(p[0], p[1] + .5, p[2]), (i >> 1) % 3 ? 0x15161a : 0xe9e9e4)); }
  // people on the pit wall, and a footbridge half way round
  { let s = t.len * .5; for (let q = 0; q < 200; q++) if (Math.abs(t.curve[wrap(Math.round((s + q * 4) / t.ds), N)]) < .002) { s += q * 4; break; } const i = Math.round(s / t.ds), wl = wallAt(i, 1) + 2, wr = wallAt(i, -1) + 2; props.push(put(box(wl + wr, 2.2, 2.6, 0x1c2026, (wl - wr) / 2, 6.4, 0), s, 0), put(box(1.6, 6.6, 3, 0x9a9ea3, wl, -.2, 0), s, 0), put(box(1.6, 6.6, 3, 0x9a9ea3, -wr, -.2, 0), s, 0)); const a = pt(s - 1.34, 9), b = pt(s - 1.34, -9); sign([a.x, a.y, a.z], [b.x, b.y, b.z], 6.6, 8.4, 0); }
  const propMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .72 }); propMat.onBeforeCompile = s => { share(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .35, uWet);').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. - .22 * uWet;'); };
  const big = new T.Mesh(T.mergeGeometries(props.map(g => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; })), propMat); big.castShadow = big.receiveShadow = true; scene.add(big);
  const bm = new T.Mesh(T.mergeGeometries(boards), new T.MeshStandardMaterial({ map: tex, roughness: .55, side: T.DoubleSide })); bm.receiveShadow = true; scene.add(bm);

  // ---- every frame
  const fogDry = new T.Color(), fogWet = new T.Color(.40, .44, .48), sunCol = new T.Color(look.light);
  world.update = (dt, eye, rain, wet, focus) => {
    U.uTime.value += dt; U.uWet.value = wet; U.uRain.value = rain; const want = clamp(Math.max(look.gloom, Math.min(1, rain * 1.6), wet * .45), 0, 1), g = U.uGloom.value = envAt < -5 ? want : U.uGloom.value + clamp(want - U.uGloom.value, -dt * .06, dt * .06);
    if (Math.abs(g - envAt) > .07) { envAt = g; const n = pmrem.fromScene(envScene, .02); if (env) env.dispose(); env = n; scene.environment = env.texture; }
    scene.environmentIntensity = .95 - .15 * g; fogDry.setRGB(...look.low).lerp(fogWet, g); scene.fog.color.copy(fogDry); U.uFog.value.copy(fogDry); scene.fog.density = lerp(look.fog, k ? .0036 : .0026, rain);
    sun.intensity = look.power * (1 - smooth(.12, .85, g) * .90); sun.color.copy(sunCol).lerp(fogWet, g * .5);
    const f = focus || eye, st = R * 2 / sh * 8; sun.target.position.set(Math.round(f.x / st) * st, f.y, Math.round(f.z / st) * st); sun.position.copy(U.uSun.value).multiplyScalar(210).add(sun.target.position);
  };
  world.dispose = () => { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); if (o.isInstancedMesh) o.dispose(); }); tex.dispose(); if (env) env.dispose(); pmrem.dispose(); sun.shadow.map && sun.shadow.map.dispose(); };
  return world;
}
