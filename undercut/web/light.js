// Light that isn't the sun: street lights, floodlights, tunnel lamps and headlights, and shadows a long way off.
// Where the lamps shine is worked out once, as a picture of the ground seen from above. Everything then looks itself up in it, so a hundred lamps cost the same as one.
import * as T from './three.js';
import { clamp, wrap, lerp, smooth } from './track.js';

const BEAMS = 6, TOP = 4; // TOP: the brightest the picture can hold
const plain = (r, g, b, a) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const L = { lamps: false, uLampMap: { value: plain(0, 0, 0, 255) }, uShade: { value: plain(255, 255, 255, 255) }, uLampBox: { value: new T.Vector4(0, 0, 1, 1) }, uNight: { value: 0 }, uFocus: { value: new T.Vector3() }, uReach: { value: 85 },
  uBeamP: { value: Array.from({ length: BEAMS }, () => new T.Vector4()) }, uBeamD: { value: Array.from({ length: BEAMS }, () => new T.Vector3(0, 0, 1)) } };
export const LAMPS = `
uniform sampler2D uLampMap, uShade; uniform vec4 uLampBox; uniform float uNight, uReach; uniform vec3 uFocus; uniform vec4 uBeamP[${BEAMS}]; uniform vec3 uBeamD[${BEAMS}];
vec4 lampAt(vec2 p){ vec4 t = texture2D(uLampMap, (p - uLampBox.xy) * uLampBox.zw); return vec4(t.rgb * t.rgb * ${TOP}., t.a); }
vec3 beamsAt(vec3 p, vec3 n){ float s = 0.; for (int i = 0; i < ${BEAMS}; i++) { vec4 b = uBeamP[i]; if (b.w <= 0.) continue; vec3 v = p - b.xyz; float l = length(v); v /= max(l, .1); float c = dot(v, uBeamD[i]);
  s += b.w * smoothstep(.86, .992, c) * smoothstep(.05, -.012, v.y) * (.10 + .90 * max(dot(n, -v), 0.)) * smoothstep(.6, 3.5, l) / (1. + l * l * .006); } return vec3(1., .95, .86) * min(s, 1.6); }`;

