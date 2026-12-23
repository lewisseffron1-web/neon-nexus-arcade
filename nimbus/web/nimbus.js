/* Nimbus Nine browser shell.
   The game itself (course, ball, scoring, camera, models) runs in Rust (nimbus.wasm).
   This file draws the triangles Rust builds, passes input in, and shows the buttons, menu and scorecard. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('nimbus_' + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem('nimbus_' + k, JSON.stringify(v)); } catch (e) {} };
  const AIM = 0, DONE = 3, PUTTER = 6, LIES = ['On the green', 'Fairway', 'Rough', 'Sand', 'Drum', 'Water'];
  const BOUNCE = 1, HOLED = 2, LOST = 4, DRUM = 8, TREE = 16, PIN = 64, WATER = 128;
  const FRIENDS = ['#ff6b52', '#5cd9ff', '#ffd94d', '#b88cff', '#73f280', '#ff8ccc', '#ffa640', '#bfe6f2']; // the same as in render.rs
  const S = { units: 'm', aim: 100, volume: 70, quality: 'auto', slope: true, name: 'Guest ' + (1000 + Math.random() * 9000 | 0), ...load('settings', {}) };
  let ex, info, gl, out, playing = false, mode = 'round', course = 0, scores = [], lostTo = 0, hold = 0, power = 0, phase = AIM, last = 0, tipUntil = 0, zoom = 1, scale = 1, slow = 0;
  const tags = FRIENDS.map(c => { const e = document.createElement('div'); e.className = 'tag hidden'; e.style.color = c; document.body.append(e); return e; });

  // ---------------------------------------------------------------- drawing
  // each course has its own time of day: horizon, middle and top of the sky, sun glow, cloud shadow and cloud top, light, shade, grass tint
  const LOOKS = [
    [[1, .66, .47], [.86, .42, .50], [.36, .22, .47], [1, .75, .45], [.62, .36, .55], [1, .80, .68], [1.05, .88, .66], [.60, .50, .64], [1, 1, 1]],
    [[.84, .95, .95], [.45, .76, .90], [.13, .40, .74], [1, .96, .80], [.60, .76, .88], [1, 1, 1], [.80, .77, .66], [.62, .66, .70], [1.02, 1.0, .74]],
    [[.17, .40, .47], [.11, .20, .40], [.04, .05, .17], [.75, .90, 1], [.09, .13, .27], [.33, .48, .62], [.58, .78, .95], [.42, .47, .70], [.98, .92, .92]]
  ];
  const SKY = `uniform vec3 pal[9];
    vec3 sky(vec3 d) { float h = max(d.y, 0.); vec3 c = mix(pal[0], pal[1], smoothstep(0., .16, h)); c = mix(c, pal[2], smoothstep(.1, .62, h));
      float s = max(dot(d, normalize(vec3(.52, .30, .65))), 0.); return c + pal[3] * (pow(s, 900.) * 1.4 + pow(s, 14.) * .28); }`;
  const SHADERS = {
    sky: [`#version 300 es
      uniform vec3 R, U, F; out vec3 d; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); d = F + R * p.x + U * p.y; gl_Position = vec4(p, 1., 1.); }`,
    `#version 300 es
      precision highp float; in vec3 d; out vec4 o; uniform vec3 eye; uniform float time, night; ${SKY}
      float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      float fbm(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 7.) * .27 + ns(p * 4.3 + 3.) * .14 + ns(p * 8.7) * .08; }
      void main() { vec3 v = normalize(d); vec3 c = sky(v);
        if (night > .5 && v.y > 0.) { // stars and northern lights
          vec3 g = floor(v * 170.); float st = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5); c += step(.9975, st) * smoothstep(.55, .1, length(fract(v * 170.) - .5)) * smoothstep(.05, .3, v.y);
          float bend = atan(v.x, v.z) * 3. + ns(vec2(atan(v.x, v.z) * 2.5, time * .05)) * 2.; float band = smoothstep(.16, .0, abs(v.y - .30 - .09 * sin(bend))) * (.45 + .55 * ns(vec2(bend * 7., time * .25)));
          c += band * mix(vec3(.15, .85, .60), vec3(.55, .35, .95), smoothstep(.24, .42, v.y)) * .55; }
        if (v.y < -.002) { float t = (eye.y + 45.) / -v.y; vec2 p = (eye + v * t).xz * .011 + time * vec2(.006, .003); float a = fbm(p), b = fbm(p + vec2(.10, .13));
          vec3 k = mix(pal[4], pal[5], smoothstep(.25, .72, a) * .75 + clamp((a - b) * 2.4, -.25, .4)); c = mix(k, sky(vec3(v.x, 0., v.z)), smoothstep(200., 1500., t)); }
        o = vec4(c, 1.); }`],
    main: [`#version 300 es
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 x; layout(location=3) in vec2 kw;
      uniform mat4 vp; uniform float time; out vec3 w, N; out vec4 X; flat out float K; out float W;
      void main() { float k = kw.x; W = kw.y; w = p; if (k > 2.5) w.y += x.y + fract(x.x + time * .22) * (x.z - x.y); N = n; X = x; K = k; gl_Position = vp * vec4(w, 1.); }`,
    `#version 300 es
      precision highp float; in vec3 w, N; in vec4 X; in float W; flat in float K; out vec4 o; uniform vec3 eye; uniform float putt, time; ${SKY}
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
            a *= pal[8]; a = mix(a, vec3(.98, .80, .66), smoothstep(aa, -aa, X.z));
            float wa = max(fwidth(W), .02), wet = smoothstep(wa, -wa, W); a = mix(a, a * .72, smoothstep(1.6, .2, W) * (1. - wet)); // damp bank
            if (wet > 0.) { vec2 q = w.xz; float calm = smoothstep(140., 15., away); vec3 r = normalize(vec3(calm * (.05 * sin(q.x * 1.7 + time * 1.3 + sin(q.y * .9)) + .03 * sin(q.y * 3.1 - time * 1.9)), 1., calm * (.05 * sin(q.y * 1.5 - time * 1.1 + sin(q.x * 1.1)) + .03 * sin(q.x * 2.7 + time * 1.6))));
              vec3 e = normalize(w - eye), f = reflect(e, r); f.y = abs(f.y); float fr = .22 + .78 * pow(1. - max(dot(-e, r), 0.), 4.);
              vec3 pool = mix(vec3(.10, .42, .62), pal[2], .35) * (.75 + .25 * smoothstep(-6., 0., W)); pool = mix(pool, sky(f), fr) + pal[3] * pow(max(dot(f, L), 0.), 180.) * .8; pool = mix(pool, vec3(1.), .55 * smoothstep(-.55 - .15 * sin(time * 1.6 + q.x), -.05, W));
              o = vec4(mix(mix(a * (pal[7] + pal[6] * .5), pool, wet), sky(vec3(e.x, .02, e.z)), 1. - exp(-pow(away / 620., 1.6))), 1.); return; } }
          float sun = max(dot(n, L), 0.) * shade; c = a * (pal[7] * (.75 + .25 * n.y) + pal[6] * sun); }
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
      [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, at); });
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
    const look = LOOKS[out[34] / 9 | 0].flat();
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(main.p); gl.uniformMatrix4fv(main.u.vp, false, out.subarray(0, 16)); gl.uniform1f(main.u.time, out[19]); v3(main, 'eye', 16); gl.uniform1f(main.u.putt, S.slope && out[35] === PUTTER ? 1 : 0); gl.uniform3fv(main.u['pal[0]'], look);
    upload(1);
    // the sky goes in before the course because the updrafts are see-through
    gl.depthMask(false); gl.useProgram(sky.p); gl.uniform3fv(sky.u['pal[0]'], look); gl.uniform1f(sky.u.night, out[34] >= 18 ? 1 : 0); gl.uniform1f(sky.u.time, out[19]); v3(sky, 'eye', 16); v3(sky, 'R', 20); v3(sky, 'U', 24); v3(sky, 'F', 28); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    gl.useProgram(main.p); for (const m of [1, 0]) { gl.bindVertexArray(meshes[m].vao); gl.drawElements(gl.TRIANGLES, meshes[m].n, gl.UNSIGNED_INT, 0); }
  }

  // ---------------------------------------------------------------- sound (made on the spot, no files)
  let ac;
  function tone(f0, f1, len, vol, type = 'sine', wait = 0) {
    if (!ac || !S.volume) return; vol *= S.volume / 70; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  }
  function sounds(ev) {
    if (ev & BOUNCE) tone(170, 70, .1, .16); if (ev & TREE) tone(420, 160, .16, .12, 'triangle'); if (ev & PIN) tone(1500, 1300, .3, .12, 'triangle');
    if (ev & DRUM) { tone(130, 60, .4, .4); tone(390, 520, .25, .1); } if (ev & WATER) { tone(900, 140, .22, .2); tone(320, 60, .5, .2, 'triangle', .06); } else if (ev & LOST) tone(420, 90, .9, .14);
    if (ev & HOLED) { tone(240, 120, .12, .3); [523, 659, 880].forEach((f, i) => tone(f, f, .5, .1, 'triangle', .12 + i * .1)); }
  }

  // ---------------------------------------------------------------- playing
  // mode: 'round' (nine holes alone), 'single' (one hole) or 'net' (with friends, who all get the same wind)
  function start(i, how, seed = Math.random() * 1e9 | 0) {
    mode = how; course = i / 9 | 0; if (how === 'round' && i % 9 === 0) scores = []; playing = true; hold = 0; phase = AIM;
    ex.load_hole(i, seed); ex.zoom(zoom = 1); upload(0); paintMap(); $('menu').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); say(info.holes[i].tip, 9000); $('gl').focus();
  }
  function say(t, ms) { $('tip').textContent = t; tipUntil = performance.now() + ms; }
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const parOf = c => info.holes.slice(c * 9, c * 9 + 9).reduce((a, h) => a + h.par, 0);
  const vsPar = (n, par) => n === par ? 'level par' : `${Math.abs(n - par)} ${n < par ? 'under' : 'over'} par`;
  function menu(tab) {
    playing = false; hold = 0; for (const id of ['hud', 'pin', 'card']) $(id).classList.add('hidden'); for (const t of tags) t.classList.add('hidden'); $('menu').classList.remove('hidden');
    $('b-resume').classList.toggle('hidden', !started()); if (typeof tab === 'string') showTab(tab); drawCourses(); Net.draw();
  }
  const started = () => out && phase !== DONE && (out[33] > 0 || mode === 'round' && scores.length > 0 || mode === 'net' && Net.live);
  function showTab(t) { for (const b of $('tabs').children) { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); $('tab-' + b.dataset.tab).classList.toggle('hidden', !on); } }
  function drawCourses() {
    const h = load('holes', []), b = load('best_' + course, 0);
    for (const box of [$('courses'), $('net-courses')]) box.replaceChildren(...info.courses.map((c, i) => { const e = el('button', { className: 'course c' + i, onclick: () => { course = i; drawCourses(); if (!started() && !Net.live) { ex.load_hole(i * 9, 1); upload(0); } } }, el('b', { textContent: c }), el('span', { textContent: `9 holes, par ${parOf(i)}` })); e.setAttribute('aria-pressed', i === course); return e; }));
    $('best').textContent = b ? `Your best round here: ${b} (${vsPar(b, parOf(course))})` : '';
    $('b-round').textContent = `Play ${info.courses[course]}`;
    $('holes').replaceChildren(...info.holes.slice(course * 9, course * 9 + 9).map((x, i) => el('button', { onclick: () => Net.busy() || start(course * 9 + i, 'single') }, `${i + 1}. ${x.name}`, el('span', { textContent: `Par ${x.par}${h[course * 9 + i] ? `, best ${h[course * 9 + i]}` : ''}` }))));
  }
  const row = cells => el('tr', {}, ...cells.map(c => el('td', { textContent: c })));
  function holeDone(ev) {
    const i = out[34], n = out[33], par = info.holes[i].par, d = n - par, best = load('holes', []), sunk = ev & HOLED, k = i % 9;
    if (sunk && (!best[i] || n < best[i])) { best[i] = n; save('holes', best); }
    $('card-t').textContent = !sunk ? 'Picked up' : n === 1 ? 'Hole in one!' : ({ '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' })[d] || `${d} over par`;
    $('card-s').textContent = !sunk ? 'Ten strokes is the most a hole can cost.' : `${n} stroke${n > 1 ? 's' : ''} on ${info.holes[i].name}.`;
    $('card').classList.toggle('net', mode === 'net');
    if (mode === 'net') Net.finished(i, n);
    else {
      if (mode === 'round') scores[k] = n;
      const end = mode === 'round' && k === 8, total = scores.reduce((a, b) => a + b, 0), pars = info.holes.slice(i - k, i + 1).reduce((a, h) => a + h.par, 0), key = 'best_' + course;
      if (end && (!load(key, 0) || total < load(key, 0))) save(key, total);
      $('card-b').replaceChildren(...mode === 'single' ? [] : [...scores.map((s, j) => row([`${j + 1}. ${info.holes[i - k + j].name}`, `par ${info.holes[i - k + j].par}`, s])), row([end ? 'Final score' : 'So far', vsPar(total, pars), total])]);
      const back = mode === 'single' || end;
      $('b-next').textContent = back ? 'Back to the menu' : 'Next hole'; $('b-next').disabled = false; $('b-next').onclick = () => { if (end) scores = []; back ? menu() : start(i + 1, 'round'); };
      $('b-again').classList.toggle('hidden', mode !== 'single'); $('b-again').onclick = () => start(i, 'single');
    }
    setTimeout(() => { if (!playing || phase !== DONE || out[34] !== i) return; $('card').classList.remove('hidden'); $('b-next').focus(); }, sunk ? 1100 : 300);
  }

  // ---------------------------------------------------------------- friends: everyone plays the same hole at once, and the next one starts when all are done
  // shortcut: each browser counts its own strokes, so a cheat could lie. Move scoring to the server if it ever feeds a public leaderboard.
  const Net = {
    seat: null, players: [], live: false, h: null, w: 0, scores: {}, timer: 0, es: null, sent: 0,
    async post(path, body) { try { const r = await fetch('/api/play/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false, error: 'Can’t reach the server. Check your connection and try again.' }; } },
    say(t) { $('net-msg').textContent = t; },
    async enter(path, code) { // create or join
      if (this.wait) return; this.wait = true; this.say(''); const r = await this.post(path, { game: 'nimbus', name: S.name, code }); this.wait = false;
      if (!r.ok) return this.say(r.error || 'That didn’t work. Try again.');
      this.attach({ code: r.code, token: r.token, seat: r.seat });
    },
    attach(seat) {
      this.seat = seat; this.clear(); try { sessionStorage.setItem('nimbus_seat', JSON.stringify(seat)); } catch (e) {}
      history.replaceState(null, '', '#' + seat.code);
      const es = this.es = new EventSource(`/api/play/events?code=${seat.code}&token=${seat.token}`), on = (n, f) => es.addEventListener(n, e => { if (this.es === es) f(JSON.parse(e.data)); });
      on('room', r => { const was = this.players; this.players = r.players; for (const p of was) if (!r.players.some(q => q.seat === p.seat)) ex.other(p.seat, 0, 0, 0, 0); this.draw(); this.check(); });
      on('init', d => { const live = this.live; this.clear(); for (const m of d.history) this.take(m.from, m.data, true); this.catchUp(live); });
      on('msg', m => this.take(m.from, m.data));
      on('out', () => this.end('You opened this round somewhere else.'));
      // a refresh also cuts the connection: wait, so leaving the page doesn't look like the round closing
      es.onerror = () => setTimeout(() => { if (this.es === es && es.readyState === 2) this.end('That round has closed.'); }, 500);
      this.draw();
    },
    clear() { this.live = false; this.h = null; this.scores = {}; clearTimeout(this.timer); this.timer = 0; },
    end(why) { if (this.es) this.es.close(); this.es = null; this.seat = null; this.players = []; this.clear(); try { sessionStorage.removeItem('nimbus_seat'); } catch (e) {} history.replaceState(null, '', location.pathname); for (let i = 0; i < 8; i++) ex.other(i, 0, 0, 0, 0); if (mode === 'net') { phase = DONE; menu('friends'); } this.say(why); this.draw(); },
    leave() { const s = this.seat; this.end(''); if (s) this.post('leave', s); },
    busy() { if (this.live) { this.say('You’re in a round with friends. Leave it first to play on your own.'); showTab('friends'); } return this.live; },
    here() { return this.players.filter(p => p.connected); },
    host() { return Math.min(...this.here().map(p => p.seat)); },
    isHost() { return !!this.seat && this.host() === this.seat.seat; },
    async send(data) { if (this.seat) { const s = this.seat, r = await this.post('send', { code: s.code, token: s.token, data }); return r.ok; } },
    tell(data) { this.take(this.seat.seat, data); return this.send(data); },
    // messages come from other people's browsers, so check every field
    take(from, d, old) {
      if (!d || typeof d !== 'object') return; const hole = Number.isInteger(d.h) && d.h >= 0 && d.h < info.holes.length;
      if (d.t === 'reset' && (old || from === this.host())) this.clear();
      else if (d.t === 'hole' && hole && Number.isInteger(d.w) && (old || from === this.host())) { clearTimeout(this.timer); this.timer = 0; this.h = d.h; this.w = d.w; this.live = true; if (!old) start(d.h, 'net', d.w); }
      else if (d.t === 'done' && hole && Number.isInteger(d.n) && d.n > 0 && d.n <= 10) { (this.scores[from] = this.scores[from] || {})[d.h] = d.n; if (!old) { ex.other(from, 0, 0, 0, 0); this.check(); } }
      else if (d.t === 's' && !old && mode === 'net' && d.h === this.h && from !== this.seat.seat && Array.isArray(d.p) && d.p.length === 3 && d.p.every(Number.isFinite)) ex.other(from, 1, ...d.p);
    },
    // after joining or losing the connection for a moment
    catchUp(live) { if (this.h === null) return; if (!(live && mode === 'net' && out && out[34] === this.h)) { start(this.h, 'net', this.w); if (this.did(this.seat.seat)) { playing = false; phase = DONE; $('hud').classList.add('hidden'); $('card-t').textContent = 'Hole finished'; $('card-s').textContent = ''; $('card').classList.remove('hidden'); } } this.check(); },
    did(seat) { return (this.scores[seat] || {})[this.h]; },
    async begin() { if (!this.isHost()) return; const h = course * 9; if (await this.tell({ t: 'reset' })) await this.go(h); },
    go(h) { return this.tell({ t: 'hole', h, w: Math.random() * 1e9 | 0 }); },
    finished(h, n) { this.tell({ t: 'done', h, n }); this.table(); },
    check() {
      if (this.h === null) return; this.table(); const all = this.here().length && this.here().every(p => this.did(p.seat));
      if (all && this.h % 9 < 8 && this.isHost() && !this.timer) this.timer = setTimeout(() => this.go(this.h + 1), 6000);
      if (!all) { clearTimeout(this.timer); this.timer = 0; }
    },
    table() {
      if (this.h === null || !this.seat) return; const first = this.h - this.h % 9, end = this.h % 9 === 8, waiting = this.here().filter(p => !this.did(p.seat)), sum = p => Object.values(this.scores[p.seat] || {}).reduce((a, b) => a + b, 0), n = p => Object.keys(this.scores[p.seat] || {}).length;
      const par = p => Object.keys(this.scores[p.seat] || {}).reduce((a, h) => a + info.holes[h].par, 0);
      // most holes finished first, then fewest strokes, so joining late is no advantage
      const order = [...this.players].sort((a, b) => n(b) - n(a) || sum(a) - sum(b));
      $('card-b').replaceChildren(row(['After hole ' + (this.h - first + 1), 'This hole', 'Total']), ...order.map(p => { const r = row([p.name + (p.seat === this.seat.seat ? ' (you)' : ''), this.did(p.seat) || '…', n(p) ? `${sum(p)}, ${vsPar(sum(p), par(p))}` : '…']); r.firstChild.style.color = FRIENDS[p.seat]; return r; }));
      const done = !waiting.length, b = $('b-next'), host = this.isHost(); $('b-again').classList.add('hidden');
      if (end && done) { b.textContent = 'Back to the lobby'; b.disabled = false; b.onclick = () => { this.live = false; menu('friends'); }; }
      else { b.disabled = !host; b.textContent = done ? (host ? 'Next hole now' : 'Next hole in a moment') : host && !end ? 'Go on without waiting' : `Waiting for ${waiting.map(p => p.name).join(', ')}`.slice(0, 40); b.onclick = () => end ? 0 : this.go(this.h + 1); if (end) b.disabled = true; }
    },
    link() { return location.origin + '/nimbus/#' + this.seat.code; },
    draw() {
      const on = !!this.seat; $('net-out').classList.toggle('hidden', on); $('net-in').classList.toggle('hidden', !on); if (!on) return;
      $('net-code').textContent = this.seat.code; $('net-link').value = this.link(); const host = this.isHost();
      $('net-who').replaceChildren(...this.players.map(p => { const e = el('li', {}, el('i'), p.name + (p.seat === this.seat.seat ? ' (you)' : '') + (p.seat === this.host() ? ', host' : '') + (p.connected ? '' : ', reconnecting')); e.firstChild.style.background = FRIENDS[p.seat]; return e; }));
      $('net-pick').classList.toggle('hidden', !host || this.live); $('net-wait').textContent = this.live ? 'The round is on.' : host ? '' : 'Waiting for the host to pick a course and start.';
    },
    // where my ball is, a few times a second while it moves
    share(now) { if (mode !== 'net' || !this.live || phase === DONE) return; const moving = phase === 1; if (now - this.sent > 260 && (moving || this.moved)) { this.sent = now; this.moved = moving; this.send({ t: 's', h: out[34], p: [out[52], out[53], out[54]].map(v => +v.toFixed(2)) }); } }
  };

  // ---------------------------------------------------------------- mini map
  const pic = document.createElement('canvas');
  function paintMap() {
    pic.width = ex.map_w(); pic.height = ex.map_h(); const n = pic.width * pic.height * 4;
    pic.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(ex.memory.buffer, ex.map_ptr(), n).slice(), pic.width), 0, 0);
  }
  function mapFit() { const c = $('map'), w = c.clientWidth, h = c.clientHeight, s = Math.min(w / pic.width, h / pic.height); return { w, h, s, x: (w - pic.width * s) / 2, y: (h - pic.height * s) / 2 }; }
  function drawMap() {
    const c = $('map'), f = mapFit(), k = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'); if (!f.w) return;
    if (c.width !== Math.round(f.w * k)) { c.width = Math.round(f.w * k); c.height = Math.round(f.h * k); }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, f.w, f.h); g.imageSmoothingQuality = 'high'; g.drawImage(pic, f.x, f.y, pic.width * f.s, pic.height * f.s);
    const at = (x, z) => [f.x + (out[58] - x) * f.s, f.y + (out[59] - z) * f.s], dot = (x, z, r, col) => { g.beginPath(); g.arc(...at(x, z), r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#2a1838'; g.stroke(); };
    if (phase === AIM) { g.beginPath(); g.moveTo(...at(out[52], out[54])); g.lineTo(...at(out[60], out[61])); g.setLineDash([4, 3]); g.lineWidth = 2; g.strokeStyle = '#fff4e3'; g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(...at(out[60], out[61]), 4, 0, 7); g.stroke(); }
    const [px, py] = at(out[50], out[51]); g.fillStyle = '#ff6b52'; g.fillRect(px - 1, py - 11, 2, 11); g.beginPath(); g.moveTo(px + 1, py - 11); g.lineTo(px + 9, py - 8); g.lineTo(px + 1, py - 5); g.fill();
    for (let i = 0; i < 8; i++) if (out[69 + i * 6]) dot(out[67 + i * 6], out[68 + i * 6], 3.5, FRIENDS[i]);
    dot(out[52], out[54], 4, '#fff');
  }
  const canPlay = () => playing && phase === AIM;
  const club = d => { if (canPlay() && !hold) ex.set_club(Math.max(0, Math.min(PUTTER, out[35] + d))); };
  function press() { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (canPlay() && !hold) { ex.overview(0); hold = performance.now(); } }
  function release() { if (!hold) return; hold = 0; if (!canPlay()) return; ex.shoot(power); out[35] === PUTTER ? tone(700, 400, .06, .2, 'triangle') : (tone(1100, 200, .07, .3, 'triangle'), tone(200, 70, .12, .25)); tipUntil = 0; }
  const strike = (x, y) => { if (canPlay()) ex.set_strike(x, y); };

  const keys = {};
  function input() {
    addEventListener('keydown', e => {
      if (!playing || e.target.closest('input, select')) return; const k = e.code; if (/^Arrow|Space/.test(k) && (e.target.id !== 'b-menu' || k !== 'Space')) e.preventDefault(); else if (k === 'Space') return;
      if (e.repeat) return; keys[k] = true;
      if (k === 'Space') press(); else if (k === 'ArrowUp') club(-1); else if (k === 'ArrowDown') club(1); else if (k === 'KeyV') $('b-view').click(); else if (k === 'KeyX') strike(0, 0); else if (k === 'Escape') hold ? hold = 0 : menu();
    });
    addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') { if (hold) e.preventDefault(); release(); } });
    addEventListener('blur', () => { hold = 0; for (const k in keys) keys[k] = false; });
    const drag = (el, fn, first) => { let on = null; el.onpointerdown = e => { on = e.clientX; el.setPointerCapture(e.pointerId); if (first) fn(e, 0); }; el.onpointermove = e => { if (on !== null) { fn(e, e.clientX - on); on = e.clientX; } }; el.onpointerup = el.onpointercancel = () => { on = null; }; };
    drag($('gl'), (e, dx) => canPlay() && ex.turn(-dx * (out[35] === PUTTER ? .0012 : .0022) * S.aim / 100));
    drag($('strike'), e => { const r = $('strike').getBoundingClientRect(); strike((e.clientX - r.x) / r.width * 2 - 1, 1 - (e.clientY - r.y) / r.height * 2); }, true);
    const s = $('b-swing'); s.onpointerdown = e => { s.setPointerCapture(e.pointerId); press(); }; s.onpointerup = e => { const r = s.getBoundingClientRect(); e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom ? hold = 0 : release(); }; s.onpointercancel = () => { hold = 0; };
    s.onkeydown = e => { if (e.code === 'Enter' && !e.repeat) press(); }; s.onkeyup = e => { if (e.code === 'Enter') release(); };
    s.oncontextmenu = e => e.preventDefault();
    $('b-down').onclick = () => club(1); $('b-up').onclick = () => club(-1); $('b-menu').onclick = () => menu(); $('b-view').onclick = () => ex.overview(out[49] ? 0 : 1);
    $('b-round').onclick = () => Net.busy() || start(course * 9, 'round'); $('b-resume').onclick = () => { playing = true; $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); };
    // pinch or scroll to zoom
    const touch = new Map(); let gap = 0; const g = $('gl'), spread = () => { const [a, b] = [...touch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    g.addEventListener('wheel', e => { e.preventDefault(); ex.zoom(zoom = Math.max(.5, Math.min(3, zoom * Math.exp(e.deltaY * .001)))); }, { passive: false });
    g.addEventListener('pointerdown', e => { touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) gap = spread(); });
    g.addEventListener('pointermove', e => { if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) { const n = spread(); if (n > 10) ex.zoom(zoom = Math.max(.5, Math.min(3, zoom * gap / n))); gap = n; } });
    for (const n of ['pointerup', 'pointercancel']) g.addEventListener(n, e => touch.delete(e.pointerId));
    // tap the mini map to aim there
    $('map').onclick = e => { if (!canPlay()) return; const r = $('map').getBoundingClientRect(), f = mapFit(), x = out[58] - (e.clientX - r.x - f.x) / f.s, z = out[59] - (e.clientY - r.y - f.y) / f.s, a = Math.atan2(x - out[52], z - out[54]) - out[55]; ex.turn(Math.atan2(Math.sin(a), Math.cos(a))); };
    $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
    // settings: each control is named after the setting it changes
    for (const c of document.querySelectorAll('[data-set]')) {
      const k = c.dataset.set, box = c.type === 'checkbox', num = c.type === 'range'; if (box) c.checked = S[k]; else c.value = S[k];
      c.oninput = () => { S[k] = box ? c.checked : num ? +c.value : c.value; if (k === 'quality') scale = 1; save('settings', S); };
    }
    $('name').onchange = () => { $('name').value = S.name = S.name.replace(/\s+/g, ' ').trim() || 'Guest'; save('settings', S); };
    $('net-make').onclick = () => Net.enter('create'); $('net-join').onsubmit = e => { e.preventDefault(); const c = $('net-join-code').value.trim().toUpperCase(); c.length === 5 ? Net.enter('join', c) : Net.say('A code is 5 letters and numbers.'); };
    $('net-start').onclick = () => Net.begin(); $('net-leave').onclick = () => Net.leave();
    $('net-copy').onclick = async () => { $('net-link').select(); try { await navigator.clipboard.writeText(Net.link()); Net.say('Link copied. Send it to your friends.'); } catch (e) { Net.say('Copy the link in the box and send it to your friends.'); } };
  }

  const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  const metres = (d, u = S.units, v = u === 'yd' ? d * 1.0936 : d) => `${v < 10 ? v.toFixed(1) : Math.round(v)} ${u}`;
  const WINDS = [[1, 'Calm'], [2.5, 'Light'], [4, 'Breezy'], [9, 'Strong']];
  function hud(now) {
    const h = info.holes[out[34]], putting = out[35] === PUTTER, d = out[36], up = out[37], aim = phase === AIM, wind = out[42];
    text('h-name', `${out[34] % 9 + 1}. ${h.name}`); text('h-info', `Par ${h.par}, stroke ${out[33] + (aim ? 1 : 0)}`);
    text('wind-n', S.units === 'yd' ? Math.round(wind * 2.237) + ' mph' : wind.toFixed(1) + ' m/s'); text('wind-w', WINDS.find(w => wind < w[0])[1]);
    $('needle').setAttribute('transform', `rotate(${Math.atan2(out[40], out[41]) * 57.2958} 30 30) translate(30 30) scale(1 ${.55 + wind / 5.5 * .45}) translate(-30 -30)`);
    text('c-name', info.clubs[out[35]]); text('c-info', `Up to ${metres(out[39])}`); text('b-view', out[49] ? 'Back to the ball' : 'See the green');
    $('mark').style.left = out[62] * 100 + '%';
    $('fill').style.transform = `scaleX(${hold ? power : 0})`; text('b-swing', hold ? 'Let go to hit' : 'Hold to swing'); $('b-swing').disabled = !aim;
    $('dot').style.left = 50 + out[43] * 40 + '%'; $('dot').style.top = 50 - out[44] * 40 + '%'; $('strike').style.visibility = putting ? 'hidden' : '';
    if (now > tipUntil) text('tip', phase === 2 ? (lostTo & WATER ? 'Splash! ' : 'Into the clouds. ') + 'One stroke added, and you play again from the same spot.' : aim && out[33] ? `${LIES[out[38]]}, ${metres(d)} to go` : '');
    const show = out[48] > 0 && phase !== DONE && d > 6; $('pin').classList.toggle('hidden', !show);
    if (show) { text('pin', metres(d) + (Math.abs(up) >= 1 ? `, ${metres(Math.abs(up))} ${up > 0 ? 'up' : 'down'}` : '')); const x = Math.max(60, Math.min(innerWidth - 60, (out[46] * .5 + .5) * innerWidth)), y = Math.max(70, (.5 - out[47] * .5) * innerHeight); $('pin').style.transform = `translate(${x}px, ${y}px) translate(-50%, -160%)`; }
    for (let i = 0; i < 8; i++) { const o = 64 + i * 6, p = out[o + 2] > 0 && Net.players.find(q => q.seat === i), t = tags[i]; t.classList.toggle('hidden', !p); if (p) { if (t.textContent !== p.name) t.textContent = p.name; t.style.transform = `translate(${(out[o] * .5 + .5) * innerWidth}px, ${(.5 - out[o + 1] * .5) * innerHeight}px) translate(-50%, -100%)`; } }
    drawMap();
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, .1); last = now;
    // on Automatic, draw fewer dots when the device can't keep up, so it stays smooth
    slow += ((dt > .024 ? 1 : 0) - slow) * .02; if (S.quality === 'auto' && playing && slow > .6 && scale > .65) { scale *= .85; slow = 0; }
    const c = gl.canvas, k = S.quality === 'low' ? .7 : S.quality === 'high' ? Math.min(devicePixelRatio || 1, 3) : Math.min(devicePixelRatio || 1, 2) * scale, w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (canPlay()) {
      const t = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0); if (t) ex.turn(t * dt * (out[35] === PUTTER ? .18 : .45) * S.aim / 100);
      const x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); if (x || y) strike(out[43] + x * dt * 1.4, out[44] + y * dt * 1.4);
    }
    if (hold) { const t = (now - hold) / 1500 % 2; power = Math.max(0, t < 1 ? t : 2 - t); } // up the bar and back down until you let go
    const ev = ex.frame(playing ? dt : 0, w / h, playing && !out?.[49] ? 1 : 0);
    out = new Float32Array(ex.memory.buffer, ex.out_ptr(), 128); // memory may have grown and moved
    const was = phase; phase = out[32]; draw();
    if (!playing) return; if (ev & LOST) lostTo = ev; sounds(ev); Net.share(now); hud(now); if (phase === DONE && was !== DONE) holeDone(ev);
  }
  async function boot() {
    try {
      gl = $('gl').getContext('webgl2', { antialias: true, alpha: false }); if (!gl) throw new Error('This browser can’t draw 3D games (it needs WebGL 2).');
      const res = await fetch('nimbus.wasm'); if (!res.ok) throw new Error('The game didn’t load. Reload the page to try again.');
      ex = (await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance.exports;
      ex.init(); info = JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ex.info_ptr(), ex.info_len())));
      initGL(); upload(0); input();
      $('gl').addEventListener('webglcontextlost', e => e.preventDefault()); $('gl').addEventListener('webglcontextrestored', () => { initGL(); upload(0); });
      paintMap(); menu('play'); $('b-round').disabled = false; requestAnimationFrame(loop);
      const code = location.hash.slice(1).toUpperCase(); let seat; try { seat = JSON.parse(sessionStorage.getItem('nimbus_seat')); } catch (e) {}
      if (seat && (!code || code === seat.code)) Net.attach(seat); else if (/^[A-Z0-9]{5}$/.test(code)) { $('net-join-code').value = code; showTab('friends'); Net.say('Your friend is waiting. Pick a name, then press Join.'); $('name').focus(); }
    } catch (e) { $('b-round').textContent = 'Can’t start'; $('best').textContent = e.message; console.error(e); }
  }
  boot();
})();
