// Things that stand beside the tracks: the Blender trees, people, lamps and boats, and the city's buildings, tunnel and fences.
import * as T from './three.js';
import { lit } from './light.js';
import { NOISE, U } from './world.js';
import { clamp, wrap, random, smooth } from './track.js';

export const PLAIN = 1, SHIRT = .75, LEAF = .5, SHINE = .25, WINDOW = .125; // kept in the alpha of every vertex colour; see undercut/blender/scenery.py
const kit = {};
export async function loadScenery() { const g = await new T.GLTFLoader().loadAsync('models/scenery.glb'); g.scene.traverse(o => { if (o.isMesh) kit[o.name] = o.geometry; }); }

// one material for all of it. fade: 1 only near the camera, -1 only far from it, 0 always; from 50 to 40 m the near one fades in over the far one, which then goes
export function kitMat({ fade = 0, cheer = false, roughness = .85 } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness, side: T.DoubleSide }); m.customProgramCacheKey = () => 'kit' + fade + cheer; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); lit(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uRain; varying float vNear;').replace('#include <color_vertex>', `vColor = vec4(color);
      #ifdef USE_INSTANCING_COLOR
        if (vColor.a > .4 && vColor.a < .8) vColor.rgb *= instanceColor.rgb;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vNear = 1.;
      #ifdef USE_INSTANCING
        vec3 at = instanceMatrix[3].xyz; vNear = smoothstep(50., 40., distance(at.xz, cameraPosition.xz));
        if (color.a > .4 && color.a < .6) { float sw = sin(uTime * 1.3 + at.x * .3 + at.z * .2) * (.010 + .03 * uRain) * position.y * position.y * .10 + sin(uTime * 4. + position.x * 3. + position.y * 2.) * .012; transformed.x += sw; transformed.z += sw * .6; }
        ${cheer ? 'transformed.y += max(0., sin(uTime * 7. + at.x * 3.7 + at.z * 5.1)) * .14 * step(.55, fract(at.x * 7.3 + uTime * .05));' : ''}
        ${fade ? `if (vNear ${fade > 0 ? '<= 0.' : '>= 1.'}) transformed *= 0.;` : ''}
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet, uTime; varying float vNear;').replace('#include <color_fragment>', `
      ${fade > 0 ? `{ float d = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); if (d > vNear) discard; }` : ''}
      diffuseColor.rgb *= vColor.rgb * (1. - .22 * uWet);`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, .40, uWet);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vColor.a < .2) totalEmissiveRadiance += vec3(1., .66, .32) * 1.1 * uNight; else if (vColor.a < .3) totalEmissiveRadiance += vColor.rgb * 7. * uNight;'); }; return m;
}

const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), V = new T.Vector3(), up = new T.Vector3(0, 1, 0), C = new T.Color();
function fill(m, list, rnd) { list.forEach(([x, y, z, s = 1, a = 0, c, sy = s], i) => { m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(up, a), V.set(s, sy, s))); if (c) m.setColorAt(i, C.set(c)); }); m.count = list.length; return m; }
// many copies of one thing. spots: [x, y, z, size, turn, colour, height]
export function many(scene, name, spots, mat, shadows = true) { if (!spots.length) return null; const m = fill(new T.InstancedMesh(kit[name], mat, spots.length), spots); m.computeBoundingSphere(); m.castShadow = shadows; scene.add(m); return m; }

// trees: simple ones in blocks, so the ones behind you are skipped, and detailed ones that follow the camera
export class Trees {
  constructor(scene, quality) { this.scene = scene; this.q = quality; this.spots = {}; this.cells = new Map(); this.near = {}; this.at = [1e9, 0]; }
  add(name, x, y, z, s, rnd) { const c = new T.Color().setHSL(.20 + rnd() * .16, .22, .80 + rnd() * .20), o = [x, y, z, s, rnd() * 6.3, '#' + c.getHexString(), s * (.9 + rnd() * .25)]; (this.spots[name] = this.spots[name] || []).push(o); }
  build() {
    const far = kitMat({ fade: this.q ? -1 : 0 }), near = kitMat({ fade: 1 });
    for (const name in this.spots) { const blocks = {}; for (const o of this.spots[name]) { const k = Math.floor(o[0] / 170) + ',' + Math.floor(o[2] / 170); (blocks[k] = blocks[k] || []).push(o); if (this.q) { const c = Math.floor(o[0] / 32) + ',' + Math.floor(o[2] / 32); let e = this.cells.get(c); if (!e) this.cells.set(c, e = []); e.push([name, o]); } }
      for (const k in blocks) many(this.scene, name + '_far', blocks[k], far, this.q > 0); if (this.q) { const m = this.near[name] = new T.InstancedMesh(kit[name], near, 260); m.count = 0; m.frustumCulled = false; m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(260 * 3), 3); this.scene.add(m); } }
  }
  update(eye) {
    if (!this.q || Math.hypot(eye.x - this.at[0], eye.z - this.at[1]) < 5) return; this.at = [eye.x, eye.z]; const got = {}; for (const n in this.near) got[n] = []; const i = Math.floor(eye.x / 32), j = Math.floor(eye.z / 32);
    for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) for (const [n, o] of this.cells.get(a + ',' + b) || []) { const d = Math.hypot(o[0] - eye.x, o[2] - eye.z); if (d < 56) got[n].push([d, o]); }
    for (const n in got) { const m = this.near[n], l = got[n].sort((p, q) => p[0] - q[0]).slice(0, 260).map(e => e[1]); fill(m, l); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.visible = l.length > 0; }
  }
}

// rows of { p: [x, y, z][], extra attributes }, joined into a sheet
export function strip(rows) {
  const n = rows[0].p.length, pos = [], ind = [], more = {};
  for (const r of rows) { for (const p of r.p) pos.push(...p); for (const k in r) if (k !== 'p' && k !== 'gap') (more[k] = more[k] || []).push(...r[k]); }
  for (let i = 0; i < rows.length - 1; i++) { if (rows[i].gap) continue; for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; ind.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); for (const k in more) g.setAttribute(k, new T.Float32BufferAttribute(more[k], more[k].length / (rows.length * n)));
  g.setIndex(ind); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ the city
const touching = (a, b) => { for (const o of [a, b]) for (const [ux, uz] of [[Math.cos(o.a), -Math.sin(o.a)], [Math.sin(o.a), Math.cos(o.a)]]) { const s = q => { const c = corners(q).map(([x, z]) => x * ux + z * uz); return [Math.min(...c), Math.max(...c)]; }, [p0, p1] = s(a), [q0, q1] = s(b); if (p1 < q0 || q1 < p0) return false; } return true; };
export const corners = ({ x, z, w, l, a }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + Math.cos(a) * i * w / 2 + Math.sin(a) * j * l / 2, z - Math.sin(a) * i * w / 2 + Math.cos(a) * j * l / 2]);
const FRONTS = [[.62, .50, .36], [.70, .62, .48], [.50, .30, .22], [.66, .65, .61], [.42, .40, .38], [.60, .46, .40], [.72, .66, .56], [.34, .38, .42]];
// blocks of flats and offices: one box each, with the windows drawn by the shader. taken: places already in use, { x, z, w, l, a }
export function buildings(scene, t, lights, { edge, ground, taken, free, count, sun }) {
  const rnd = random(4242), all = [], put = (x, z, w, l, a, h, style) => { const b = { x, z, w, l, a }; if (!free(x, z)) return false; const c = corners(b); for (let k = 0; k < 4; k++) { const [p, q] = [c[k], c[(k + 1) % 4]]; for (const f of [0, .25, .5, .75]) if (edge(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f) < 3.6) return false; } if (edge(x, z) < 6 || taken.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < 3600 && touching(o, b))) return false;
    taken.push(b); const y = Math.min(...c.map(([p, q]) => ground(p, q))) - 1.5, tone = FRONTS[rnd() * FRONTS.length | 0].map(v => v * (.8 + rnd() * .3)), seed = rnd(); all.push([x, y, z, w, h + 1.5, l, a, seed, style, tone]);
    if (style === 1 && h > 45) all.push([x, y + h + 1.5, z, w * .62, h * .22, l * .62, a, seed, 1, tone]); all.push([x + (rnd() - .5) * w * .4, y + h * (style === 1 && h > 45 ? 1.22 : 1) + 1.5, z + (rnd() - .5) * l * .3, w * .24, 2.6, l * .3, a, seed, 3, [.35, .35, .36]]); if (style !== 1) for (let q = 0; q < 2; q++) all.push([x + (rnd() - .5) * w * .7, y + h + 1.5, z + (rnd() - .5) * l * .7, 1.8, 1.3, 2.6, a, seed, 3, [.5, .5, .5]]);
    const k = h / sun.y, dx = -sun.x * k, dz = -sun.z * k, pts = [...c, ...c.map(([p, q]) => [p + dx, q + dz])]; lights.shade(hull(pts)); return true; };
  for (const sd of [1, -1]) for (let s = 0; s < t.len;) { const i = Math.round(s / t.ds) % t.N, w = 13 + rnd() * 15, l = 12 + rnd() * 8, d = (sd > 0 ? t.wallL : t.wallR)[i] + 5.2 + l / 2, x = t.x[i] + Math.cos(t.a[i]) * d * sd, z = t.z[i] - Math.sin(t.a[i]) * d * sd; s += put(x, z, l, w, t.a[i], 9.9 + 3.3 * (rnd() * 6 | 0), rnd() < .2 ? 2 : 0) ? w * .62 + rnd() * 4 : 5; }
  for (let i = 0, n = 0; i < 5000 && n < count; i++) { const m = rnd() * t.N | 0, r = 22 + rnd() ** 1.4 * 300, a = rnd() * 6.283, x = t.x[m] + Math.cos(a) * r, z = t.z[m] + Math.sin(a) * r, town = smooth(330, 40, Math.hypot(x + 330, z - 190)), tall = rnd() < .25 + town * .5; if (put(x, z, 15 + rnd() * 14, 15 + rnd() * 14, Math.round(rnd() * 4) * Math.PI / 2 + .12, tall ? 30 + rnd() * 40 + town * rnd() * 70 : 11 + rnd() * 22, tall ? rnd() < .7 ? 1 : 2 : rnd() < .7 ? 0 : 2)) n++; }
  const g = new T.InstancedBufferGeometry(), b = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0); g.setIndex(b.index); for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setAttribute('aSize', new T.InstancedBufferAttribute(new Float32Array(all.flatMap(o => [o[3], o[4], o[5], o[7]])), 4)); g.setAttribute('aTone', new T.InstancedBufferAttribute(new Float32Array(all.flatMap(o => [...o[9], o[8]])), 4));
  const mat = new T.MeshStandardMaterial(); mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); lit(s, 'exp(-vB.y * .085)');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSize, aTone; flat varying vec4 vS, vTo; flat varying vec3 vF; varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aSize; vTo = aTone; vB = position * aSize.xyz; vF = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec4 vS, vTo; flat varying vec3 vF; varying vec3 vB; uniform float uWet, uTime; ${NOISE}
      float gGlass; vec3 gLight; vec2 gW; float gap(float x, float a, float b, float w){ float e = w * .75 + 1e-4; return smoothstep(a - e, a + e, x) * smoothstep(b + e, b - e, x); }`).replace('#include <color_fragment>', `
      float side = step(.5, abs(vF.x)), u = mix(vB.x, vB.z, side), wide = mix(vS.x, vS.z, side), up_ = step(.5, vF.y), style = floor(vTo.a + .5), seed = vS.w * 61. + side * 7. + step(0., vF.x + vF.z) * 13.;
      vec3 c = vTo.rgb * (.82 + .30 * fbm(vec2(u, vB.y) * .13 + seed)) ; gGlass = 0.; gLight = vec3(0.); float yy = vB.y - 1.5;
      if (up_ < .5 && style < 2.5) { float bays = max(2., floor(wide / (style > .5 && style < 1.5 ? 1.8 : 3.1) + .5)); vec2 q = vec2((u / wide + .5) * bays, yy < 4. ? yy / 4. : (yy - 4.) / 3.3 + 1.), id = floor(q), f = fract(q); gW = min(vec2(fwidth(u) / wide * bays, fwidth(yy) / 3.4), 1.); float shop = step(yy, 4.);
        if (style > .5 && style < 1.5) { c = mix(vec3(.10, .12, .14), vTo.rgb * .3, .5); gGlass = gap(f.x, .05, .95, gW.x) * gap(f.y, .05, .93, gW.y); } else if (style > 1.5) { gGlass = gap(f.y, .30, .86, gW.y) * gap(f.x, .03, .97, gW.x); c *= .85 + .25 * gap(f.y, .0, .22, gW.y); } else { gGlass = gap(f.x, .27, .73, gW.x) * gap(f.y, .22, .80, gW.y); c *= 1. - .30 * gap(f.y, .13, .20, gW.y) * gap(f.x, .22, .78, gW.x); c *= .9 + .18 * gap(f.y, .93, 1., gW.y); }
        if (shop > .5) { gGlass = gap(f.x, .06, .94, gW.x) * gap(f.y, .12, .74, gW.y); if (f.y > .78 && f.y < .96) c = mix(c, .26 + .20 * cos(vec3(0., 2., 4.) + floor(id.x / 2.) * 2.4 + seed), .8); }
        float px = max(gW.x, gW.y); gGlass = mix(gGlass, .45, smoothstep(.5, 1.4, px)); float h = hash(id + seed), on = mix(step(shop > .5 ? .25 : style > .5 ? .52 : .60, h), .42, smoothstep(.5, 1.4, px)); vec3 lamp = mix(vec3(1., .62, .28), vec3(.75, .88, 1.), step(.72, hash(id * 1.7 + seed)) * step(.5, style));
        gLight = lamp * on * gGlass * uNight * (shop > .5 ? 1.5 : .30 + .75 * hash(id + 9.1)) * (.55 + .45 * smoothstep(1., .2, f.y)); if (shop > .5 && f.y > .78 && f.y < .96) gLight += c * uNight * 1.2 * step(.4, h); c = mix(c, mix(vec3(.30, .36, .42), vec3(.44, .47, .48), h), gGlass); c *= 1. - .5 * smoothstep(.9, 1., max(f.x, 1. - f.x)) * step(1.5, style) * .3; }
      else if (up_ > .5) c = vec3(.20, .20, .205) * (.7 + .5 * noise(vB.xz * 1.5)); c *= .55 + .45 * smoothstep(-.5, 5., yy); diffuseColor.rgb = c * (1. - .25 * uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.88, .5, uWet), .07, gGlass);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .92 * gGlass;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gLight;')
      .replace('#include <normal_fragment_maps>', '{ vec2 i = floor(vec2(vB.x + vB.z, vB.y) * .5); normal = normalize(normal + (vec3(hash(i + 3.), hash(i + 5.), hash(i + 8.)) - .5) * .035 * gGlass); }'); };
  const m = new T.InstancedMesh(g, mat, all.length); all.forEach((o, i) => m.setMatrixAt(i, M.compose(P.set(o[0], o[1], o[2]), Q.setFromAxisAngle(up, o[6]), V.set(o[3], o[4], o[5])))); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); return all.length;
}
function hull(p) { p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = l => { const o = []; for (const q of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; }; return [...half(p), ...half(p.reverse())]; }

// a road tunnel: arched inside, plain outside, with two rows of lamps
export function tunnel(scene, t, at, lights) {
  const [a, b] = t.tunnel, H = 6.4, inner = [], outer = [], lampRows = [[], []], ends = [];
  const sect = i => { const l = t.wallL[i] + .5, r = t.wallR[i] + .5, o = []; for (let k = 0; k <= 14; k++) { const u = Math.PI * k / 14, c = Math.cos(u), s = Math.sin(u); o.push([(c > 0 ? l : r) * Math.sign(c) * Math.abs(c) ** .45, .9 + (H - .9) * s ** .55]); } return [[l, 0], ...o, [-r, 0]]; };
  for (let i = a; i <= b; i++) { const s = sect(i), l = t.wallL[i] + 2, r = t.wallR[i] + 2; inner.push({ p: s.map(([d, y]) => at(i, d, y)), aIn: s.flatMap(([d, y]) => [i * t.ds, y]) }); outer.push({ p: [[-r, -1], [-r, H + 1.1], [-r + .01, H + 1.1], [l - .01, H + 1.1], [l, H + 1.1], [l, -1]].map(([d, y]) => at(i, d, y)) }); [-3.4, 3.4].forEach((d, k) => lampRows[k].push({ p: [at(i, d + .22, H - .14), at(i, d - .22, H - .14)], gap: i % 4 > 1 ? 1 : 0 })); if ((i - a) % 5 === 2) for (const d of [-3.4, 3.4]) { const p = at(i, d, 0); lights.add(p[0], p[2], 5.6, 1.0, [1, .80, .52]); }
    if (i < b) lights.shade([at(i, l), at(i + 1, l), at(i + 1, -r), at(i, -r)].map(p => [p[0], p[2]])); }
  for (const [i, turn] of [[a, 0], [b, 1]]) { const s = sect(i), l = t.wallL[i] + 5, r = t.wallR[i] + 5, face = s.map(([d, y], k) => { const u = k / (s.length - 1), e = u < .12 ? [l, u / .12 * (H + 2.4)] : u > .88 ? [-r, (1 - u) / .12 * (H + 2.4)] : [l + (-r - l) * (u - .12) / .76, H + 2.4]; return { p: [at(i, d, y), at(i, e[0], Math.max(-1, e[1]))] }; }); ends.push(strip(turn ? face : face.map(q => ({ p: q.p.reverse() })))); }
  const inMat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .5 }); inMat.onBeforeCompile = s => { Object.assign(s.uniforms, U); lit(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aIn; varying vec2 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = aIn;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vI; ${NOISE}`).replace('#include <color_fragment>', 'float tile = smoothstep(4.2, 3.9, vI.y), j = max(smoothstep(.04, .0, abs(fract(vI.x / 3.) - .5) * 3. - 1.46), smoothstep(.03, .0, abs(fract(vI.y / 1.05) - .5) * 1.05 - .50)); diffuseColor.rgb = mix(vec3(.16, .155, .15), vec3(.60, .58, .52), tile) * (.7 + .4 * fbm(vI * vec2(.5, 1.3))) * (1. - .45 * j * tile); if (abs(vI.y - 1.9) < .22) diffuseColor.rgb = vec3(.62, .20, .03);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .38, tile);'); };
  const im = new T.Mesh(strip(inner), inMat); im.receiveShadow = true; scene.add(im);
  const outMat = new T.MeshStandardMaterial({ color: 0x8d8a83, roughness: .9, side: T.DoubleSide }); outMat.onBeforeCompile = s => lit(s, '0.'); const om = new T.Mesh(T.mergeGeometries([strip(outer), ...ends]), outMat); om.castShadow = om.receiveShadow = true; scene.add(om);
  scene.add(new T.Mesh(T.mergeGeometries(lampRows.map(strip)), new T.MeshBasicMaterial({ color: new T.Color(5, 3.9, 2.4), side: T.DoubleSide })));
}

