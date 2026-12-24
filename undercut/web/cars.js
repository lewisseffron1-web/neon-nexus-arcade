// The Blender cars in the game: paint and liveries, lights, dents, wheels and missing parts.
import * as T from './three.js';
import { CARS, TYRES } from './sim.js';
import { NOISE } from './world.js';
import { lit } from './light.js';
import { clamp, lerp } from './track.js';

export const PAINTS = [['#d8261c', '#f4f1e8'], ['#1556c8', '#f2c21a'], ['#f5b400', '#17191d'], ['#0e8a5f', '#f3efe2'], ['#ef6a14', '#1d2a52'], ['#6a3fc0', '#b9f03c'], ['#f1f0ea', '#d8261c'], ['#10a5b5', '#ff5c39'], ['#d93f86', '#22262d'], ['#7fb82f', '#0f2f3f'], ['#22262d', '#e8a33a'], ['#8a1f3a', '#e6c9a8']];
// colour, metal, roughness, is it painted (1 main, 2 second colour), light (1 white, 2 red)
const MAT = { paint: ['#ffffff', .25, .32, 1, 0], accent: ['#ffffff', .1, .34, 2, 0], carbon: ['#0c0c0e', .35, .42, 0, 0], black: ['#030303', 0, .9, 0, 0], glass: ['#05070a', .3, .06, 0, 0], tyre: ['#0b0b0b', 0, .88, 0, 0], band: ['#ffffff', 0, .6, 3, 0], rim: ['#1b1c1f', .85, .32, 0, 0], metal: ['#a0a2a6', 1, .28, 0, 0], white: ['#fff6e0', 0, .3, 0, 1], red: ['#c00604', 0, .4, 0, 2], helmet: ['#ffffff', .1, .2, 4, 0] };
const models = {}; let digits = null;

