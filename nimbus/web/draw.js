/* How Nimbus Nine looks. Rust builds the ground and says where the Blender models stand (render.rs), and this draws them:
   clouds in a small picture, then everything else in light brighter than a screen can show, then glow, sunbeams and the final colours.
   The kinds of triangle and what their extra numbers mean are listed at the top of render.rs, and the models in nimbus/blender/kit.py. */
window.Draw = (() => {
  'use strict';
  // one look per course. Colours are linear light: horizon, middle and top of the sky, sun glow, cloud shade, cloud top, sunlight, light from the sky, grass tint
  const c = (...v) => v.map(x => Math.pow(x, 2.2));
  const LOOKS = [
    [c(1, .80, .56), c(.66, .72, .82), c(.20, .40, .70), [1.3, .72, .28], c(.62, .52, .62), c(1, .88, .74), [2.75, 1.85, 1.02], [.44, .52, .74], [1.02, .86, .74]],
    [c(.82, .93, .98), c(.42, .71, .94), c(.10, .37, .78), [.9, .8, .55], c(.60, .74, .88), c(1, 1, 1), [2.45, 2.25, 1.85], [.50, .66, .92], [1, 1, 1]],
    [c(.42, .47, .66), c(.17, .26, .50), c(.04, .08, .24), [.30, .40, .55], c(.13, .18, .34), c(.44, .53, .74), [.72, .92, 1.36], [.27, .37, .66], [.60, .80, .98]]
  ];
  // models that move in the wind, and the ones big enough to throw a shadow worth drawing
  const PLANTS = /^(oak|birch|blossom|pine|palm|bush|reeds|tuft|pampas|flowers|fern)/, TREES = /^(oak|birch|blossom|pine|palm)/, SHADOW = /^(oak|birch|blossom|pine|palm|bush|rock|crystal|bench|sign|bag|marker|lantern|fence|peg|pampas|heron)/;
  const HEAD = `#version 300 es
    precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow;
    uniform vec3 pal[9], sun, eye; uniform float time, night; uniform sampler2D speck;
    vec4 rnd(ivec2 p) { return texelFetch(speck, p & 255, 0); }
    float ns(vec2 p) { vec2 i = floor(p), f = p - i; return texture(speck, (i + f * f * (3. - 2. * f) + .5) / 256.).r; } // smooth bumps that fade out where they'd be finer than a pixel
    float fbm(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 7.) * .27 + ns(p * 4.3 + 3.) * .14 + ns(p * 8.7) * .09; }
    vec3 sky(vec3 d) { float h = max(d.y, 0.); vec3 k = mix(pal[0], pal[1], smoothstep(0., .22, h)); k = mix(k, pal[2], smoothstep(.12, .75, h));
      float s = max(dot(d, sun), 0.); return k + pal[3] * (pow(s, 40.) * .30 + pow(s, 6.) * .18); }
    vec3 haze(vec3 k, vec3 w, float away) { vec3 v = (w - eye) / away; return mix(k, sky(normalize(vec3(v.x, .03, v.z))), 1. - exp(-pow(away / 760., 1.5))); }`;
  // light on the ground and on everything that stands on it
  const LIGHT = `
    uniform vec4 ball, box; uniform mat4 light; uniform sampler2DShadow shade; uniform vec2 texel, size; uniform int fine; uniform sampler2D lamps; uniform sampler3D puffs;
    float lit(vec3 w, vec3 n) { // how much sun gets here, from 0 in full shadow to 1
      vec3 q = (light * vec4(w + n * .12, 1.)).xyz * .5 + .5; float s = 0.; float drift = .70 + .30 * smoothstep(.38, .52, textureLod(puffs, vec3((w.xz + time * vec2(2.2, 1.3)) * .0024, .3), 0.).r); if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1.) return drift; q.z -= .0011;
      if (fine == 0) s = texture(shade, q);
      else { float a = rnd(ivec2(gl_FragCoord.xy)).r * 6.283; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) * 2.1; for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.), t = float(i) * 2.39996; s += texture(shade, vec3(q.xy + m * vec2(cos(t), sin(t)) * r * texel, q.z)); } s /= 9.; }
      vec3 d = ball.xyz - w; float t = dot(d, sun); // the ball's own shadow
      return drift * s * (1. - .8 * step(0., t) * smoothstep(ball.w * 1.25, ball.w * .55, length(d - sun * t))); }
    // lanterns and crystals, and how open the sky is: low is how far this point is above the ground
    vec3 glow(vec3 w, float low) { vec3 l = texture(lamps, (w.xz - box.xy + .5) / box.zw).rgb; return (vec3(1., .56, .22) * l.r * 2.6 * exp(-abs(low - 1.2) * .35) + vec3(.16, .62, .95) * l.b * 1.5 * exp(-low * .8)) * (night > .5 ? 1. : .10); }
    float open(vec3 w, float low) { return mix(texture(lamps, (w.xz - box.xy + .5) / box.zw).g, 1., clamp(low * .5, 0., 1.)); }
    vec3 rough(vec2 p) { float a = ns(p * .11), b = ns(p * .9); return mix(vec3(.030, .092, .018), vec3(.080, .170, .032), a * .65 + b * .35) * pal[8]; }
    float drift(vec2 p) { return night > .5 ? smoothstep(.40, .62, fbm(p * .16 + 3.) + .10 * ns(p * 2.1)) : 0.; } // where snow lies`;
  const SHADERS = {
    // the sea of clouds and the towers on the horizon, walked through step by step. Light in rgb, and how much of what's behind shows through
    cloud: [`#version 300 es
      uniform vec3 R, U, F; out vec3 d; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); d = F + R * p.x + U * p.y; gl_Position = vec4(p, 1., 1.); }`, `${HEAD}
      in vec3 d; out vec4 o; uniform sampler3D puffs; uniform vec4 land; uniform int steps;
      float top(vec2 p) { vec2 q = p + time * vec2(1.6, .8), a = max(max(land.xy - p, p - land.zw), 0.); float away = length(a);
        return -58. + textureLod(puffs, vec3(q * .0017, .13), 0.).r * 34. + textureLod(puffs, vec3(q * .0060, .41), 0.).g * 13. + (smoothstep(.53, .72, textureLod(puffs, vec3(q * .00062, .77), 0.).r) * 135. + smoothstep(.45, .8, textureLod(puffs, vec3(q * .0019, .27), 0.).g) * 34.) * smoothstep(150., 700., away); }
      // lumps, coarser and coarser with distance, so they never turn to noise
      float dens(vec3 p, float gap, float t) { vec3 q = p * vec3(.0085, .0105, .0085) + time * vec3(.008, -.004, .004); float m = log2(1. + t * .007), n = textureLod(puffs, q, m).g * .70 + textureLod(puffs, q * 2.9, m + 1.2).g * .30; return clamp((n - .36 - gap * .026) * 2.6, 0., 1.); }
      void main() { vec3 v = normalize(d); o = vec4(0., 0., 0., 1.); if (v.y > .30) return;
        float stop = v.y < 0. ? min(3200., (-100. - eye.y) / v.y) : min(3200., (125. - eye.y) / max(v.y, 1e-4)), t = 34. * (1. + .5 * rnd(ivec2(gl_FragCoord.xy)).g), ahead = max(dot(v, sun), 0.), back = sky(vec3(0., .03, 0.)).r; vec3 far = sky(normalize(vec3(v.x, .02, v.z))), L = vec3(0.);
        float phase = .72 + .9 * pow(ahead, 5.) + 1.5 * pow(ahead, 34.);
        for (int i = 0; i < steps && t < stop; i++) { vec3 p = eye + v * t; float h = top(p.xz), gap = p.y - h, go = max(4., t * .024) * 44. / float(steps);
          if (gap > 14.) { t += max((gap - 12.) * .75, go); continue; }
          float k = dens(p, gap, t); if (k > .01) {
            vec3 q = p + sun * 16.; float deep = max(top(q.xz) - q.y + 4., 0.), k2 = clamp((textureLod(puffs, (p + sun * 9.) * vec3(.0085, .0105, .0085) + time * vec3(.008, -.004, .004), log2(1. + t * .007) + 1.).g - .52 - gap * .026) * 2.6, 0., 1.), bright = exp(-deep * .050 - k2 * 1.5), up = smoothstep(-26., 8., gap);
            vec3 col = pal[4] * mix(.55, 1.05, up) + (pal[5] * .34 + pal[6] * .30) * bright * phase * mix(.6, 1., up); float a = 1. - exp(-k * go * .085); col = mix(col, far, 1. - exp(-pow(t / 1500., 1.4)));
            L += col * a * o.a; o.a *= 1. - a; if (o.a < .015) { o.a = 0.; break; } }
          t += go; }
        o.rgb = L; }`],
    sky: [`#version 300 es
      uniform vec3 R, U, F; out vec3 d; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); d = F + R * p.x + U * p.y; gl_Position = vec4(p, 1., 1.); }`, `${HEAD}
      in vec3 d; out vec4 o; uniform sampler2D clouds; uniform vec2 dots;
      void main() { vec3 v = normalize(d), k = sky(v); float s = max(dot(v, sun), 0.);
        if (night > .5 && v.y > 0.) { // stars, a moon and northern lights
          vec3 g = floor(v * 170.); float st = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5); k += step(.9965, st) * smoothstep(.55, .1, length(fract(v * 170.) - .5)) * smoothstep(.04, .3, v.y) * (.5 + 40. * (st - .9965) * 8.);
          float a = atan(v.x, v.z); vec3 au = vec3(0.); for (int i = 0; i < 3; i++) { float f = float(i), bend = a * (2.6 + f) + ns(vec2(a * 2.5 + f * 9., time * .05)) * 2.2, base = .20 + .10 * f + .07 * sin(bend + f), up = v.y - base, rays = .35 + .65 * ns(vec2(bend * 9., time * .22 + f * 5.)); au += rays * smoothstep(-.01, .06, up) * exp(-max(up, 0.) * (7. - f)) * mix(vec3(.04, .75, .38), vec3(.34, .10, .72), smoothstep(.02, .24, up)) * (.95 - .25 * f); }
          k += au * smoothstep(-.6, .5, sin(a + 1.2)) * .85; vec3 m = v - sun * dot(v, sun); float r = length(m) / .032; if (s > .9 && r < 1.) k = mix(vec3(1.5, 1.7, 2.1) * (.75 + .25 * ns(m.xy * 160.)), k, smoothstep(.9, 1., r)); }
        else k += pal[3] * smoothstep(.99955, .99975, s) * 34.;
        if (v.y > .015) { // high, thin clouds
          vec2 p = v.xz / (v.y + .16) * 1.25 + time * vec2(.004, .0025); float a = fbm(p * vec2(.8, 1.5)), b = fbm(p * vec2(.8, 1.5) + sun.xz * .16), m = smoothstep(.48, .80, a) * smoothstep(.03, .22, v.y);
          k = mix(k, mix(pal[4], pal[5] * 1.25, clamp(.66 + (a - b) * 3., 0., 1.)) + pal[3] * pow(s, 9.) * .5, m * .62); }
        vec4 q = texture(clouds, gl_FragCoord.xy / dots); o = vec4(k * q.a + q.rgb, 1.); }`],
    shade: [`#version 300 es
      layout(location=0) in vec3 p; layout(location=3) in vec3 X; layout(location=4) in vec3 Y; layout(location=5) in vec3 Z; layout(location=6) in vec3 O; uniform mat4 light; uniform float big; void main() { vec3 q = p * big; gl_Position = light * vec4(O + X * q.x + Y * q.y + Z * q.z, 1.); }`, `#version 300 es
      precision mediump float; void main() {}`],
    // the Blender models
    kit: [`${HEAD}
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec3 X; layout(location=4) in vec3 Y; layout(location=5) in vec3 Z; layout(location=6) in vec3 O; layout(location=7) in vec4 T;
      uniform mat4 vp; uniform float big; uniform vec2 wind; uniform int plant; out vec3 w, N, P; out vec4 C, tint; out float low;
      void main() { vec3 q = p * big; P = q; w = O + X * q.x + Y * q.y + Z * q.z; low = max(w.y - O.y, 0.); C = vec4(c.rgb * c.rgb, c.a); tint = T; N = normalize(X * (n.x / dot(X, X)) + Y * (n.y / dot(Y, Y)) + Z * (n.z / dot(Z, Z)));
        if (plant > 0 && c.a > .4 && c.a < .6) { float gust = .55 + .45 * sin(time * .9 + dot(O.xz, vec2(.05, .07))), flutter = sin(time * 3.1 + w.x * 1.7 + w.z * 1.3) + .6 * sin(time * 5.3 + w.z * 2.9 + w.y); w.xz += (wind * .030 * gust + vec2(.7, .5) * flutter * .016) * min(low * (plant > 1 ? .24 : .6), 1.8); }
        gl_Position = vp * vec4(w, 1.); }`, `${HEAD} ${LIGHT}
      in vec3 w, N, P; in vec4 C, tint; in float low; out vec4 o; uniform int plant, mode;
      void main() { vec3 n = normalize(N), v = eye - w, k; float away = length(v), kind = C.a; v /= away;
        if (mode == 2) { // falling water: streaks sliding down, thinner at the sides and gone at the bottom
          float x = P.x / (1. - P.y * .5), y = pow(-P.y, .6), a = ns(vec2(x * 17., y * 5. - time * 1.5)) * .6 + ns(vec2(x * 37., y * 9. - time * 2.3)) * .4; o = vec4(haze(pal[5] * (pal[7] * .8 + pal[6] * .34), w, away), smoothstep(.5, .32, abs(x)) * smoothstep(1., .35, -P.y) * smoothstep(.22, .62, a + .18 * (1. + P.y)) * .85); return; }
        if (plant > 1) { // thin out a tree that stands between you and the ball, or right in front of you
          vec3 a = ball.xyz - eye; float t = clamp(dot(w - eye, a) / dot(a, a), 0., .93), clear = min(smoothstep(.7, 2.1, distance(w, eye + a * t)), smoothstep(1.5, 5., away)) * 1.05; if (rnd(ivec2(gl_FragCoord.xy)).b > clear) discard; }
        if (kind > .2 && kind < .3) { o = vec4(haze(C.rgb * (night > .5 ? 5.5 : 1.6), w, away), 1.); return; } // lamps and crystals
        vec3 col = C.rgb; if (kind > .4 && kind < .8) col *= tint.rgb; bool leaf = kind > .4 && kind < .6; if (leaf && dot(n, v) < -.3) n = -n;
        if (tint.a > 0.) { vec3 face = normalize(cross(dFdx(w), dFdy(w))); float s = smoothstep(.68, .94, n.y * .62 + ns(w.xz * 2.3 + w.y * 1.7) * .52 + (leaf ? dot(C.rgb, vec3(.42)) - .16 : 0.)) * tint.a; col = mix(col, vec3(.56, .64, .78) * (leaf ? .30 + 1.1 * C.g : 1.), s); }
        float s = lit(w, n), d = dot(n, sun), sees = open(w, low); vec3 lamp = glow(w, low);
        if (leaf) { float dapple = .84 + .32 * ns(w.xz * 3.7 + w.y * 2.9), in_ = clamp(C.g * 2.2, 0., 1.); k = col * dapple * ((pal[7] * (.66 + .30 * n.y) * sees + lamp) * 1.25 + pal[6] * (smoothstep(-.45, 1., d) * .74 * mix(.30, 1., s) + pow(max(dot(-v, sun), 0.), 3.) * .55 * in_ * s)); }
        else if (mode == 1) { // the ball: dimples in rows, and a soft shine
          vec3 a = abs(P), q = normalize(P); vec2 g = a.x > a.y && a.x > a.z ? P.yz / a.x : a.y > a.z ? P.xz / a.y : P.xy / a.z; g = atan(g) * 7.; g.x += .5 * mod(floor(g.y), 2.); vec2 h = fract(g) - .5; float near = smoothstep(14., 4., away), pit = smoothstep(.44, .30, length(h)) * near; vec3 side = normalize(cross(n, vec3(.3, 1., .2))); n = normalize(n + (side * h.x + cross(n, side) * h.y) * .55 * pit);
          k = tint.rgb * (pal[7] * (.80 + .20 * n.y) + lamp + pal[6] * max(dot(n, sun) * .85 + .15, 0.) * s * .42) * (1. - .10 * pit) + pal[6] * pow(max(dot(reflect(-sun, n), v), 0.), 60.) * .35 * s; k += .05 * tint.rgb; }
        else { float gloss = kind < .1 ? 1. : 0., f = pow(1. - max(dot(n, v), 0.), 5.); vec3 r = reflect(-v, n), up = sky(normalize(vec3(r.x, abs(r.y), r.z))) * (r.y < 0. ? .35 : 1.);
          k = col * ((pal[7] * (.66 + .34 * n.y) * sees + lamp) * (1. - .7 * gloss) + pal[6] * max(d, 0.) * s * .62 * (1. - .6 * gloss)) + up * mix(vec3(.03 + .25 * f) * .35, col * (.62 + .38 * f), gloss) * mix(.6, 1., sees) + pal[6] * pow(max(dot(reflect(-sun, n), v), 0.), mix(28., 90., gloss)) * mix(.05, .9, gloss) * s; }
        o = vec4(haze(k, w, away), 1.); }`],
    // blades of grass, on a grid that travels with the camera. The ground picture says how high they grow
    grass: [`${HEAD}
      uniform mat4 vp; uniform vec4 box; uniform vec2 wind, mid; uniform float cell, reach; uniform int side; uniform sampler2D ground; out vec3 w; out vec2 K; out float T;
      void main() { ivec2 id = ivec2(gl_InstanceID % side, gl_InstanceID / side) - side / 2 + ivec2(floor(mid / cell)); vec4 r = rnd(id), r2 = rnd(id + ivec2(91, 37)); vec2 p = (vec2(id) + r.xy) * cell, g = p - box.xy; gl_Position = vec4(2., 2., 2., 1.);
        if (any(lessThan(g, vec2(0.))) || any(greaterThan(g, box.zw - 1.))) return; vec3 at = texture(ground, (g + .5) / box.zw).xyz; float away = distance(eye.xz, p), gone = smoothstep(reach, reach * .62, away) , tall; if (gone <= 0.) return;
        if (at.y < 0.) return; float clump = ns(p * .55); tall = smoothstep(0., .9, at.y) * (.07 + .34 * clump * clump + .12 * r.z) * (night > .5 ? .75 : 1.) * gone;
        int v = gl_VertexID; float t = float(v / 2) * .5, across = v == 4 ? 0. : float(v % 2) * 2. - 1.; float a = r.w * 6.283, wide = .0105 * (1. + away * .07) * (1. - t * .6);
        vec2 face = vec2(cos(a), sin(a)), lean = (vec2(-face.y, face.x) * (r2.x - .3) * .8 + wind * .10 * (.6 + .6 * sin(time * 1.6 + dot(p, vec2(.35, .28)) + ns(p * .3) * 3.)) + .05 * sin(time * 4.3 + r2.yz * 9.)) * tall * t * t;
        w = vec3(p.x + face.x * across * wide + lean.x, at.x - .004 + tall * t * (1. - .25 * dot(lean, lean) / max(tall * tall, 1e-4)), p.y + face.y * across * wide + lean.y); K = vec2(t, r2.w); T = smoothstep(.0, .5, at.y); gl_Position = vp * vec4(w, 1.); }`, `${HEAD} ${LIGHT}
      in vec3 w; in vec2 K; in float T; out vec4 o;
      void main() { vec3 v = eye - w; float away = length(v), s = lit(w, vec3(0., .3, 0.)); v /= away; float row = w.x * .38 + w.z * .92, stripe = smoothstep(-.16, .16, sin(row * .52)); vec3 a = mix(mix(vec3(.128, .285, .042), vec3(.178, .352, .056), stripe) * pal[8] * 1.02, rough(w.xz) * 1.25, T) * (.78 + .44 * K.y);
        a = mix(a, vec3(.66, .76, .92), drift(w.xz) * smoothstep(.2, .9, K.x) * .8); a *= mix(.42, 1.5, K.x);
        vec3 k = a * (pal[7] * open(w, 0.) + glow(w, 0.) + pal[6] * (max(sun.y, .35) * .62 + pow(max(dot(-v, sun), 0.), 3.) * .7 * K.x) * s); o = vec4(haze(k, w, away), 1.); }`],
    main: [`${HEAD}
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 x; layout(location=3) in vec2 kw;
      uniform mat4 vp; out vec3 w, N; out vec4 X; flat out int K; out float W;
      void main() { K = int(kw.x + .5); W = kw.y; w = p; N = n; X = x; if (K == 3) w.y += x.y + fract(x.x + time * .22) * (x.z - x.y); gl_Position = vp * vec4(w, 1.); }`, `${HEAD} ${LIGHT}
      in vec3 w, N; in vec4 X; in float W; flat in int K; out vec4 o; uniform float putt; uniform vec2 pin; uniform sampler2D before, deep; uniform mat4 was; uniform int mirror;
      // look along the reflection through the last picture, to see trees and hills in the water
      vec4 seen(vec3 at, vec3 r) { float t = .6 + .5 * rnd(ivec2(gl_FragCoord.xy)).r; for (int i = 0; i < 26; i++) { vec3 p = at + r * t; vec4 q = was * vec4(p, 1.); if (q.w < .2) break; vec2 uv = q.xy / q.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break;
          float z = textureLod(deep, uv, 0.).r, far = 2. * 1800. * .2 / (1800.2 - (z * 2. - 1.) * 1799.8), thick = 1. + t * .16; if (far < q.w && far > q.w - thick && z < 1.) { vec2 e = smoothstep(vec2(0.), vec2(.10), uv) * smoothstep(vec2(1.), vec2(.90), uv); return vec4(textureLod(before, uv, 0.).rgb, e.x * e.y); } t *= 1.22; } return vec4(0.); }
      void main() { vec3 n = normalize(N), v = eye - w, k; float away = length(v); v /= away;
        if (K == 3) { o = vec4(pal[5] * 1.4, .30 * smoothstep(X.y, X.y + 14., w.y) * smoothstep(X.z, X.z - 14., w.y)); return; }
        if (K == 2) { float d = dot(n, sun) * .5 + .5; o = vec4(pow(X.rgb, vec3(2.2)) * (1. + .45 * d) * (night > .5 ? .92 : 1.12) + .20 * pow(max(dot(reflect(-sun, n), v), 0.), 40.), X.a); return; }
        vec3 face = normalize(cross(dFdx(w), dFdy(w))); if (dot(face, v) < 0.) face = -face;
        vec3 a; float s, near = smoothstep(46., 7., away);
        if (K == 5) { // the side and underside of an island
          float y = X.x + (ns(w.xz * 1.6) - .5) * .5, grass = smoothstep(.95, .55, y), earth = smoothstep(3.1, 1.9, y + ns(w.xz * .7) * .8), band = ns(vec2(w.y * .9 + ns(w.xz * .15) * 1.6, 7.5)), chip; { vec2 q = abs(face.y) > .75 ? w.xz : abs(face.x) > abs(face.z) ? w.zy : w.xy; chip = ns(q * 1.3) * .5 + ns(q * vec2(2.6, 4.1)) * .3 + ns(q * 9.) * .2; }
          vec3 stone = mix(vec3(.17, .145, .125), vec3(.42, .355, .29), band) * (.70 + .60 * chip); stone = mix(stone, vec3(.09, .14, .04), smoothstep(.55, .8, ns(w.xz * .33 + w.y * .4)) * smoothstep(-.1, .5, face.y + .2) * .7);
          a = mix(mix(stone, vec3(.17, .092, .045) * (.7 + .7 * ns(w.xz * 3. + w.y * 4.)), earth), rough(w.xz) * mix(.7, 1., smoothstep(.6, .0, y)), grass); a = mix(a, vec3(.70, .78, .90), drift(w.xz) * grass);
          n = normalize(mix(face + (vec3(ns(w.xy * 2.1), ns(w.xz * 2.1), ns(w.yz * 2.1)) - .5) * .5, n, grass)); s = lit(w, n); float under = smoothstep(9., .5, X.x); k = a * (pal[7] * (.50 + .30 * n.y + .20 * under) + glow(w, max(X.x - 1., 0.)) * under + pal[6] * max(dot(n, sun), 0.) * s * .62 + (pal[5] * .20 + pal[4] * .25) * max(-n.y, 0.)); o = vec4(haze(k, w, away), 1.); return; }
        // turf. Every border is a smooth curve, blended over a narrow band that is never thinner than a pixel
        vec2 p = w.xz; if (distance(p, pin) < .19) discard; /* the hole: CUP in ball.rs */ float wob = (ns(p * 2.3) - .5) * .30, blade = ns(p * 13.) * .40 + ns(p * 31.) * .30 + ns(p * vec2(95., 60.)) * .30; s = lit(w, n);
        #define EDGE(d, b) smoothstep(max(fwidth(d), b), -max(fwidth(d), b), d)
        float fair = EDGE(X.x + 7., .16), fringe = EDGE(X.y - 1.7, .12), green = EDGE(X.y, .08), sand = EDGE(X.z + wob * .2, .07), wet = EDGE(W, .05), tee = EDGE(length(p) - 4.6, .10); fair = max(fair, tee);
        float row = p.x * .38 + p.y * .92, stripe = smoothstep(-.16, .16, sin(row * .52)), cross_ = smoothstep(-.2, .2, sin((p.x * .92 - p.y * .38) * 1.6)), sheen = -dot(normalize(vec3(.38, 0., .92)), v) * (stripe * 2. - 1.) * .12, snow = drift(p);
        a = rough(p) * mix(1., .55 + .9 * blade, near); a = mix(a, vec3(.52, .60, .76) * (.92 + .16 * blade * near), snow * smoothstep(-1.2, .8, X.x + 7.) * .92);
        a = mix(a, mix(vec3(.128, .285, .042), vec3(.178, .352, .056), stripe) * pal[8] * (1. + sheen) * mix(1., .80 + .40 * blade, near) * (.88 + .24 * ns(p * .33)), fair * (1. - snow * .22 * smoothstep(-13., -7., X.x)));
        a = mix(a, vec3(.165, .335, .058) * pal[8] * mix(1., .84 + .32 * blade, near), fringe);
        a = mix(a, mix(vec3(.262, .470, .098), vec3(.292, .505, .110), cross_) * pal[8] * mix(1., .93 + .14 * blade, near), green);
        a *= (1. - .20 * EDGE(abs(X.y - 1.7) - .10, .12) * (1. - green)) * (.90 + .20 * ns(p * .045));
        if (putt > .5 && X.y < 0.) { // on the green, dots run the way the ball will roll: faster and redder where it is steep
          vec2 slope = n.xz / n.y; float steep = length(slope); vec2 q = p * .95, id = floor(q), f = fract(q) - .5, dir = slope / max(steep, 1e-4); float t = fract(time * (.25 + steep * 9.) + rnd(ivec2(id)).r);
          float dotted = smoothstep(.060, .030, length(f - dir * (t - .5) * .8)) * sin(t * 3.14159) * smoothstep(.006, .016, steep) * smoothstep(26., 12., away) * smoothstep(1.6, 4.5, away);
          a = mix(a, mix(vec3(.75, .95, 1.), vec3(1., .30, .10), smoothstep(.02, .075, steep)), dotted * .7); }
        float rip = dot(p, vec2(2.1, 5.2)) + ns(p * .8) * 7.; a = mix(a, vec3(.76, .60, .36) * (.92 + .10 * sin(rip) * near + .08 * blade) * (1. - .42 * smoothstep(-.55, .02, X.z)), sand);
        a *= mix(1., .62, smoothstep(1.3, .1, W) * (1. - wet)); // damp bank
        vec3 b = n; if (near > 0.) b = normalize(n + (vec3(ns(p * 9.) - .5, 0., ns(p * 9. + 40.) - .5) * .42 * (1. - green * .8) * (1. - sand * .6) + vec3(.37, 0., .93) * cos(rip) * .16 * sand) * near);
        float sees = open(w, 0.); k = a * (pal[7] * (.78 + .22 * n.y) * sees + glow(w, 0.) + pal[6] * max(dot(b, sun), 0.) * s * .62) + a * pow(max(dot(-v, sun), 0.), 4.) * s * .4 * (1. - sand); k += pal[6] * sand * near * step(.985, rnd(ivec2(p * 90.)).b) * .22 * s * pow(max(dot(reflect(-sun, b), v), 0.), 6.);
        if (wet > 0.) { float calm = smoothstep(170., 12., away); vec2 q = p + time * vec2(.35, .22); vec3 r = normalize(vec3((ns(q * 1.3) - .5) * .13 * calm + (ns(q * 4.1) - .5) * .06 * calm, 1., (ns(q * 1.3 + 9.) - .5) * .13 * calm + (ns(q * 4.1 + 5.) - .5) * .06 * calm));
          vec3 f = reflect(-v, r); f.y = abs(f.y); float fr = .04 + .96 * pow(1. - max(dot(v, r), 0.), 4.), depth = smoothstep(0., -4.5, W); vec3 back = sky(f); if (mirror == 1) { vec4 q = seen(w, f); back = mix(back, q.rgb, q.a); }
          float net = pow(1. - abs(ns(p * 1.7 + time * .25) - ns(p * 1.9 - time * .2 + 5.)), 9.) * (1. - depth); // light dancing on the bottom
          vec3 floor_ = mix(vec3(.30, .30, .17) * (.8 + .4 * ns(p * 3.)), vec3(.012, .105, .15), depth), pool = floor_ * vec3(.62, .95, .92) * (pal[7] * sees + glow(w, 0.) + pal[6] * .50 * mix(.4, 1., s)) * (1. + .7 * net * s); pool = mix(pool, back, fr) + pal[6] * pow(max(dot(f, sun), 0.), 420.) * 5. * s;
          float foam = smoothstep(-.30 - .12 * sin(time * 1.1 + ns(p * .7) * 9.), -.02, W); k = mix(k, mix(pool, vec3(.85) * (pal[7] + pal[6] * .4 * s), foam * .40), wet); }
        o = vec4(haze(k, w, away), 1.); }`],
    // shrink a picture by half, or blow it up again softly, for the glow round bright things
    small: ['flat', `in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 px; uniform float cut; void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 k = texture(a, uv + px * (vec2(i & 1, i >> 1) - .5) * 2.).rgb; s += min(k, 24.) * (cut > 0. ? smoothstep(cut, cut * 2.4, max(k.r, max(k.g, k.b))) : 1.); } o = vec4(s * .25, 1.); }`],
    large: ['flat', `in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 px; void main() { vec3 s = texture(a, uv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; s += texture(a, uv + px * d).rgb + texture(a, uv + px * d.yx * vec2(1., 0.) * 1.4 + px * d * vec2(0., 1.) * 1.4).rgb * 1.; } o = vec4(s / 12., 1.); }`],
    // beams of light from the sun, wherever the sky is bright and nothing stands in front
    beams: ['flat', `in vec2 uv; out vec4 o; uniform sampler2D a, deep; uniform vec3 at; void main() { vec2 d = (at.xy - uv) / 30.; vec3 s = vec3(0.); float w = 1., j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); for (int i = 0; i < 30; i++) { vec2 q = uv + d * (float(i) + j); if (textureLod(deep, q, 0.).r > .99999) s += min(textureLod(a, q, 0.).rgb, 5.) * w; w *= .955; } o = vec4(s / 30. * at.z, 1.); }`],
    last: ['flat', `in vec2 uv; out vec4 o; uniform sampler2D a, bloom, rays; uniform vec3 at; uniform float gain, time;
      void main() { vec3 k = texture(a, uv).rgb + texture(bloom, uv).rgb * gain; if (at.z > 0.) { float r = length((uv - at.xy) * vec2(1.6, 1.)); k += texture(rays, uv).rgb * .16 * exp(-r * 1.7); }
        k *= .80 * (1. - .20 * dot(uv - .5, uv - .5) * 1.6); k = clamp(k * (2.51 * k + .03) / (k * (2.43 * k + .59) + .14), 0., 1.); float g = dot(k, vec3(.3, .6, .1)); k = mix(vec3(g), k, 1.07); // richer colours, darker corners
        o = vec4(pow(max(k, 0.), vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255., 1.); }`]
  };
  const FLAT = '#version 300 es\nout vec2 uv; void main() { uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.); gl_Position = vec4(uv * 2. - 1., 0., 1.); }', FLATF = '#version 300 es\nprecision highp float; precision highp int;\n';
  let gl, ex, kit, progs, meshes, shadow, tex, vaoKit, rows, still, names, T = null, deepColour, was = null;
  function program([v, f]) {
    const p = gl.createProgram(); if (v === 'flat') { v = FLAT; f = FLATF + f; }
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('This device couldn’t set up the picture. ' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ')));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  async function load() { // the models: see the top of kit.py
    const r = await fetch('kit.bin'); if (!r.ok) throw new Error('The game didn’t load. Reload the page to try again.'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true);
    const table = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), last = Math.max(...Object.values(table).map(m => m[0] + m[1])), at = b.byteLength - last * 4; kit = { table, points: new Uint8Array(b, 4 + n, at - 4 - n), index: new Uint32Array(b.slice(at)) };
  }
  const texture = (type, wrap, filter, small = filter) => { const t = gl.createTexture(); gl.bindTexture(type, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, small], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], ...type === gl.TEXTURE_3D ? [[gl.TEXTURE_WRAP_R, wrap]] : []]) gl.texParameteri(type, k, v); return t; };
  function init(context, exports, kinds) {
    gl = context; ex = exports; names = kinds; progs = {}; meshes = []; T = null; was = null; still = []; shadow = { tex: null, fb: gl.createFramebuffer() }; tex = {};
    // shortcut: a device that can't draw into float pictures gets ordinary ones, where the sun and lamps glow less
    deepColour = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
    for (const k in SHADERS) progs[k] = program(SHADERS[k]);
    for (let m = 0; m < 2; m++) {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, at); });
      meshes[m] = { vao, vb, n: 0 };
    }
    vaoKit = gl.createVertexArray(); gl.bindVertexArray(vaoKit); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, kit.points, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, kit.index, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, 0); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12); for (let i = 0; i < 8; i++) { gl.enableVertexAttribArray(i); if (i > 2) gl.vertexAttribDivisor(i, 1); }
    rows = { buf: gl.createBuffer(), data: new Float32Array(16 * 512) }; tex.none = gl.createVertexArray();
    // four random numbers a dot. The same ones every time, so nothing changes between visits
    const px = new Uint8Array(256 * 256 * 4); let s = 1; for (let i = 0; i < px.length; i++) { s = Math.imul(s ^ s >>> 15, 0x2C1B3C6D) + 0x9E3779B1 | 0; px[i] = (s ^ s >>> 13) >>> 11; }
    tex.speck = texture(gl.TEXTURE_2D, gl.REPEAT, gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); tex.puffs = texture(gl.TEXTURE_3D, gl.REPEAT, gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, 64, 64, 64, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(ex.memory.buffer, ex.puffs_ptr(), 64 * 64 * 64 * 2).slice()); gl.generateMipmap(gl.TEXTURE_3D);
    tex.ground = texture(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR); tex.lamps = texture(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  function upload(m) {
    const b = ex.memory.buffer, q = meshes[m], use = m ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b, ex.verts_ptr(m), ex.verts_len(m)), use);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b, ex.index_ptr(m), ex.index_len(m)), use); q.n = ex.index_len(m);
  }
  // Rust's list of models as one list per model
  function sorted(m) { const d = new Float32Array(ex.memory.buffer, ex.props_ptr(m), ex.props_len(m)), by = []; for (let i = 0; i < d.length; i += 17) (by[d[i]] ??= []).push(d.slice(i + 1, i + 17)); return by; }
  let fresh = false, solid = 0; // how much of the ground isn't see-through
  function hole() {
    upload(0); { const v = new Float32Array(ex.memory.buffer, ex.verts_ptr(0), ex.verts_len(0)), i = new Uint32Array(ex.memory.buffer, ex.index_ptr(0), ex.index_len(0)).findIndex(k => v[k * 12 + 10] === 3); solid = i < 0 ? meshes[0].n : i; } still = sorted(0); fresh = true; was = null; const w = ex.field_w(), h = ex.field_h(), b = ex.memory.buffer;
    gl.bindTexture(gl.TEXTURE_2D, tex.ground); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, new Float32Array(b, ex.ground_ptr(), w * h * 4)); gl.bindTexture(gl.TEXTURE_2D, tex.lamps); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(b, ex.light_ptr(), w * h * 4));
  }
  // draw these copies of one model. The numbers for each copy go in one buffer that is filled again for every picture
  function copies(u, model, first, n) {
    const [at, count, big] = kit.table[model]; gl.uniform1f(u.big, big); for (let i = 0; i < 5; i++) gl.vertexAttribPointer(3 + i, i < 4 ? 3 : 4, gl.FLOAT, false, 64, first * 64 + i * 12); gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, at * 4, n);
  }
  function put(list) { if (rows.data.length < list.length * 16) rows.data = new Float32Array(list.length * 24); list.forEach((r, i) => rows.data.set(r, i * 16)); gl.bindVertexArray(vaoKit); gl.bindBuffer(gl.ARRAY_BUFFER, rows.buf); gl.bufferData(gl.ARRAY_BUFFER, rows.data.subarray(0, list.length * 16), gl.DYNAMIC_DRAW); }
  // nothing that casts a shadow moves much, so the shadows are drawn once per hole and cost nothing after that
  function shadows(out) {
    const most = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), w = Math.min(most, Math.ceil(out[136] / .10)), h = Math.min(most, Math.ceil(out[137] / .10));
    if (shadow.tex) gl.deleteTexture(shadow.tex); shadow.tex = texture(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR); shadow.w = w; shadow.h = h; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(progs.shade.p); gl.uniformMatrix4fv(progs.shade.u.light, false, out.subarray(112, 128));
    const all = [], sets = []; still.forEach((l, k) => { if (SHADOW.test(names[k])) { sets.push([names[k], all.length, l.length]); all.push(...l); } }); put(all); for (const s of sets) copies(progs.shade.u, ...s); fresh = false;
  }
  function target(w, h, format, filter = gl.LINEAR) { const t = texture(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, filter), f = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  function targets(w, h, q) {
    if (T && T.w === w && T.h === h && T.q === q) return; if (T) { for (const x of [T.one, T.cloud, T.rays, ...T.glow]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } gl.deleteTexture(T.deep); gl.deleteFramebuffer(T.f); T.rb.forEach(r => gl.deleteRenderbuffer(r)); }
    was = null; const one = target(w, h, deepColour), deep = texture(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0);
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), f = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()]; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    [[deepColour, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([k, at], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb[i]); });
    const part = k => [Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k))]; T = { w, h, q, one, deep, f, rb, cloud: target(...part([6, 4, 3][q]), deepColour === gl.RGBA8 ? gl.RGBA8 : gl.RGBA16F), rays: target(...part(4), deepColour), glow: [2, 4, 8, 16, 32].map(k => target(...part(k), deepColour)) };
  }
  // quality: 0 fastest, 1 usual, 2 best
  function frame(out, { putt, quality = 1 }) {
    const cw = gl.canvas.width, ch = gl.canvas.height; gl.disable(gl.BLEND); if (fresh) shadows(out); targets(cw, ch, quality);
    const look = LOOKS[out[147]].flat(), night = out[147] === 2 ? 1 : 0, vp = out.slice(0, 16), yaw = out[55], wf = out[41], wr = out[40], wind = [Math.sin(yaw) * wf - Math.cos(yaw) * wr, Math.cos(yaw) * wf + Math.sin(yaw) * wr];
    const box = [out[56], out[57], ex.field_w(), ex.field_h()], units = { speck: 0, puffs: 1, shade: 2, lamps: 3, ground: 4, before: 5, deep: 6, clouds: 7 };
    const bind = (n, t, type = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(type, t); };
    bind(0, tex.speck); bind(1, tex.puffs, gl.TEXTURE_3D); bind(2, shadow.tex); bind(3, tex.lamps); bind(4, tex.ground); for (const n of [5, 6, 7]) bind(n, null);
    const use = ({ p, u }) => { gl.useProgram(p); const v3 = (n, i) => u[n] && gl.uniform3f(u[n], out[i], out[i + 1], out[i + 2]); for (const n in units) if (u[n]) gl.uniform1i(u[n], units[n]);
      if (u['pal[0]']) gl.uniform3fv(u['pal[0]'], look); gl.uniform1f(u.time, out[19]); gl.uniform1f(u.night, night); v3('eye', 16); v3('sun', 138); v3('R', 20); v3('U', 24); v3('F', 28); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform4f(u.box, ...box); gl.uniform2f(u.wind, ...wind);
      if (u.light) { gl.uniformMatrix4fv(u.light, false, out.subarray(112, 128)); gl.uniform1i(u.fine, quality ? 1 : 0); gl.uniform4f(u.ball, out[141], out[142], out[143], out[144]); gl.uniform2f(u.texel, 1 / shadow.w, 1 / shadow.h); } return u; };
    const full = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : cw, t ? t.h : ch); }, tri = () => { gl.bindVertexArray(tex.none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    // clouds, small and soft
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); full(T.cloud); let u = use(progs.cloud); gl.uniform4f(u.land, out[56], out[57], out[58], out[59]); gl.uniform1i(u.steps, [26, 44, 64][quality]); tri();
    // the picture itself
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, cw, ch); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); upload(1);
    { // which models can be seen, and how detailed they need to be
      const sets = [], late = [], all = [], live = sorted(1), P = [0, 1, 2, 3, 4, 5].map(i => { const s = i & 1 ? -1 : 1, a = i >> 1, q = [0, 1, 2, 3].map(k => vp[k * 4 + 3] + s * vp[k * 4 + a]), l = Math.hypot(q[0], q[1], q[2]); return q.map(x => x / l); }), near = [36, 70, 120][quality], tiny = [.010, .0055, .0035][quality];
      names.forEach((name, k) => { const list = [...still[k] || [], ...live[k] || []]; if (!list.length) return; const full = [], far = [], fixed = still[k]?.length || 0, r0 = kit.table[name][3], low = kit.table[name + '_far'];
        list.forEach((m, i) => { const r = r0 * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[3], m[4], m[5])), x = m[9], y = m[10], z = m[11]; if (P.some(p => p[0] * x + p[1] * y + p[2] * z + p[3] < -r)) return; const away = Math.hypot(x - out[16], y - out[17], z - out[18]); if (i < fixed && r / away < tiny) return; /* never the ball */ (low && away > near ? far : full).push(m); });
        for (const [n, l] of [[name, full], [name + '_far', far]]) if (l.length) { (name === 'falls' ? late : sets).push([n, all.length, l.length]); all.push(...l); } });
      put(all); u = use(progs.kit); const draw = ([name, first, n]) => { gl.uniform1i(u.plant, TREES.test(name) ? 2 : PLANTS.test(name) ? 1 : 0); gl.uniform1i(u.mode, name === 'ball' ? 1 : name === 'falls' ? 2 : 0); copies(u, name, first, n); };
      sets.forEach(draw);
      if (quality) { u = use(progs.grass); gl.bindVertexArray(tex.none); const fx = out[28], fz = out[30], l = Math.hypot(fx, fz) || 1; // the grid sits ahead of the camera, where the blades can be seen
        const [side, cell] = quality > 1 ? [230, .24] : [160, .30], half = side * cell / 2; gl.uniform1i(u.side, side); gl.uniform1f(u.cell, cell); gl.uniform1f(u.reach, half * 1.7); gl.uniform2f(u.mid, out[16] + fx / l * half * .8, out[18] + fz / l * half * .8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 5, side * side); }
      const land = (m, from, n) => { gl.bindVertexArray(meshes[m].vao); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4); }; u = use(progs.main); gl.uniform1f(u.putt, putt ? 1 : 0); gl.uniform2f(u.pin, out[50], out[51]); gl.uniform1i(u.mirror, quality && was ? 1 : 0); if (was) { gl.uniformMatrix4fv(u.was, false, was); bind(5, T.one.t); bind(6, T.deep); }
      land(0, 0, solid); bind(7, T.cloud.t); u = use(progs.sky); gl.uniform2f(u.dots, cw, ch); tri(); bind(7, null); // the sky only where nothing else is
      gl.enable(gl.BLEND); gl.useProgram(progs.main.p); land(0, solid, meshes[0].n - solid); land(1, 0, meshes[1].n);
      if (late.length) { put(all); u = use(progs.kit); gl.depthMask(false); late.forEach(draw); gl.depthMask(true); }
    }
    bind(5, null); bind(6, null); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.one.f); gl.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); was = vp;
    // glow, sunbeams and the final colours
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); const pass = (name, from, to, more) => { full(to); gl.useProgram(progs[name].p); const u = progs[name].u; bind(5, from.t); gl.uniform1i(u.a, 5); gl.uniform2f(u.px, .5 / from.w, .5 / from.h); more?.(u); tri(); };
    [T.one, ...T.glow.slice(0, -1)].forEach((a, i) => pass('small', a, T.glow[i], u => gl.uniform1f(u.cut, i ? 0 : 1.15)));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.glow.length - 1; i > 0; i--) pass('large', T.glow[i], T.glow[i - 1], u => gl.uniform2f(u.px, 1 / T.glow[i].w, 1 / T.glow[i].h)); gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const s = [0, 1, 3].map(r => vp[r] * out[138] + vp[4 + r] * out[139] + vp[8 + r] * out[140]), at = [s[0] / s[2] * .5 + .5, s[1] / s[2] * .5 + .5], edge = Math.max(Math.abs(at[0] - .5), Math.abs(at[1] - .5)), shine = quality && s[2] > 0 ? Math.max(0, Math.min(1, (1.1 - edge) * 2.5)) : 0;
    if (shine) pass('beams', T.one, T.rays, u => { bind(6, T.deep); gl.uniform1i(u.deep, 6); gl.uniform3f(u.at, ...at, shine); });
    pass('last', T.one, null, u => { bind(6, T.glow[0].t); bind(7, T.rays.t); gl.uniform1i(u.bloom, 6); gl.uniform1i(u.rays, 7); gl.uniform3f(u.at, ...at, shine); gl.uniform1f(u.gain, .16); gl.uniform1f(u.time, out[19]); }); bind(5, null); bind(6, null); bind(7, null); gl.activeTexture(gl.TEXTURE0); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
  return { load, init, hole, frame };
})();