// adds all of it to one of three.js's own materials, leaving out what this world doesn't have (L.lamps: any lamps, uNight: headlights). Worlds never share a compiled shader: the old one is thrown away first.
// fade: how quickly lamps lose strength with height (for tall things)
export function lit(s, fade = '1.') {
  const { lamps, ...u } = L; Object.assign(s.uniforms, u);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 q = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      q = instanceMatrix * q;
    #endif
    vLit = (modelMatrix * q).xyz; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit; ${LAMPS}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { vec4 lm = lampAt(vLit.xz); vec3 nW = inverseTransformDirection(normal, viewMatrix), vW_ = normalize(vLit - cameraPosition), rW = reflect(vW_, nW); float k = ${fade};
      float sh = mix(1., texture2D(uShade, (vLit.xz - uLampBox.xy) * uLampBox.zw).r, smoothstep(uReach * .72, uReach * .92, distance(vLit.xz, uFocus.xz)) * k); reflectedLight.directDiffuse *= sh; reflectedLight.directSpecular *= sh;
      float open = mix(1., lm.a, k); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;
      reflectedLight.directDiffuse += (lm.rgb * k * (.34 + .66 * max(nW.y, 0.)) ${L.uNight.value ? '+ beamsAt(vLit, nW)' : ''}) * BRDF_Lambert(material.diffuseContribution);
      ${L.lamps ? `float shiny = pow(1. - material.roughness, 3.), fr = .04 + .96 * pow(1. - max(dot(-vW_, nW), 0.), 5.);
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= open; shiny = max(shiny, material.clearcoat);
      #endif
      if (shiny > .02 && rW.y > .02) { vec2 far = rW.xz / rW.y * 8.; vec2 at = vLit.xz + far; vec3 g = lampAt(at).rgb * (1. - texture2D(uShade, (at - uLampBox.xy) * uLampBox.zw).g); /* the lamps, mirrored: look where the reflection meets lamp height */
        reflectedLight.directSpecular += g * shiny * fr * 6. * smoothstep(70., 20., length(far)) * k; }` : `
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= open;
      #endif
`} }`);
}

export class Lights {
  // lamps: { x, z, h: height, p: strength, c: colour }. roof: is there a tunnel over the road at step i
  constructor(t, night, quality) { L.lamps = !!(night || t.tunnel); this.t = t; this.night = night; this.lamps = []; this.shapes = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); } const pad = 130; Object.assign(this, { x: x0 - pad, z: z0 - pad, w: x1 - x0 + 2 * pad, h: z1 - z0 + 2 * pad, n: quality > 0 ? 1024 : 512 }); }
  add(x, z, h, p, c = [1, .97, .9]) { this.lamps.push({ x, z, h, p, c }); }
  shade(points) { this.shapes.push(points); } // something that blocks the sun, as its shadow on the ground
  bake() {
    const { n, t } = this, sx = n / this.w, sz = n / this.h, sum = new Float32Array(n * n * 3), out = new Uint8Array(n * n * 4).fill(255);
    for (const l of this.lamps) { const r = l.h * 5.5, i0 = Math.max(0, (l.x - r - this.x) * sx | 0), i1 = Math.min(n - 1, (l.x + r - this.x) * sx | 0), j0 = Math.max(0, (l.z - r - this.z) * sz | 0), j1 = Math.min(n - 1, (l.z + r - this.z) * sz | 0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = this.x + (i + .5) / sx - l.x, dz = this.z + (j + .5) / sz - l.z, q = (dx * dx + dz * dz) / (l.h * l.h); if (q > 30) continue; const e = l.p * ((1 + q) ** -1.5) * (1 - q / 30), o = (j * n + i) * 3; sum[o] += e * l.c[0]; sum[o + 1] += e * l.c[1]; sum[o + 2] += e * l.c[2]; } }
    if (t.tunnel) { const [a, b] = t.tunnel; for (let i = a; i <= b; i++) { const v = lerp(1, .03, smooth(0, 7, Math.min(i - a, b - i))); for (let d = -t.wallR[i] - 1; d <= t.wallL[i] + 1; d += .4) for (const f of [0, .5]) { const k = i + f, m = wrap(Math.round(k), t.N), x = lerp(t.x[i], t.x[wrap(i + 1, t.N)], f) + Math.cos(t.a[m]) * d, z = lerp(t.z[i], t.z[wrap(i + 1, t.N)], f) - Math.sin(t.a[m]) * d, o = (((z - this.z) * sz | 0) * n + ((x - this.x) * sx | 0)) * 4; out[o + 3] = Math.min(out[o + 3], v * 255); } } }
    for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.sqrt(clamp(sum[i * 3 + k] / TOP, 0, 1)) * 255;
    const map = new T.DataTexture(out, n, n); map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true;
    const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.fillStyle = '#0ff'; /* red: where the sun is blocked. Green: the lamps themselves, as dots */ for (const s of this.shapes) { g.beginPath(); if (s.length === 3 && !s[0].length) g.arc((s[0] - this.x) * sx, (s[1] - this.z) * sz, s[2] * sx, 0, 7); else s.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - this.x) * sx, (z - this.z) * sz)); g.fill(); }
    g.globalCompositeOperation = 'multiply'; for (const l of this.lamps) { const x = (l.x - this.x) * sx, z = (l.z - this.z) * sz, r = l.h * .22 * sx, c = g.createRadialGradient(x, z, 0, x, z, r); c.addColorStop(0, '#f0f'); c.addColorStop(.35, '#f0f'); c.addColorStop(1, '#fff'); g.fillStyle = c; g.fillRect(x - r, z - r, 2 * r, 2 * r); }
    const shade = new T.CanvasTexture(cv); shade.flipY = false; shade.minFilter = T.LinearFilter; shade.generateMipmaps = false;
    this.map = map; this.sh = shade; L.uLampMap.value = map; L.uShade.value = shade; L.uLampBox.value.set(this.x, this.z, 1 / this.w, 1 / this.h); L.uNight.value = this.night ? 1 : 0;
  }
  beams(list) { L.uBeamP.value.forEach((v, i) => { const b = list[i]; if (b) { v.set(b.x, b.y, b.z, b.p); L.uBeamD.value[i].set(b.dx, b.dy, b.dz).normalize(); } else v.w = 0; }); }
  dispose() { this.map.dispose(); this.sh.dispose(); }
}