// the wire fence on top of the walls. rows are strips along the wall, with aF: metres along it, metres up it
export function fence(scene, rows, mat) {
  const m = new T.MeshStandardMaterial({ color: 0x9aa0a5, roughness: .5, metalness: .6, transparent: true, depthWrite: false, side: T.DoubleSide }); m.onBeforeCompile = s => { lit(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aF; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aF;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; float wire(float x, float w){ float e = fwidth(x), k = smoothstep(.5, 1.2, e); return mix(1. - smoothstep(w, w + e, abs(fract(x) - .5)), w * 2., k); }').replace('#include <color_fragment>', '#include <color_fragment>\nfloat post = wire(vQ.x / 3. + .5, .012), a = max(max(wire((vQ.x + vQ.y) / .16, .05), wire((vQ.x - vQ.y) / .16, .05)) * .55, max(post, wire(vQ.y / .85, .012))); diffuseColor.a = a * .9; if (diffuseColor.a < .02) discard;'); };
  const o = new T.Mesh(strip(rows), m); o.renderOrder = 2; scene.add(o);
}

// soft glows round lamps at night
export function halos(scene, list) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(l => l.slice(0, 3)), 3)); g.setAttribute('aS', new T.Float32BufferAttribute(list.map(l => l[3]), 1));
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...U, uH: { value: 700 } }, vertexShader: 'attribute float aS; uniform float uH, uRain; varying float vA; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float z = max(1., -p.z); gl_PointSize = min(220., aS * (1. + uRain) * uH / z); vA = (.30 + .30 * uRain) * smoothstep(3., 12., z) * smoothstep(520., 120., z); }', fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - r), 2.6); gl_FragColor = vec4(vec3(1., .93, .8) * a * vA, 1.); }' })); m.frustumCulled = false; scene.add(m); return m;
}