export async function loadCars() {
  digits = numbers(); const load = new T.GLTFLoader();
  await Promise.all(Object.keys(CARS).map(async kind => { const g = await load.loadAsync(`models/${kind}.glb`); g.scene.updateMatrixWorld(true); const parts = models[kind] = {}, by = {};
    g.scene.traverse(o => { if (!o.isMesh) return; let n = o; while (n.parent && n.parent !== g.scene) n = n.parent; (by[n.name] = by[n.name] || { node: n, list: [] }).list.push(o); });
    for (const name in by) { const { node, list } = by[name]; parts[name] = { at: node.position.clone(), geo: T.mergeGeometries(list.map(m => dress(m.geometry, MAT[m.material.name.split('.')[0]]))) }; } }));
}
function dress(g, [c, metal, rough, paint, glow]) {
  const n = g.attributes.position.count, k = new T.Color(c), a = new Float32Array(n * 3), b = new Float32Array(n * 4), ao = new Float32Array(n), src = g.attributes.color; for (let i = 0; i < n; i++) { a.set([k.r, k.g, k.b], i * 3); b.set([metal, rough, paint, glow], i * 4); ao[i] = src ? src.getX(i) : 1; }
  const o = new T.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('aCol', new T.BufferAttribute(a, 3)); o.setAttribute('aMat', new T.BufferAttribute(b, 4)); o.setAttribute('aAO', new T.BufferAttribute(ao, 1)); o.setIndex(g.index); return o;
}
function numbers() { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.font = '900 134px "Undercut Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 10; i++) { x.save(); x.translate((i + .5) * 102.4, 71); x.scale(1.45, 1); x.fillText(i, 0, 0); x.restore(); } const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }

const LIVERY = {
  formula: `
    float mid = smoothstep(.09, .085, ax + max(0., p.z - 2.55) * .0) * step(1.15, p.z) * step(.30, p.y);
    if (uStyle < .5) { b = max(b, mid); b = max(b, sm(.02, -(p.z + .95 - (p.y - .55) * .9))* step(.42, p.y) * step(p.z, .2)); b = max(b, band(p.y - (.50 + p.z * .10), .035) * step(.32, ax) * step(p.z, .35)); }
    else if (uStyle < 1.5) { float q = p.z * .55 + p.y * 1.1 - ax * .5 - .35; b = max(b, sm(.01, -q)); white = band(q - .05, .022); }
    else if (uStyle < 2.5) { b = max(b, band(ax - .13 - max(0., .9 - p.z) * .06, .03) * step(.3, p.y)); b = max(b, sm(.01, p.y - .72) * step(p.z, .1)); b = max(b, sm(.02, .27 - p.y) * step(p.z, .6)); }
    else { float q = clamp((p.z + 1.4) / 3.2, 0., 1.); vec2 g = vec2(p.z + p.x * .4, p.y + p.x) * 13.; vec2 f = fract(g) - .5; b = max(b, sm(.06, (q - .30) * .95 - length(f))); }
    c = mix(c, uB, clamp(b, 0., 1.)); c = mix(c, vec3(.85), white); float cb = step(p.y, .165) * step(p.z, 1.0); if (cb > .5) { c = vec3(.012); rough = .45; metal = .3; coat = .3; }
    vec2 u = vec2(p.x / .22 + .5, (1.89 - p.z) / .34); float k = num(u) * step(.75, n.y) * step(1.4, p.z); c = mix(c, uStyle > 1.5 && uStyle < 2.5 ? uB : lum(c) > .35 ? vec3(.015) : vec3(.9), k);
    if (ax > .15) { vec2 v = vec2((p.z * -sign(p.x)) / .56 + (p.x > 0. ? -.02 : 1.02) + .0, (p.y - .27) / .24); float j = num(v) * step(.35, abs(n.x)); c = mix(c, lum(c) > .35 ? vec3(.015) : vec3(.9), j); }`,
  gt: `
    float side = step(abs(n.y), .62);
    if (uStyle < .5) { b = max(b, band(ax - .12, .10) * step(.3, n.y)); b = max(b, sm(.004, .30 - p.y)); }
    else if (uStyle < 1.5) { float q = p.z * .42 + p.y * .9 - .55; b = max(b, sm(.006, -q)); white = band(q - .04, .018); }
    else if (uStyle < 2.5) { b = max(b, band(p.x - .34, .13) * step(.3, n.y)); b = max(b, band(p.x - .14, .03) * step(.3, n.y)); b = max(b, band(p.y - .5 - p.z * .03, .045) * side); }
    else { float q = clamp((-p.z + 1.6) / 3.6, 0., 1.); vec2 g = vec2(p.z + p.y * .5, p.y * 1.2 + p.x) * 9.; vec2 f = fract(g) - .5; b = max(b, sm(.05, (q - .25) * .95 - length(f))); }
    c = mix(c, uB, clamp(b, 0., 1.)); c = mix(c, vec3(.85), white);
    float seam = max(band(p.z - .70, .006) * step(.22, p.y), band(p.z + .46 - max(0., p.y - .5) * .5, .006) * step(.22, p.y)); seam = max(seam, band(p.y - .22, .006) * step(-.46, p.z) * step(p.z, .7)) * step(ax, 1.2) * side * step(.6, ax); c *= 1. - .85 * seam;
    if (side > .5 && ax > .6) { vec2 q = vec2(p.z - .12, p.y - .52); float disc = sm(.006, .20 - length(q)); c = mix(c, vec3(.9), disc); vec2 v = vec2(q.x * -sign(p.x) / .34 + .5, q.y / .24 + .5); c = mix(c, vec3(.012), num(v)); }
    if (n.y > .7 && ax > .16 && ax < .42 && p.z > .98 && p.z < 1.30) { float s = step(.45, fract(p.z * 22.)); c = mix(vec3(.004), vec3(.03), s); rough = .6; coat = 0.; }
    if (p.z > 1.9) {
      float gr = sm(.006, .47 - abs(p.y - .345) * 3.6 - ax * .28 - .06) ; if (gr > .5 && p.z > 2.15) { vec2 m = abs(fract(vec2(p.x + p.y, p.x - p.y) * 19.) - .5); c = vec3(.004 + .05 * step(.40, max(m.x, m.y))); rough = .7; coat = 0.; }
      if (ax > .66 && p.y > .21 && p.y < .43 && p.z > 2.0) { c = vec3(.005); rough = .8; coat = 0.; }
      float h = .555 + (ax - .72) * .16, in1 = min(.062 - abs(p.y - h) - max(0., .60 - ax) * .8, ax - .50); if (in1 > 0. && p.z > 1.93) { c = vec3(.02); rough = .08; float led = max(band(p.y - h + .030, .007), max(sm(.004, .030 - length(vec2((ax - .64), p.y - h - .008))), sm(.004, .030 - length(vec2(ax - .75, p.y - h - .012))))); glow += vec3(1., .96, .88) * led * (5. + uNight * 14.); } }
    if (p.z < -2.08) { if (p.y < .50) { c = vec3(.012); rough = .5; coat = .2; } float in2 = .040 - abs(p.y - .735); if (in2 > 0. && ax < .86) { c = vec3(.05, .002, .002); rough = .15; float led = band(p.y - .735, .013) + step(.5, ax) * band(abs(p.y - .735) - .026, .006); glow += vec3(1., .02, .01) * led * (1.6 + uNight * .8 + uStop * (7. - uNight * 4.5)); } }`
};
const shaderFor = kind => s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec3 aCol; attribute vec4 aMat; attribute float aAO; uniform float uDent[8]; uniform float uBody; varying vec3 vC, vP, vPN; varying vec4 vM; varying float vAO, vD;
    float h3(vec3 p){ return fract(sin(dot(p, vec3(12.7, 78.2, 37.7))) * 43758.5); }`)
    .replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol; vM = aMat; vAO = aAO; vP = position; vPN = normal; vD = 0.;
    if (uBody > .5) for (int i = 0; i < 8; i++) { float v = uDent[i]; if (v > .02) { float a = float(i) * .7853982; vec3 q = vec3(sin(a) * .95, .45, cos(a) * 2.35); if (i == 1 || i == 7) q.z = 2.0; if (i == 3 || i == 5) q.z = -1.9; vec3 e = (position - q) / vec3(.75, .8, .95); float w = exp(-dot(e, e) * 1.1) * v; vec3 cell = floor(position * 5.5); vec3 j = vec3(h3(cell), h3(cell + 3.), h3(cell + 7.)) - .5; transformed += (-normalize(vec3(sin(a), .12, cos(a))) * .26 + j * .15) * w; vD += w; } }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vC, vP, vPN; varying vec4 vM; varying float vAO, vD; uniform vec3 uA, uB, uBand, uHelmet; uniform float uStyle, uNum, uStop, uLamp, uDirt, uWet; uniform sampler2D uDigits; ${NOISE}
    float gRough, gMetal, gCoat; vec3 gGlow;
    float sm(float w, float v){ float e = fwidth(v) + 1e-5; return smoothstep(-e, e, v); } float band(float v, float w){ return sm(0., w - abs(v)); } float lum(vec3 c){ return dot(c, vec3(.3, .6, .1)); }
    float num(vec2 u){ if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return 0.; float n = uNum, two = step(9.5, n), k; if (two > .5) { float r = step(.5, u.x); k = r > .5 ? mod(n, 10.) : floor(n / 10.); u.x = fract(u.x * 2.); } else { u.x = u.x * 2. - .5; if (u.x < 0. || u.x > 1.) return 0.; k = n; } return textureGrad(uDigits, vec2((k + u.x) / 10., u.y), vec2(dFdx(u.x) / 10., dFdx(u.y)), vec2(dFdy(u.x) / 10., dFdy(u.y))).r; }
    void livery(vec3 p, vec3 n, inout vec3 c, inout float rough, inout float metal, inout float coat, inout vec3 glow){ float ax = abs(p.x), b = 0., white = 0.; ${LIVERY[kind]} }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 c = vC; gRough = vM.y; gMetal = vM.x; gCoat = 0.; gGlow = vec3(0.); int kind = int(vM.z + .5);
      if (kind == 1) { c = uA; gCoat = 1.; if (uBody > .5) livery(vP, normalize(vPN), c, gRough, gMetal, gCoat, gGlow); } else if (kind == 2) { c = uB; gCoat = 1.; } else if (kind == 3) c = uBand; else if (kind == 4) c = uHelmet;
      if (vM.w > 1.5) gGlow += vec3(1., .02, .01) * (.25 + uNight * .5 + uLamp * 9.); else if (vM.w > .5) gGlow += vec3(1., .97, .9) * (.5 + uNight * 5.);
      float grime = uDirt * smoothstep(.35, .75, fbm(vP.zy * 2.2 + vP.x)) * smoothstep(.95, .1, vP.y); c = mix(c, vec3(.14, .11, .08), grime * .7); gRough = mix(gRough, .9, grime); gCoat *= 1. - grime;
      float scratch = clamp(vD * 1.5, 0., 1.) * smoothstep(.46, .60, noise(vP.zy * vec2(3., 38.) + vP.x * 9.) * .6 + noise(vP.xz * 21.) * .4); c = mix(c, vec3(.05, .05, .055), scratch * .85); gRough = mix(gRough, .7, scratch); gCoat *= 1. - scratch;
      diffuseColor.rgb = c * mix(.35, 1., vAO);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gRough, gRough * .55, uWet * .6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vD > .04) { vec3 fl = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(fl, normal) < 0.) fl = -fl; normal = normalize(mix(normal, fl, clamp(vD * 2.2, 0., .9))); }')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gCoat; ')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= mix(.25, 1., vAO);');
  s.fragmentShader = s.fragmentShader.replace('uniform float uStyle,', 'uniform float uBody, uStyle,'); lit(s);
};

// soft dark patch under the car, so it sits on the road even in shade
let patch; const shade = S => { patch = patch || new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main(){ vec2 q = abs(u); float a = smoothstep(1., .55, q.x) * smoothstep(1., .72, q.y); gl_FragColor = vec4(0., 0., 0., a * .62); }' });
  const m = new T.Mesh(new T.PlaneGeometry(S.half * 2.7, 5.9), patch); m.rotation.x = -Math.PI / 2; m.position.y = .015; m.renderOrder = 1; return m; };
export class CarView {
  constructor(kind, paint, style, number, scene, wetU) {
    this.kind = kind; this.S = CARS[kind]; this.g = new T.Group(); this.g.rotation.order = 'YXZ'; this.body = new T.Group(); this.g.add(this.body); this.parts = {}; this.spin = [0, 0, 0, 0]; this.pitch = this.roll = this.sink = 0; this.gone = {}; this.scene = scene;
    const u = this.u = { uA: { value: new T.Color(paint[0]) }, uB: { value: new T.Color(paint[1]) }, uHelmet: { value: new T.Color(paint[1]).lerp(new T.Color('#fff'), .25) }, uBand: { value: new T.Color('#fff') }, uStyle: { value: style }, uNum: { value: number }, uStop: { value: 0 }, uLamp: { value: 0 }, uDirt: { value: 0 }, uWet: wetU, uDent: { value: new Float32Array(8) }, uDigits: { value: digits } };
    const make = body => { const m = new T.MeshPhysicalMaterial({ roughness: .4, clearcoat: 1, clearcoatRoughness: .045 }), f = shaderFor(kind); m.onBeforeCompile = s => { Object.assign(s.uniforms, u, { uBody: { value: body } }); f(s); }; m.customProgramCacheKey = () => 'car-' + kind; return m; };
    this.mat = make(1); this.small = make(0);
    for (const name of ['body', 'glass', 'front', 'rear', 'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const M = models[kind]; if (!M[name]) continue; const o = new T.Group(); o.position.copy(M[name].at); o.rotation.order = 'YXZ';
      const mat = name[0] === 'w' ? this.small : name === 'glass' ? this.small : this.mat, near = new T.Mesh(M[name].geo, mat), far = new T.Mesh((M[name + '_far'] || M[name]).geo, mat); near.castShadow = far.castShadow = true; near.receiveShadow = far.receiveShadow = true; o.add(near, far); o.near = near; o.far = far; (name[0] === 'w' ? this.g : this.body).add(o); this.parts[name] = o; }
    this.wheels = ['FL', 'FR', 'RL', 'RR'].map(k => this.parts['wheel_' + k]); this.g.add(shade(this.S)); scene.add(this.g);
  }
  update(c, t, dt, eye, wet, hideNear) {
    const S = this.S, u = this.u, face = c.a - t.a[c.i], slope = t.slope[c.i], bank = Math.abs(c.d) < 9 ? t.bank[c.i] : 0, H = c.hurt, rough = c.under.some(k => k > 1) ? 1 : c.under.some(k => k === 1) ? .5 : 0, v = Math.abs(c.vx), shake = rough * Math.min(1, v / 30);
    this.g.visible = c.out < 6; this.g.position.set(c.x, c.y, c.z); this.g.rotation.set(-Math.atan(slope * Math.cos(face) + bank * Math.sin(-face) * -1), c.a, Math.atan(bank * Math.cos(face) - slope * Math.sin(face) * -1));
    const f = H.w[0] >= 1 || H.w[1] >= 1, b = H.w[2] >= 1 || H.w[3] >= 1, l = H.w[0] >= 1 || H.w[2] >= 1, r = H.w[1] >= 1 || H.w[3] >= 1, k = Math.min(1, dt * 9);
    this.pitch = lerp(this.pitch, clamp(-c.ax * (this.kind === 'gt' ? .0016 : .0007), -.03, .03) + (f ? .055 : 0) - (b ? .055 : 0), k); this.roll = lerp(this.roll, clamp(-c.ay * (this.kind === 'gt' ? .0022 : .0006), -.05, .05) + (r ? .07 : 0) - (l ? .07 : 0), k);
    const n = performance.now() * .001, q = (Math.sin(n * 71) + Math.sin(n * 113)) * .5; this.body.rotation.set(this.pitch + q * .006 * shake + (Math.random() - .5) * c.jolt * .10, 0, this.roll + Math.sin(n * 93) * .006 * shake + (Math.random() - .5) * c.jolt * .12); this.body.position.y = q * .012 * shake - (S === CARS.formula ? Math.min(.022, v * v * 3e-6) : Math.min(.03, v * v * 4e-6));
    const d = this.g.position.distanceTo(eye), near = d < 38; for (const o of Object.values(this.parts)) { o.near.visible = near; o.far.visible = !near; }
    this.wheels.forEach((o, i) => { this.spin[i] = (this.spin[i] + c.w[i] * dt) % 6.2832; o.rotation.set(this.spin[i], (i < 2 ? c.steer : 0) + (i % 2 ? 1 : -1) * H.w[i] * .16, (i % 2 ? -1 : 1) * H.w[i] * -.14); o.visible = H.w[i] < 1 && !(hideNear && false); });
    this.parts.front.visible = H.front < 1; this.parts.rear.visible = H.rear < 1; if (H.front < 1) this.parts.front.rotation.set(H.front * .035, H.front * .05 * (c.id % 2 ? 1 : -1), H.front * .05);
    u.uBand.value.set(TYRES[c.tyre].color); u.uStop.value = c.brk > .05 ? 1 : 0; u.uLamp.value = c.brk > .05 && this.kind === 'gt' ? .4 : wet > .15 ? (Math.sin(n * 25) > 0 ? 1 : .05) : c.pit ? (Math.sin(n * 14) > 0 ? .7 : 0) : 0; for (let i = 0; i < 8; i++) u.uDent.value[i] = c.dents[i];
    if (c.under.some(k => k > 1) && v > 6) u.uDirt.value = Math.min(1, u.uDirt.value + dt * .10); if (c.pit === 2) u.uDirt.value *= 1 - dt * .4;
  }
  ghost() { this.g.children.at(-1).visible = false; for (const m of [this.mat, this.small]) m.transparent = true; this.g.traverse(o => { o.castShadow = o.receiveShadow = false; }); }
  fade(v) { this.mat.opacity = this.small.opacity = v; }
  dispose() { this.scene.remove(this.g); this.mat.dispose(); this.small.dispose(); }
}
// a loose copy of a part, for wreckage
export function loose(view, name) { const o = view.parts[name], m = new T.Mesh(o.far.geometry, o.far.material); m.castShadow = true; o.getWorldPosition(m.position); o.getWorldQuaternion(m.quaternion); return m; }
