/* How Nimbus Nine looks: the light, shadows, grass, water and sky. Rust builds the triangles (render.rs), this colours them.
   The kinds of triangle and what their extra numbers mean are listed at the top of render.rs. */
window.Draw = (() => {
  'use strict';
  // one look per course. Colours are linear light: horizon, middle and top of the sky, sun glow, cloud shade, cloud top, sunlight, light from the sky, grass tint
  const c = (...v) => v.map(x => Math.pow(x, 2.2));
  const LOOKS = [
    [c(1, .84, .64), c(.60, .74, .86), c(.22, .44, .74), [1.1, .68, .30], c(.70, .62, .70), c(1, .94, .86), [2.55, 1.88, 1.12], [.50, .58, .78], [1.10, 1.0, .72]],
    [c(.84, .94, .98), c(.46, .73, .94), c(.12, .40, .80), [.9, .8, .55], c(.68, .80, .90), c(1, 1, 1), [2.35, 2.18, 1.82], [.52, .68, .92], [1, 1, 1]],
    [c(.62, .66, .78), c(.26, .38, .62), c(.07, .12, .32), [.35, .45, .6], c(.24, .30, .46), c(.60, .68, .84), [1.10, 1.34, 1.80], [.44, .58, .92], [.66, .98, 1.02]]
  ];
  const COMMON = `
    uniform vec3 pal[9], sun, eye; uniform float time, night;
    float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
    float fbm(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 7.) * .27 + ns(p * 4.3 + 3.) * .14 + ns(p * 8.7) * .09; }
    vec3 sky(vec3 d) { float h = max(d.y, 0.); vec3 k = mix(pal[0], pal[1], smoothstep(0., .22, h)); k = mix(k, pal[2], smoothstep(.12, .75, h));
      float s = max(dot(d, sun), 0.); return k + pal[3] * (pow(s, 700.) * 5. + pow(s, 40.) * .22 + pow(s, 6.) * .16); }
    vec3 haze(vec3 k, vec3 w, float away) { vec3 v = (w - eye) / away; return mix(k, sky(normalize(vec3(v.x, .03, v.z))), 1. - exp(-pow(away / 720., 1.5))); }
    vec3 film(vec3 x) { x *= .78; x = clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); return pow(x, vec3(1. / 2.2)); }`;
  const SHADERS = {
    sky: [`#version 300 es
      uniform vec3 R, U, F; out vec3 d; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); d = F + R * p.x + U * p.y; gl_Position = vec4(p, 1., 1.); }`,
    `#version 300 es
      precision highp float; in vec3 d; out vec4 o; ${COMMON}
      void main() { vec3 v = normalize(d), k = sky(v);
        if (night > .5 && v.y > 0.) { // stars and northern lights
          vec3 g = floor(v * 170.); float st = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5); k += step(.9975, st) * smoothstep(.55, .1, length(fract(v * 170.) - .5)) * smoothstep(.08, .35, v.y) * .9;
          float a = atan(v.x, v.z), bend = a * 3. + ns(vec2(a * 2.5, time * .05)) * 2., band = smoothstep(.17, .0, abs(v.y - .34 - .09 * sin(bend))) * (.4 + .6 * ns(vec2(bend * 7., time * .25)));
          k += band * mix(vec3(.05, .55, .32), vec3(.28, .12, .62), smoothstep(.27, .47, v.y)) * .75; }
        if (v.y > .015) { // high fair-weather clouds
          vec2 p = v.xz / (v.y + .16) * 1.25 + time * vec2(.004, .0025); float a = fbm(p), b = fbm(p + sun.xz * .16), m = smoothstep(.50, .74, a) * smoothstep(.015, .16, v.y);
          k = mix(k, mix(pal[4], pal[5] * 1.15, clamp(.62 + (a - b) * 3.2, 0., 1.)), m * .82); }
        if (v.y < -.002) { // the sea of cloud under the islands
          float t = (eye.y + 45.) / -v.y; vec2 p = (eye + v * t).xz * .0085 + time * vec2(.005, .0025); float a = fbm(p), b = fbm(p + sun.xz * .13);
          vec3 s = mix(pal[4], pal[5], clamp(smoothstep(.22, .74, a) * .7 + (a - b) * 2.6 + .12, 0., 1.)); k = mix(s, sky(normalize(vec3(v.x, .02, v.z))), smoothstep(260., 1700., t)); }
        o = vec4(film(k), 1.); }`],
    shade: [`#version 300 es
      layout(location=0) in vec3 p; uniform mat4 light; void main() { gl_Position = light * vec4(p, 1.); }`, `#version 300 es
      precision mediump float; void main() {}`],
    main: [`#version 300 es
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 x; layout(location=3) in vec2 kw;
      uniform mat4 vp; uniform float time; uniform vec3 eye; uniform vec2 wind; out vec3 w, N; out vec4 X; flat out int K; out float W;
      void main() { K = int(kw.x + .5); W = kw.y; w = p; N = n; X = x;
        if (K == 3) w.y += x.y + fract(x.x + time * .22) * (x.z - x.y);
        if (K == 4 || K == 6) { // leaves and grass lean and rustle in the wind
          float gust = .55 + .45 * sin(time * .9 + dot(p.xz, vec2(.05, .07))), flutter = sin(time * 3.1 + p.x * 1.7 + p.z * 1.3) + .6 * sin(time * 5.3 + p.z * 2.9 + p.y);
          w.xz += (wind * .030 * gust + vec2(.7, .5) * flutter * .016) * W * (K == 6 ? .75 : 1.8); }
        if (K == 6) w.y -= smoothstep(38., 62., distance(eye, p)) * W * .5; // far grass sinks into the ground
        gl_Position = vp * vec4(w, 1.); }`,
    `#version 300 es
      precision highp float; precision highp sampler2DShadow; in vec3 w, N; in vec4 X; in float W; flat in int K; out vec4 o;
      uniform float putt; uniform vec4 ball; uniform vec2 pin; uniform mat4 light; uniform sampler2DShadow shade; uniform vec2 texel; uniform int soft; ${COMMON}
      float lit(vec3 n) { // how much sun gets here, from 0 in full shadow to 1
        vec3 q = (light * vec4(w + n * .12, 1.)).xyz * .5 + .5; float s = 0.; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1.) return 1.; q.z -= .0011;
        if (soft == 0) s = texture(shade, q);
        else { for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(shade, vec3(q.xy + vec2(i, j) * texel * 1.35, q.z)); s /= 9.; }
        vec3 d = ball.xyz - w; float t = dot(d, sun); // the ball's own shadow
        return s * (1. - .8 * step(0., t) * smoothstep(ball.w * 1.25, ball.w * .55, length(d - sun * t))); }
      vec3 rough(vec2 p) { float a = ns(p * .11), b = ns(p * .9); return mix(vec3(.030, .098, .020), vec3(.072, .168, .032), a * .65 + b * .35); }
      void main() { vec3 n = normalize(N), v = eye - w, k; float away = length(v); v /= away;
        if (K == 3) { o = vec4(1., 1., .96, .34 * smoothstep(X.y, X.y + 14., w.y) * smoothstep(X.z, X.z - 14., w.y)); return; }
        if (K == 2) { float d = dot(n, sun) * .5 + .5; o = vec4(X.rgb * (.74 + .30 * d) + .25 * pow(max(dot(reflect(-sun, n), v), 0.), 40.), X.a); return; }
        vec3 face = normalize(cross(dFdx(w), dFdy(w))); if (dot(face, v) < 0.) face = -face;
        if (K == 4 || K == 1) { // leaves, trunks and rocks
          if (K == 4) { // thin out a tree that stands between you and the ball, or right in front of you
            vec3 a = ball.xyz - eye; float t = clamp(dot(w - eye, a) / dot(a, a), 0., .93), clear = min(smoothstep(.7, 2.1, distance(w, eye + a * t)), smoothstep(1.5, 5., away)) * 1.05;
            if (h2(floor(gl_FragCoord.xy) + .5) > clear) discard; }
          n = normalize(mix(dot(n, v) < -.25 ? -n : n, face, K == 4 ? .38 : .30)); float s = lit(n), d = dot(n, sun);
          if (K == 4) { float dapple = .84 + .32 * ns(w.xz * 3.7 + w.y * 2.9); k = X.rgb * dapple * (pal[7] * X.a * (.72 + .28 * n.y) + pal[6] * (smoothstep(-.45, 1., d) * .62 * mix(.35, 1., s) * (.45 + .55 * X.a) + pow(max(dot(-v, sun), 0.), 3.) * .28 * X.a * s)); }
          else k = X.rgb * (pal[7] * (.68 + .32 * n.y) + pal[6] * max(d, 0.) * s * .62) + pow(max(dot(reflect(-sun, n), v), 0.), 24.) * .06 * s;
          o = vec4(film(haze(k, w, away)), 1.); return; }
        vec3 a; float s, near = smoothstep(46., 7., away);
        if (K == 6) { s = lit(vec3(0., 1., 0.)); a = rough(w.xz) * pal[8] * X.x * mix(.62, 1.9, X.y); k = a * (pal[7] + pal[6] * max(sun.y, .35) * s * .62) + a * X.y * pow(max(dot(-v, sun), 0.), 3.) * s * 1.2; o = vec4(film(haze(k, w, away)), 1.); return; }
        if (K == 5) { // the side and underside of an island
          float y = X.x + (ns(w.xz * 1.6) - .5) * .5, grass = smoothstep(.95, .55, y), earth = smoothstep(3.1, 1.9, y + ns(w.xz * .7) * .8);
          vec3 stone = mix(vec3(.205, .175, .155), vec3(.40, .345, .29), ns(vec2(w.y * .55 + ns(w.xz * .15) * 2.5, w.x * .03))) * (.8 + .4 * ns(w.xz * .5 + w.y));
          a = mix(mix(stone, vec3(.21, .115, .060) * (.8 + .5 * ns(w.xz * 3. + w.y * 4.)), earth), rough(w.xz) * pal[8] * mix(.8, 1., smoothstep(.6, .0, y)), grass);
          n = normalize(mix(face, n, grass)); s = lit(n); k = a * (pal[7] * (.62 + .38 * n.y) + pal[6] * max(dot(n, sun), 0.) * s * .62 + pal[5] * max(-n.y, 0.) * .30); o = vec4(film(haze(k, w, away)), 1.); return; }
        // turf. Every border is a smooth curve, blended over a narrow band that is never thinner than a pixel
        vec2 p = w.xz; if (distance(p, pin) < .19) discard; /* the hole: CUP in ball.rs */ float wob = (ns(p * 2.3) - .5) * .30, blade = ns(p * 13.) * .55 + ns(p * 31.) * .45; s = lit(n);
        #define EDGE(d, b) smoothstep(max(fwidth(d), b), -max(fwidth(d), b), d)
        float fair = EDGE(X.x + 7., .16), fringe = EDGE(X.y - 1.7, .12), green = EDGE(X.y, .08), sand = EDGE(X.z + wob * .2, .07), wet = EDGE(W, .05), tee = EDGE(length(p) - 4.6, .10); fair = max(fair, tee);
        float row = p.x * .38 + p.y * .92, stripe = smoothstep(-.16, .16, sin(row * .52)), cross_ = smoothstep(-.2, .2, sin((p.x * .92 - p.y * .38) * 1.6));
        a = rough(p) * mix(1., .55 + .9 * blade, near); 
        a = mix(a, mix(vec3(.128, .285, .042), vec3(.178, .352, .056), stripe) * mix(1., .84 + .32 * blade, near), fair);
        a = mix(a, vec3(.165, .335, .058) * mix(1., .84 + .32 * blade, near), fringe);
        a = mix(a, mix(vec3(.262, .470, .098), vec3(.292, .505, .110), cross_) * mix(1., .93 + .14 * blade, near), green);
        a *= pal[8] * (1. - .20 * EDGE(abs(X.y - 1.7) - .10, .12) * (1. - green)) * (.90 + .20 * ns(p * .045));
        if (putt > .5 && X.y < 0.) { // on the green, dots run the way the ball will roll: faster and redder where it is steep
          vec2 slope = n.xz / n.y; float steep = length(slope); vec2 q = p * .95, id = floor(q), f = fract(q) - .5, dir = slope / max(steep, 1e-4); float t = fract(time * (.25 + steep * 9.) + h2(id));
          float dotted = smoothstep(.060, .030, length(f - dir * (t - .5) * .8)) * sin(t * 3.14159) * smoothstep(.006, .016, steep) * smoothstep(26., 12., away) * smoothstep(1.6, 4.5, away);
          a = mix(a, mix(vec3(.75, .95, 1.), vec3(1., .30, .10), smoothstep(.02, .075, steep)), dotted * .7); }
        a = mix(a, vec3(.74, .585, .345) * (.90 + .13 * sin(dot(p, vec2(2.1, 5.2)) + ns(p * .8) * 7.) * near + .06 * blade) * (1. - .38 * smoothstep(-.55, .02, X.z)), sand);
        a *= mix(1., .62, smoothstep(1.3, .1, W) * (1. - wet)); // damp bank
        vec3 b = n; if (near > 0.) b = normalize(n + vec3(ns(p * 9.) - .5, 0., ns(p * 9. + 40.) - .5) * .34 * near * (1. - green * .8));
        k = a * (pal[7] * (.78 + .22 * n.y) + pal[6] * max(dot(b, sun), 0.) * s * .62) + a * pow(max(dot(-v, sun), 0.), 4.) * s * .35;
        if (wet > 0.) { float calm = smoothstep(170., 12., away); vec2 q = p + time * vec2(.35, .22); vec3 r = normalize(vec3((ns(q * 1.3) - .5) * .20 * calm + (ns(q * 4.1) - .5) * .10 * calm, 1., (ns(q * 1.3 + 9.) - .5) * .20 * calm + (ns(q * 4.1 + 5.) - .5) * .10 * calm));
          vec3 f = reflect(-v, r); f.y = abs(f.y); float fr = .05 + .95 * pow(1. - max(dot(v, r), 0.), 4.), depth = smoothstep(0., -5., W);
          vec3 pool = mix(vec3(.075, .33, .33), vec3(.012, .115, .20), depth) * (pal[7] + pal[6] * .45 * mix(.5, 1., s)); pool = mix(pool, sky(f), fr) + pal[6] * pow(max(dot(f, sun), 0.), 260.) * 2.2 * s;
          float foam = smoothstep(-.42 - .16 * sin(time * 1.3 + ns(p * .7) * 9.), -.03, W); k = mix(k, mix(pool, vec3(.9) * (pal[7] + pal[6] * .4 * s), foam * .55), wet); }
        o = vec4(film(haze(k, w, away)), 1.); }`]
  };
  let gl, ex, progs, meshes, shadow;
  function program([v, f]) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  function init(context, exports) {
    gl = context; ex = exports; progs = {}; meshes = []; shadow = { tex: null, fb: gl.createFramebuffer() };
    for (const k in SHADERS) progs[k] = program(SHADERS[k]);
    for (let m = 0; m < 2; m++) {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, at); });
      meshes[m] = { vao, vb, n: 0 };
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  function upload(m) {
    const b = ex.memory.buffer, q = meshes[m], use = m ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b, ex.verts_ptr(m), ex.verts_len(m)), use);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b, ex.index_ptr(m), ex.index_len(m)), use); q.n = ex.index_len(m);
  }
  // nothing that casts a shadow moves much, so the shadows are drawn once per hole and cost nothing after that
  let fresh = false;
  function hole() { upload(0); fresh = true; }
  function shadows(out) {
    const most = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), w = Math.min(most, Math.ceil(out[136] / .11)), h = Math.min(most, Math.ceil(out[137] / .11));
    if (shadow.tex) gl.deleteTexture(shadow.tex); shadow.tex = gl.createTexture(); shadow.w = w; shadow.h = h; gl.bindTexture(gl.TEXTURE_2D, shadow.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(progs.shade.p); gl.uniformMatrix4fv(progs.shade.u.light, false, out.subarray(112, 128)); gl.bindVertexArray(meshes[0].vao);
    gl.drawElements(gl.TRIANGLES, ex.cast_len(), gl.UNSIGNED_INT, ex.cast_from() * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); fresh = false;
  }
  function frame(out, { putt, soft }) {
    if (fresh) shadows(out);
    const { sky, main } = progs, v3 = (p, n, i) => gl.uniform3f(p.u[n], out[i], out[i + 1], out[i + 2]), look = LOOKS[out[147]].flat();
    const both = p => { gl.useProgram(p.p); gl.uniform3fv(p.u['pal[0]'], look); gl.uniform1f(p.u.time, out[19]); gl.uniform1f(p.u.night, out[147] === 2 ? 1 : 0); v3(p, 'eye', 16); v3(p, 'sun', 138); };
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    both(main); gl.uniformMatrix4fv(main.u.vp, false, out.subarray(0, 16)); gl.uniformMatrix4fv(main.u.light, false, out.subarray(112, 128)); gl.uniform1f(main.u.putt, putt ? 1 : 0); gl.uniform1i(main.u.soft, soft ? 1 : 0); gl.uniform2f(main.u.pin, out[50], out[51]); gl.uniform4f(main.u.ball, out[141], out[142], out[143], out[144]);
    const yaw = out[55], f = out[41], r = out[40]; gl.uniform2f(main.u.wind, Math.sin(yaw) * f - Math.cos(yaw) * r, Math.cos(yaw) * f + Math.sin(yaw) * r);
    gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.uniform1i(main.u.shade, 0); gl.uniform2f(main.u.texel, 1 / shadow.w, 1 / shadow.h);
    upload(1); gl.enable(gl.BLEND); gl.depthMask(true);
    // the sky first: updrafts, the ball's trail and wind specks are see-through
    gl.depthMask(false); both(sky); v3(sky, 'R', 20); v3(sky, 'U', 24); v3(sky, 'F', 28); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    gl.useProgram(main.p); for (const m of [0, 1]) { gl.bindVertexArray(meshes[m].vao); gl.drawElements(gl.TRIANGLES, meshes[m].n, gl.UNSIGNED_INT, 0); }
  }
  return { init, hole, frame };
})();
