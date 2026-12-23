/* Nimbus Nine browser shell.
   The game itself (course, ball, scoring, camera, models) runs in Rust (nimbus.wasm).
   This file draws the triangles Rust builds, passes input in, and shows the buttons, menu and scorecard. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('nimbus_' + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem('nimbus_' + k, JSON.stringify(v)); } catch (e) {} };
  const AIM = 0, DONE = 3, PUTTER = 6, LIES = ['On the green', 'Fairway', 'Rough', 'Sand', 'Drum'];
  const BOUNCE = 1, HOLED = 2, LOST = 4, DRUM = 8, TREE = 16, PIN = 64;
  let ex, info, gl, out, playing = false, single = false, scores = [], hold = 0, power = 0, phase = AIM, last = 0, tipUntil = 0;

  // ---------------------------------------------------------------- drawing
  const SKY = `
    vec3 sky(vec3 d) { float h = max(d.y, 0.); vec3 c = mix(vec3(1., .66, .47), vec3(.86, .42, .50), smoothstep(0., .16, h)); c = mix(c, vec3(.36, .22, .47), smoothstep(.1, .62, h));
      float s = max(dot(d, normalize(vec3(.52, .30, .65))), 0.); return c + vec3(1., .75, .45) * (pow(s, 900.) * 1.4 + pow(s, 14.) * .28); }`;
  const SHADERS = {
    sky: [`#version 300 es
      uniform vec3 R, U, F; out vec3 d; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); d = F + R * p.x + U * p.y; gl_Position = vec4(p, 1., 1.); }`,
    `#version 300 es
      precision highp float; in vec3 d; out vec4 o; uniform vec3 eye; uniform float time; ${SKY}
      float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      float fbm(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 7.) * .27 + ns(p * 4.3 + 3.) * .14 + ns(p * 8.7) * .08; }
      void main() { vec3 v = normalize(d); vec3 c = sky(v);
        if (v.y < -.002) { float t = (eye.y + 45.) / -v.y; vec2 p = (eye + v * t).xz * .011 + time * vec2(.006, .003); float a = fbm(p), b = fbm(p + vec2(.10, .13));
          vec3 k = mix(vec3(.62, .36, .55), vec3(1., .80, .68), smoothstep(.25, .72, a) * .75 + clamp((a - b) * 2.4, -.25, .4)); c = mix(k, sky(vec3(v.x, 0., v.z)), smoothstep(200., 1500., t)); }
        o = vec4(c, 1.); }`],
    main: [`#version 300 es
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 x; layout(location=3) in float k;
      uniform mat4 vp; uniform float time; out vec3 w, N; out vec4 X; flat out float K;
      void main() { w = p; if (k > 2.5) w.y += x.y + fract(x.x + time * .22) * (x.z - x.y); N = n; X = x; K = k; gl_Position = vp * vec4(w, 1.); }`,
    `#version 300 es
      precision highp float; in vec3 w, N; in vec4 X; flat in float K; out vec4 o; uniform vec3 eye; uniform float putt; ${SKY}
      void main() { vec3 L = normalize(vec3(.52, .55, .65)), n = normalize(N), c; float away = distance(eye, w);
        if (K > 2.5) { o = vec4(1., .93, .75, .42 * smoothstep(X.y, X.y + 14., w.y) * smoothstep(X.z, X.z - 14., w.y)); return; }
        if (K > 1.5) c = X.rgb;
        else { float shade = 1.; vec3 a;
          if (K > .5) a = X.rgb;
          else { shade = X.w; float stripe = step(.5, fract((w.x * .6 + w.z) / 14.)), aa = max(fwidth(X.y), .02);
            a = vec3(.12, .36, .40) + .022 * fract(sin(dot(floor(w.xz * 5.), vec2(12.99, 78.23))) * 43758.5) * smoothstep(45., 8., away);
            a = mix(a, mix(vec3(.25, .58, .50), vec3(.29, .64, .53), stripe), smoothstep(aa, -aa, X.x + 7.));
            a = mix(a, vec3(.36, .70, .55), smoothstep(aa, -aa, X.y - 1.6));
            a = mix(a, vec3(.58, .86, .64), smoothstep(aa, -aa, X.y));
            if (putt > .5 && X.y < 0.) { float g = w.y * 12.5; a = mix(a, vec3(.20, .50, .50), .5 * smoothstep(1.6, .6, abs(fract(g) - .5) / max(fwidth(g), 1e-4))); }
            a = mix(a, vec3(.98, .80, .66), smoothstep(aa, -aa, X.z)); }
          float sun = max(dot(n, L), 0.) * shade; c = a * (vec3(.60, .50, .64) * (.75 + .25 * n.y) + vec3(1.05, .88, .66) * sun); }
        vec3 v = (w - eye) / away; o = vec4(mix(c, sky(vec3(v.x, .02, v.z)), 1. - exp(-pow(away / 620., 1.6))), 1.); }`]
  };
  const progs = {}, meshes = [];
  function program([v, f]) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  function initGL() {
    for (const k in SHADERS) progs[k] = program(SHADERS[k]);
    for (let m = 0; m < 2; m++) {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      [[3, 0], [3, 12], [4, 24], [1, 40]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, at); });
      meshes[m] = { vao, vb, n: 0 };
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  function upload(m) {
    const b = ex.memory.buffer, q = meshes[m], use = m ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b, ex.verts_ptr(m), ex.verts_len(m)), use);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b, ex.index_ptr(m), ex.index_len(m)), use); q.n = ex.index_len(m);
  }
  function draw() {
    const { sky, main } = progs, v3 = (p, n, i) => gl.uniform3f(p.u[n], out[i], out[i + 1], out[i + 2]);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(main.p); gl.uniformMatrix4fv(main.u.vp, false, out.subarray(0, 16)); gl.uniform1f(main.u.time, out[19]); v3(main, 'eye', 16); gl.uniform1f(main.u.putt, out[35] === PUTTER ? 1 : 0);
    upload(1);
    // the sky goes in before the course because the updrafts are see-through
    gl.depthMask(false); gl.useProgram(sky.p); gl.uniform1f(sky.u.time, out[19]); v3(sky, 'eye', 16); v3(sky, 'R', 20); v3(sky, 'U', 24); v3(sky, 'F', 28); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    gl.useProgram(main.p); for (const m of [1, 0]) { gl.bindVertexArray(meshes[m].vao); gl.drawElements(gl.TRIANGLES, meshes[m].n, gl.UNSIGNED_INT, 0); }
  }

  // ---------------------------------------------------------------- sound (made on the spot, no files)
  let ac;
  function tone(f0, f1, len, vol, type = 'sine', wait = 0) {
    if (!ac || !$('sound').checked) return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  }
  function sounds(ev) {
    if (ev & BOUNCE) tone(170, 70, .1, .16); if (ev & TREE) tone(420, 160, .16, .12, 'triangle'); if (ev & PIN) tone(1500, 1300, .3, .12, 'triangle');
    if (ev & DRUM) { tone(130, 60, .4, .4); tone(390, 520, .25, .1); } if (ev & LOST) tone(420, 90, .9, .14);
    if (ev & HOLED) { tone(240, 120, .12, .3); [523, 659, 880].forEach((f, i) => tone(f, f, .5, .1, 'triangle', .12 + i * .1)); }
  }

  // ---------------------------------------------------------------- playing
  function start(i, alone) {
    if (!alone && i === 0) scores = []; single = alone; playing = true; hold = 0; phase = AIM;
    ex.load_hole(i); upload(0); $('menu').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); say(info.holes[i].tip, 9000); $('gl').focus();
  }
  function say(t, ms) { $('tip').textContent = t; tipUntil = performance.now() + ms; }
  function menu() {
    playing = false; hold = 0; $('hud').classList.add('hidden'); $('pin').classList.add('hidden'); $('card').classList.add('hidden'); $('menu').classList.remove('hidden');
    const b = load('best', null), h = load('holes', []); $('best').textContent = b ? `Your best round: ${b} (${vsPar(b, 36)})` : '';
    $('b-resume').classList.toggle('hidden', !out || phase === DONE || !out[33] && !scores.length);
    $('holes').innerHTML = info.holes.map((x, i) => `<button data-i="${i}">${i + 1}. ${x.name}<span>Par ${x.par}${h[i] ? `, best ${h[i]}` : ''}</span></button>`).join('');
  }
  const vsPar = (n, par) => n === par ? 'level par' : `${Math.abs(n - par)} ${n < par ? 'under' : 'over'} par`;
  function holeDone(ev) {
    const i = out[34], n = out[33], par = info.holes[i].par, d = n - par, best = load('holes', []), sunk = ev & HOLED;
    if (sunk && (!best[i] || n < best[i])) { best[i] = n; save('holes', best); }
    if (!single) scores[i] = n;
    const end = !single && i === 8, total = scores.reduce((a, b) => a + b, 0);
    if (end && (!load('best', 0) || total < load('best', 0))) save('best', total);
    $('card-t').textContent = !sunk ? 'Picked up' : n === 1 ? 'Hole in one!' : ({ '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' })[d] || `${d} over par`;
    $('card-s').textContent = !sunk ? 'Ten strokes is the most a hole can cost.' : `${n} stroke${n > 1 ? 's' : ''} on ${info.holes[i].name}.`;
    const pars = info.holes.slice(0, i + 1).reduce((a, h) => a + h.par, 0);
    $('card-b').innerHTML = single ? '' : scores.map((s, k) => `<tr><td>${k + 1}. ${info.holes[k].name}</td><td>par ${info.holes[k].par}</td><td>${s}</td></tr>`).join('') + `<tr><td>${end ? 'Final score' : 'So far'}</td><td>${vsPar(total, pars)}</td><td>${total}</td></tr>`;
    $('b-next').textContent = single || end ? 'Back to the menu' : 'Next hole'; $('b-next').onclick = () => single || end ? menu() : start(i + 1, false);
    $('b-again').classList.toggle('hidden', !single); $('b-again').onclick = () => start(i, true);
    setTimeout(() => { if (!playing) return; $('card').classList.remove('hidden'); $('b-next').focus(); }, sunk ? 1100 : 300);
  }
  const canPlay = () => playing && phase === AIM;
  const club = d => { if (canPlay() && !hold) ex.set_club(Math.max(0, Math.min(PUTTER, out[35] + d))); };
  function press() { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (canPlay() && !hold) { ex.overview(0); hold = performance.now(); } }
  function release() { if (!hold) return; hold = 0; if (!canPlay()) return; ex.shoot(power); out[35] === PUTTER ? tone(700, 400, .06, .2, 'triangle') : (tone(1100, 200, .07, .3, 'triangle'), tone(200, 70, .12, .25)); tipUntil = 0; }
  const strike = (x, y) => { if (canPlay()) ex.set_strike(x, y); };

  const keys = {};
  function input() {
    addEventListener('keydown', e => {
      if (!playing) return; const k = e.code; if (/^Arrow|Space/.test(k) && (e.target.id !== 'b-menu' || k !== 'Space')) e.preventDefault(); else if (k === 'Space') return;
      if (e.repeat) return; keys[k] = true;
      if (k === 'Space') press(); else if (k === 'ArrowUp') club(-1); else if (k === 'ArrowDown') club(1); else if (k === 'KeyV') $('b-view').click(); else if (k === 'KeyX') strike(0, 0); else if (k === 'Escape') hold ? hold = 0 : menu();
    });
    addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') { if (hold) e.preventDefault(); release(); } });
    addEventListener('blur', () => { hold = 0; for (const k in keys) keys[k] = false; });
    const drag = (el, fn, first) => { let on = null; el.onpointerdown = e => { on = e.clientX; el.setPointerCapture(e.pointerId); if (first) fn(e, 0); }; el.onpointermove = e => { if (on !== null) { fn(e, e.clientX - on); on = e.clientX; } }; el.onpointerup = el.onpointercancel = () => { on = null; }; };
    drag($('gl'), (e, dx) => canPlay() && ex.turn(-dx * (out[35] === PUTTER ? .0012 : .0022)));
    drag($('strike'), e => { const r = $('strike').getBoundingClientRect(); strike((e.clientX - r.x) / r.width * 2 - 1, 1 - (e.clientY - r.y) / r.height * 2); }, true);
    const s = $('b-swing'); s.onpointerdown = e => { s.setPointerCapture(e.pointerId); press(); }; s.onpointerup = release; s.onpointercancel = () => { hold = 0; };
    s.onkeydown = e => { if (e.code === 'Enter' && !e.repeat) press(); }; s.onkeyup = e => { if (e.code === 'Enter') release(); };
    s.oncontextmenu = e => e.preventDefault();
    $('b-down').onclick = () => club(1); $('b-up').onclick = () => club(-1); $('b-menu').onclick = menu; $('b-view').onclick = () => ex.overview(out[49] ? 0 : 1);
    $('b-round').onclick = () => start(0, false); $('b-resume').onclick = () => { playing = true; $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); };
    $('holes').onclick = e => { const b = e.target.closest('button'); if (b) start(+b.dataset.i, true); };
    $('sound').checked = load('sound', true); $('sound').onchange = () => save('sound', $('sound').checked);
  }

  const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  const metres = d => d < 10 ? d.toFixed(1) + ' m' : Math.round(d) + ' m';
  function hud(now) {
    const h = info.holes[out[34]], putting = out[35] === PUTTER, d = out[36], up = out[37], aim = phase === AIM;
    text('h-name', `${out[34] + 1}. ${h.name}`); text('h-info', `Par ${h.par}, stroke ${out[33] + (aim ? 1 : 0)}`);
    text('wind-n', out[42].toFixed(1) + ' m/s'); $('wind').firstElementChild.style.transform = `rotate(${Math.atan2(out[40], out[41])}rad)`;
    text('c-name', info.clubs[out[35]]); text('c-info', `Up to ${metres(out[39])}`); text('b-view', out[49] ? 'Back to the ball' : 'See the green');
    // the pin's distance over the club's reach, as a share of the bar
    const at = d / out[39]; $('mark').style.left = Math.min(at, 1) * 100 + '%'; $('mark').style.opacity = at <= 1 ? 1 : 0;
    $('fill').style.transform = `scaleX(${hold ? power : 0})`; text('b-swing', hold ? 'Let go to hit' : 'Hold to swing'); $('b-swing').disabled = !aim;
    $('dot').style.left = 50 + out[43] * 40 + '%'; $('dot').style.top = 50 - out[44] * 40 + '%'; $('strike').style.visibility = putting ? 'hidden' : '';
    if (now > tipUntil) text('tip', phase === 2 ? 'Into the clouds. One stroke added, and you play again from the same spot.' : aim && out[33] ? `${LIES[out[38]]}, ${metres(d)} to go` : '');
    const show = out[48] > 0 && phase !== DONE && d > 6; $('pin').classList.toggle('hidden', !show);
    if (show) { text('pin', metres(d) + (Math.abs(up) >= 1 ? `, ${Math.abs(Math.round(up))} m ${up > 0 ? 'up' : 'down'}` : '')); const x = Math.max(60, Math.min(innerWidth - 60, (out[46] * .5 + .5) * innerWidth)), y = Math.max(70, (.5 - out[47] * .5) * innerHeight); $('pin').style.transform = `translate(${x}px, ${y}px) translate(-50%, -160%)`; }
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, .1); last = now;
    const c = gl.canvas, k = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (canPlay()) {
      const t = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0); if (t) ex.turn(t * dt * (out[35] === PUTTER ? .18 : .45));
      const x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); if (x || y) strike(out[43] + x * dt * 1.4, out[44] + y * dt * 1.4);
    }
    if (hold) { const t = (now - hold) / 1500 % 2; power = Math.max(0, t < 1 ? t : 2 - t); } // up the bar and back down until you let go
    const ev = ex.frame(playing ? dt : 0, w / h, playing && !out?.[49] ? 1 : 0);
    out = new Float32Array(ex.memory.buffer, ex.out_ptr(), 64); // memory may have grown and moved
    const was = phase; phase = out[32]; draw();
    if (!playing) return; sounds(ev); hud(now); if (phase === DONE && was !== DONE) holeDone(ev);
  }
  async function boot() {
    try {
      gl = $('gl').getContext('webgl2', { antialias: true, alpha: false }); if (!gl) throw new Error('This browser can’t draw 3D games (it needs WebGL 2).');
      const res = await fetch('nimbus.wasm'); if (!res.ok) throw new Error('The game didn’t load. Reload the page to try again.');
      ex = (await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance.exports;
      ex.init((Math.random() * 1e9) | 0); info = JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ex.info_ptr(), ex.info_len())));
      initGL(); upload(0); input();
      $('gl').addEventListener('webglcontextlost', e => e.preventDefault()); $('gl').addEventListener('webglcontextrestored', () => { initGL(); upload(0); });
      menu(); $('b-round').disabled = false; $('b-round').textContent = 'Play nine holes'; requestAnimationFrame(loop);
    } catch (e) { $('b-round').textContent = 'Can’t start'; $('best').textContent = e.message; console.error(e); }
  }
  boot();
})();
