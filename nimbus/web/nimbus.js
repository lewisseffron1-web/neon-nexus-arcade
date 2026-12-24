/* Nimbus Nine browser shell.
   The game itself (course, ball, scoring, camera, models) runs in Rust (nimbus.wasm).
   draw.js colours the picture. This file passes input in, and shows the buttons, menu and scorecard. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('nimbus_' + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem('nimbus_' + k, JSON.stringify(v)); } catch (e) {} };
  const AIM = 0, DONE = 3, PUTTER = 9, LIES = ['On the green', 'Fairway', 'Rough', 'Sand', 'Drum', 'Water'];
  const BOUNCE = 1, HOLED = 2, LOST = 4, DRUM = 8, TREE = 16, PIN = 64, WATER = 128, RING = 256, SKIM = 512, KNOCK = 1024, LIP = 2048;
  const FRIENDS = ['#ff6b52', '#5cd9ff', '#ffd94d', '#b88cff', '#73f280', '#ff8ccc', '#ffa640', '#bfe6f2']; // the same as in render.rs
  // what the rings give you, in the order of BOOSTS in ball.rs, with the colours of RING_COLOURS in game.rs
  const POWERS = [
    { name: 'Rocket', does: 'About a fifth more distance', col: '#ff5c29', icon: 'M12 2c4 3 5 7 5 11l3 4-4 1-2 3h-4l-2-3-4-1 3-4c0-4 1-8 5-11z' },
    { name: 'Still air', does: 'No wind on this shot', col: '#4dbfff', icon: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6' },
    { name: 'Magnet', does: 'The hole pulls in a ball rolling close by', col: '#f2479e', icon: 'M5 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0zM5 7h4M15 7h4' },
    { name: 'Glide', does: 'Floats down slowly and flies further', col: '#9e73ff', icon: 'M2 13C8 5 14 3 22 3c-1 7-5 13-13 15l-3 3 1-5z' },
    { name: 'Skimmer', does: 'Skips over water up to three times', col: '#1fd9a8', icon: 'M2 18c3-3 5-3 7 0s5 3 7 0 4-3 6 0M3 11c3-6 6-6 8 0M12 11c2-4 5-4 7 0' }
  ];
  const WINDS = [[1, 'Calm'], [2.5, 'Light'], [4, 'Breezy'], [9, 'Strong']], windName = w => WINDS.find(x => w < x[0])[1];
  // what the host of a round with friends can choose, besides the course. The first of each is the usual one.
  const RULES = [
    ['Holes', [9, 'All nine'], [6, 'First six'], [3, 'First three']],
    ['Wind', ['', 'Any'], ...WINDS.map(w => [w[1], w[1]])],
    ['Time for each shot', [0, 'No limit'], [30, '30 seconds'], [20, '20 seconds'], [15, '15 seconds'], [10, '10 seconds']],
    ['Most strokes on a hole', [() => 10, 'Ten'], [par => par + 3, '3 over par'], [par => par * 2, 'Double par']]
  ];
  // your records, and the balls they win you. A ball is yours as soon as its test passes
  const T = { holes: 0, birdies: 0, eagles: 0, aces: 0, drive: 0, putt: 0, rings: 0, water: 0, clouds: 0, streak: 0, ...load('stats', {}) };
  const BALLS = [
    ['White', '#fafaf5', 'Yours from the start', () => 1], ['Apricot', '#ffa45c', 'Yours from the start', () => 1],
    ['Puddle', '#4fb4ff', 'Hit a ball into the water', () => T.water], ['Hoopla', '#2fe0b4', 'Fly through 10 rings', () => T.rings / 10],
    ['Robin', '#ff5d4a', 'Make a birdie', () => T.birdies], ['Castaway', '#b18cff', 'Lose 5 balls in the clouds', () => T.clouds / 5],
    ['Meteor', '#ff8a1f', 'Hit your driver 200 metres', () => T.drive / 200], ['Long Way Home', '#9be44c', 'Hole a putt from 10 metres', () => T.putt / 10],
    ['Habit', '#ff8ccb', 'Play today’s holes 3 days in a row', () => T.streak / 3], ['High Flyer', '#7fe9ff', 'Make an eagle', () => T.eagles],
    ['Lucky Gold', '#ffcf3f', 'Get a hole in one', () => T.aces]
  ];
  const S = { ball: 0, units: 'm', aim: 100, volume: 70, quality: 'auto', slope: true, name: 'Guest ' + (1000 + Math.random() * 9000 | 0), ...load('settings', {}) };
  let ex, info, gl, out, playing = false, mode = 'round', course = 0, lostTo = 0, hold = 0, pull = null, power = 0, phase = AIM, last = 0, tipUntil = 0, zoom = 1, note = 0, scale = 1, slow = 0;
  const tags = FRIENDS.map(c => { const e = document.createElement('div'); e.className = 'tag hidden'; e.style.color = c; document.body.append(e); return e; });

  // ---------------------------------------------------------------- sound (made on the spot, no files)
  let ac;
  function tone(f0, f1, len, vol, type = 'sine', wait = 0) {
    if (!ac || !S.volume) return; vol *= S.volume / 70; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  }
  function sounds(ev) {
    if (ev & BOUNCE) tone(170, 70, .1, .16); if (ev & TREE) tone(420, 160, .16, .12, 'triangle'); if (ev & PIN) tone(1500, 1300, .3, .12, 'triangle');
    if (ev & DRUM) { tone(130, 60, .4, .4); tone(390, 520, .25, .1); } if (ev & WATER) { tone(900, 140, .22, .2); tone(320, 60, .5, .2, 'triangle', .06); } else if (ev & LOST) tone(420, 90, .9, .14);
    if (ev & SKIM) tone(700, 240, .16, .2); if (ev & RING) [659, 988, 1319].forEach((f, i) => tone(f, f * 1.01, .35, .13, 'triangle', i * .07));
    if (ev & KNOCK) tone(620, 300, .07, .16, 'triangle'); if (ev & LIP) tone(480, 700, .09, .10, 'triangle');
    if (ev & HOLED) { tone(240, 120, .12, .3); [523, 659, 880].forEach((f, i) => tone(f, f, .5, .1, 'triangle', .12 + i * .1)); }
  }

  // ---------------------------------------------------------------- playing
  // mode: 'round' (nine holes alone), 'daily' (today's three), 'single' (one hole) or 'net' (with friends, who all get the same wind)
  // trip: the round or daily being played: its holes, the scores so far, and which day it is for
  let trip = null, shot = 0;
  const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  // one hole from each course, picked by the date, so everyone gets the same ones
  const daily = day => [0, 1, 2].map(k => k * 9 + (Math.imul(day * 31 + k * 977, 0x9E3779B1) >>> 8) % 9);
  // shortcut: a round is saved after each hole, so coming back starts the current hole again from its tee
  const saved = how => { const t = load('trip_' + how, null); return t && Array.isArray(t.holes) && Array.isArray(t.scores) && t.scores.length < t.holes.length && t.holes.every(h => info.holes[h]) && (how === 'round' || t.day === today()) ? t : null; };
  function play(t) { if (Net.busy()) return; trip = t; const k = t.scores.length; if (!k) save('trip_' + t.how, null); start(t.holes[k], t.how, t.how === 'daily' ? t.day * 10 + k : undefined); }
  const number = i => (mode === 'daily' ? trip.holes.indexOf(i) : i % 9) + 1;
  function tally(change) { // add to the records, and say so if that wins a ball
    const had = BALLS.map(b => b[3]() >= 1); Object.assign(T, change); save('stats', T);
    const won = BALLS.find((b, i) => !had[i] && b[3]() >= 1); if (won) banner(`New ball: ${won[0]}`, 'Choose it in the menu, under My golf', won[1]);
  }
  function drawMine() {
    $('balls').replaceChildren(...BALLS.map(([name, col, how, got], i) => { const has = got() >= 1, b = el('button', { disabled: !has, onclick: () => { S.ball = i; save('settings', S); paintBall(); drawMine(); $('balls').children[i].focus(); } }, el('i'), el('b', { textContent: name }), el('span', { textContent: has ? (i === S.ball ? 'In play' : 'Unlocked') : how })); b.style.setProperty('--c', col); b.setAttribute('aria-pressed', i === S.ball); return b; }));
    $('records').replaceChildren(...[['Longest drive', T.drive ? metres(T.drive) : 'None yet'], ['Longest putt', T.putt ? metres(T.putt) : 'None yet'], ['Holes finished', T.holes], ['Birdies', T.birdies], ['Eagles or better', T.eagles], ['Holes in one', T.aces], ['Rings', T.rings], ['Balls in water', T.water], ['Lost in the clouds', T.clouds]].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  }
  const paintBall = () => ex.paint(...[1, 3, 5].map(k => parseInt(BALLS[S.ball][1].slice(k, k + 2), 16) / 255));
  function start(i, how, seed = Math.random() * 1e9 | 0) {
    mode = how; if (how !== 'daily') course = i / 9 | 0; playing = true; hold = 0; pull = null; phase = AIM; if (how === 'single' || (how === 'net' ? i % 9 === 0 : !trip.scores.length)) ex.empty_bag(); ex.showcase(0);
    ex.load_hole(i, seed); if (how === 'net') ex.limit(Net.rule(4)(info.holes[i].par)); ex.zoom(zoom = 1); Draw.hole(); paintMap(); $('menu').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); say(info.holes[i].tip, 9000); $('gl').focus();
  }
  function say(t, ms) { $('tip').textContent = t; tipUntil = performance.now() + ms; }
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const parOf = (c, n = 9) => info.holes.slice(c * 9, c * 9 + n).reduce((a, h) => a + h.par, 0);
  const vsPar = (n, par) => n === par ? 'level par' : `${Math.abs(n - par)} ${n < par ? 'under' : 'over'} par`;
  function menu(tab) {
    playing = false; hold = 0; pull = null; ex.pull(0); ex.showcase(1); for (const id of ['hud', 'pin', 'card', 'meter']) $(id).classList.add('hidden'); for (const t of tags) t.classList.add('hidden'); $('menu').classList.remove('hidden');
    { const t = !started() && saved('round'); $('b-resume').classList.toggle('hidden', !started() && !t); $('b-resume').textContent = t ? `Keep playing: ${info.courses[t.holes[0] / 9 | 0]}, hole ${t.scores.length + 1}` : 'Keep playing'; } if (typeof tab === 'string') showTab(tab); drawCourses(); Net.draw();
  }
  const started = () => out && phase !== DONE && (out[33] > 0 || (mode === 'round' || mode === 'daily') && trip?.scores.length > 0 || mode === 'net' && Net.live);
  function showTab(t) { for (const b of $('tabs').children) { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); $('tab-' + b.dataset.tab).classList.toggle('hidden', !on); } }
  function drawCourses() {
    const h = load('holes', []), b = load('best_' + course, 0);
    const n = Net.rule(1, Net.rules);
    for (const net of [false, true]) $(net ? 'net-courses' : 'courses').replaceChildren(...info.courses.map((c, i) => { const e = el('button', { className: 'course c' + i, onclick: () => { if (net) Net.choose(0, i); else { course = i; drawCourses(); } if (!started() && !Net.live) { ex.load_hole(i * 9, 1); Draw.hole(); } } }, el('b', { textContent: c }), el('span', { textContent: `${net ? n : 9} holes, par ${parOf(i, net ? n : 9)}` })); e.setAttribute('aria-pressed', i === (net ? Net.rules[0] : course)); return e; }));
    $('best').textContent = b ? `Your best round here: ${b} (${vsPar(b, parOf(course))})` : '';
    { const day = today(), holes = daily(day), half = saved('daily'), r = load('daily', {}), run = r.day >= day - 1 ? r.streak : 0;
      $('daily-s').textContent = `${holes.map(i => info.holes[i].name).join(', ')}. The same for everyone today.${half ? ` You’re on hole ${half.scores.length + 1}.` : ''}${r.day === day ? ` Your best: ${r.best} (${vsPar(r.best, holes.reduce((a, i) => a + info.holes[i].par, 0))}).` : ''}${run > 1 ? ` ${run} days in a row.` : ''}`; }
    drawMine(); if ($('board').open) Board.draw();
    $('b-round').textContent = `Play ${info.courses[course]}`;
    $('holes').replaceChildren(...info.holes.slice(course * 9, course * 9 + 9).map((x, i) => el('button', { onclick: () => Net.busy() || start(course * 9 + i, 'single') }, `${i + 1}. ${x.name}`, el('span', { textContent: `Par ${x.par}${h[course * 9 + i] ? `, best ${h[course * 9 + i]}` : ''}` }))));
  }
  const row = cells => el('tr', {}, ...cells.map(c => el('td', { textContent: c })));
  function holeDone(ev) {
    const i = out[34], n = out[33], par = info.holes[i].par, d = n - par, best = load('holes', []), sunk = ev & HOLED;
    if (sunk && (!best[i] || n < best[i])) { best[i] = n; save('holes', best); }
    if (sunk) tally({ holes: T.holes + 1, birdies: T.birdies + (d === -1), eagles: T.eagles + (d < -1), aces: T.aces + (n === 1), ...shot === PUTTER && { putt: Math.max(T.putt, out[45]) } });
    $('card-t').textContent = !sunk ? 'Picked up' : n === 1 ? 'Hole in one!' : ({ '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' })[d] || `${d} over par`;
    $('card-s').textContent = !sunk ? `${n} strokes is the most this hole can cost.` : `${n} stroke${n > 1 ? 's' : ''} on ${info.holes[i].name}.`;
    $('card').classList.toggle('net', mode === 'net'); $('card-r').textContent = ''; $('b-copy').classList.add('hidden');
    if (mode === 'net') Net.finished(i, n);
    else {
      const { holes, scores } = mode === 'single' ? { holes: [], scores: [] } : trip; if (mode !== 'single') scores.push(n);
      const end = mode !== 'single' && scores.length === holes.length, total = scores.reduce((a, b) => a + b, 0), pars = scores.reduce((a, _, j) => a + info.holes[holes[j]].par, 0), key = 'best_' + course;
      if (mode !== 'single') save('trip_' + mode, end ? null : trip);
      if (end && mode === 'round' && (!load(key, 0) || total < load(key, 0))) save(key, total);
      if (end && mode === 'daily') { // a second go the same day can only improve the score
        const r = load('daily', {}), first = r.day !== trip.day, streak = !first ? r.streak : r.day === trip.day - 1 ? r.streak + 1 : 1;
        save('daily', { day: trip.day, best: first ? total : Math.min(total, r.best), streak }); tally({ streak: Math.max(T.streak, streak) }); $('card-s').textContent += streak > 1 ? ` That’s ${streak} days in a row.` : ' Come back tomorrow for three new holes.';
        const t = trip, copy = $('b-copy'); Board.finished(t, total); copy.classList.remove('hidden'); copy.textContent = 'Copy result';
        copy.onclick = async () => { try { await navigator.clipboard.writeText(Board.result(t, total)); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Couldn’t copy'; } }; }
      $('card-b').replaceChildren(...mode === 'single' ? [] : [...scores.map((s, j) => row([`${j + 1}. ${info.holes[holes[j]].name}`, `par ${info.holes[holes[j]].par}`, s])), row([end ? 'Final score' : 'So far', vsPar(total, pars), total])]);
      const back = mode === 'single' || end;
      $('b-next').textContent = back ? 'Back to the menu' : 'Next hole'; $('b-next').disabled = false; $('b-next').onclick = () => back ? menu() : play(trip);
      $('b-again').classList.toggle('hidden', mode !== 'single'); $('b-again').onclick = () => start(i, 'single');
    }
    setTimeout(() => { if (!playing || phase !== DONE || out[34] !== i) return; $('card').classList.remove('hidden'); $('b-next').focus(); }, sunk ? 1900 : 300);
  }

  // ---------------------------------------------------------------- today's leaderboard, kept with the main site's accounts and boards (lib/social.js)
  // shortcut: the browser reports its own total, like the site's other boards, so a cheat could lie. Replay the swings on the server if that becomes a problem.
  const Board = {
    site(k) { try { return JSON.parse(localStorage.getItem('nx_' + k)); } catch (e) { return null; } },
    async ask(path, body) {
      const a = this.site('auth'), r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...a && { Authorization: 'Bearer ' + a.token } }, body: body && JSON.stringify(body) }), j = await r.json();
      if (!j.ok) throw new Error(j.error); return j;
    },
    day: day => day - 20453, // the site calls 1 January 2026 day 1
    async draw() {
      const only = $('board-f').checked, names = only ? this.site('friends') || [] : [];
      try {
        const j = await this.ask(`leaderboard?board=golf&day=${this.day(today())}&names=${encodeURIComponent(names.join())}`), par = daily(today()).reduce((a, i) => a + info.holes[i].par, 0);
        const rows = only ? [...j.friends, ...j.me ? [j.me] : []].sort((a, b) => a.rank - b.rank) : [...j.top, ...j.me && !j.top.some(r => r.name === j.me.name) ? [j.me] : []];
        $('board-b').replaceChildren(...rows.map(r => { const e = row([r.rank, r.name, `${r.value} (${vsPar(r.value, par)})`]); if (r.name === j.me?.name) e.className = 'me'; return e; }));
        $('board-s').replaceChildren(rows.length ? '' : only ? 'No friends here yet today. Add friends in your profile on LS Arcade. ' : 'Nobody has finished today’s holes yet. ', ...this.site('auth') ? [] : [el('a', { href: '/', target: '_top', textContent: 'Sign in on LS Arcade' }), ' to add your score.']);
      } catch (e) { $('board-b').replaceChildren(); $('board-s').textContent = 'The leaderboard didn’t load. Check your connection and open it again.'; }
    },
    async finished(t, total) {
      const say = s => { if (trip === t) $('card-r').textContent = s; };
      if (!this.site('auth')) return say('Sign in on LS Arcade to put your score on today’s leaderboard.');
      try {
        await this.ask('score', { board: 'golf', value: total, day: this.day(t.day) });
        const { me, players } = await this.ask('leaderboard?board=golf&day=' + this.day(t.day)); say(`Your best today is number ${me.rank} of ${players} on the leaderboard.`);
      } catch (e) { say(`Your score didn’t reach the leaderboard. ${e.message}`); }
    },
    result(t, total) {
      const pars = t.holes.map(h => info.holes[h].par);
      return `Nimbus Nine #${this.day(t.day)} · ${total} strokes, ${vsPar(total, pars.reduce((a, b) => a + b, 0))}\n${t.scores.map((n, j) => n === 1 ? '⭐' : n < pars[j] ? '🟢' : n === pars[j] ? '⚪' : '🟠').join('')}\n${location.origin}/nimbus/`;
    }
  };

  // ---------------------------------------------------------------- friends: everyone plays the same hole at once, and the next one starts when all are done
  // shortcut: each browser counts its own strokes, so a cheat could lie. Move scoring to the server if it ever feeds a public leaderboard.
  const Net = {
    // rules: the course, then a choice from each of RULES. on: the ones the round was started with
    rules: [0, 0, 0, 0, 0], on: [0, 0, 0, 0, 0], due: 0, seat: null, players: [], live: false, h: null, w: 0, scores: {}, timer: 0, es: null, sent: 0,
    async post(path, body) { try { const r = await fetch('/api/play/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false, error: 'Can’t reach the server. Check your connection and try again.' }; } },
    say(t) { $('net-msg').textContent = t; },
    async enter(path, code) { // create or join
      if (this.wait) return; this.wait = true; this.say(''); const r = await this.post(path, { game: 'nimbus', name: S.name, code }); this.wait = false;
      if (!r.ok) return this.say(r.error || 'That didn’t work. Try again.');
      this.attach({ code: r.code, token: r.token, seat: r.seat });
    },
    attach(seat) {
      this.seat = seat; this.rules = [0, 0, 0, 0, 0]; this.clear(); try { sessionStorage.setItem('nimbus_seat', JSON.stringify(seat)); } catch (e) {}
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
      else if (d.t === 'hole' && hole && Number.isInteger(d.w) && (old || from === this.host())) { this.on = this.rules; clearTimeout(this.timer); this.timer = 0; this.h = d.h; this.w = d.w; this.live = true; if (!old) start(d.h, 'net', d.w); }
      else if (d.t === 'rules' && (old || from === this.host()) && Array.isArray(d.r) && d.r.length === 5 && d.r.every((v, i) => Number.isInteger(v) && v >= 0 && v < (i ? RULES[i - 1].length - 1 : info.courses.length))) { this.rules = d.r; this.draw(); drawCourses(); }
      else if (d.t === 'done' && hole && Number.isInteger(d.n) && d.n > 0 && d.n <= 10) { (this.scores[from] = this.scores[from] || {})[d.h] = d.n; if (!old) { ex.other(from, 0, 0, 0, 0); this.check(); } }
      else if (d.t === 's' && !old && mode === 'net' && d.h === this.h && from !== this.seat.seat && Array.isArray(d.p) && d.p.length === 3 && d.p.every(Number.isFinite)) ex.other(from, 1, ...d.p);
    },
    // after joining or losing the connection for a moment
    catchUp(live) { if (this.h === null) return; if (!(live && mode === 'net' && out && out[34] === this.h)) { start(this.h, 'net', this.w); if (this.did(this.seat.seat)) { playing = false; phase = DONE; $('hud').classList.add('hidden'); $('card-t').textContent = 'Hole finished'; $('card-s').textContent = ''; $('card').classList.remove('hidden'); } } this.check(); },
    did(seat) { return (this.scores[seat] || {})[this.h]; },
    rule(i, r = this.on) { return RULES[i - 1][r[i] + 1][0]; },
    choose(i, v) { if (this.isHost() && !this.live) this.tell({ t: 'rules', r: this.rules.map((x, k) => k === i ? v : x) }); },
    // a reset forgets everything said before it, so say the rules again
    async begin() { if (this.isHost() && await this.tell({ t: 'reset' }) && await this.tell({ t: 'rules', r: this.rules })) await this.go(this.rules[0] * 9); },
    go(h) { const want = this.rule(2, this.rules); let w; do w = Math.random() * 1e9 | 0; while (want && windName(ex.wind_of(w)) !== want); return this.tell({ t: 'hole', h, w }); },
    // the shot clock. It runs in the menu too, so nobody can hide there.
    // shortcut: it stops while the browser tab is hidden. The host can go on without someone who has left.
    tick(now) {
      const secs = this.rule(3), on = secs && this.live && mode === 'net' && phase === AIM && !out[146] && !this.did(this.seat.seat); $('clock').classList.toggle('hidden', !on); if (!on) { this.due = 0; return; }
      if (!this.due) this.due = now + secs * 1000; const left = Math.ceil((this.due - now) / 1000); text('clock', left); $('clock').classList.toggle('low', left <= 5);
      if (left <= 0) { this.due = 0; if (!playing) $('b-resume').onclick(); stop(); ex.time_up(); tone(300, 90, .5, .16); say('Out of time. One stroke added.', 3000); }
    },
    finished(h, n) { this.tell({ t: 'done', h, n }); this.table(); },
    check() {
      if (this.h === null) return; this.table(); const all = this.here().length && this.here().every(p => this.did(p.seat));
      if (all && this.h % 9 < this.rule(1) - 1 && this.isHost() && !this.timer) this.timer = setTimeout(() => this.go(this.h + 1), 6000);
      if (!all) { clearTimeout(this.timer); this.timer = 0; }
    },
    table() {
      if (this.h === null || !this.seat) return; const first = this.h - this.h % 9, holes = this.rule(1), end = this.h % 9 === holes - 1, waiting = this.here().filter(p => !this.did(p.seat)), sum = p => Object.values(this.scores[p.seat] || {}).reduce((a, b) => a + b, 0), n = p => Object.keys(this.scores[p.seat] || {}).length;
      const par = p => Object.keys(this.scores[p.seat] || {}).reduce((a, h) => a + info.holes[h].par, 0);
      // most holes finished first, then fewest strokes, so joining late is no advantage
      const order = [...this.players].sort((a, b) => n(b) - n(a) || sum(a) - sum(b));
      $('card-b').replaceChildren(row([`After hole ${this.h - first + 1} of ${holes}`, 'This hole', 'Total']), ...order.map(p => { const r = row([p.name + (p.seat === this.seat.seat ? ' (you)' : ''), this.did(p.seat) || '…', n(p) ? `${sum(p)}, ${vsPar(sum(p), par(p))}` : '…']); r.firstChild.style.color = FRIENDS[p.seat]; return r; }));
      const done = !waiting.length, b = $('b-next'), host = this.isHost(); $('b-again').classList.add('hidden');
      if (end && done) { b.textContent = 'Back to the lobby'; b.disabled = false; b.onclick = () => { this.live = false; menu('friends'); }; }
      else { b.disabled = !host; b.textContent = done ? (host ? 'Next hole now' : 'Next hole in a moment') : host && !end ? 'Go on without waiting' : `Waiting for ${waiting.map(p => p.name).join(', ')}`.slice(0, 40); b.onclick = () => end ? 0 : this.go(this.h + 1); if (end) b.disabled = true; }
    },
    link() { return location.origin + '/nimbus/#' + this.seat.code; },
    draw() {
      const on = !!this.seat; $('net-out').classList.toggle('hidden', on); $('net-in').classList.toggle('hidden', !on); if (!on) return;
      $('net-code').textContent = this.seat.code; $('net-link').value = this.link(); const host = this.isHost();
      $('net-who').replaceChildren(...this.players.map(p => { const e = el('li', {}, el('i'), p.name + (p.seat === this.seat.seat ? ' (you)' : '') + (p.seat === this.host() ? ', host' : '') + (p.connected ? '' : ', reconnecting')); e.firstChild.style.background = FRIENDS[p.seat]; return e; }));
      $('net-pick').classList.toggle('hidden', this.live); $('net-pick').disabled = !host; $('net-start').classList.toggle('hidden', !host); [...$('net-rules').querySelectorAll('select')].forEach((s, i) => { s.selectedIndex = this.rules[i + 1]; }); $('net-wait').textContent = this.live ? 'The round is on.' : host ? '' : 'The host is choosing, and will start the round.';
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
    const at = (x, z) => [f.x + (out[58] - x) * f.s * 2, f.y + (out[59] - z) * f.s * 2], dot = (x, z, r, col) => { g.beginPath(); g.arc(...at(x, z), r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#12261d'; g.stroke(); };
    if (phase === AIM) { // which way you face
      const [x, y] = at(out[52], out[54]), sx = -Math.sin(out[55]), sy = -Math.cos(out[55]), q = (f, r) => [x + sx * f - sy * r, y + sy * f + sx * r]; g.beginPath(); g.moveTo(...q(0, 0)); g.lineTo(...q(26, 0)); g.moveTo(...q(19, -5)); g.lineTo(...q(26, 0)); g.lineTo(...q(19, 5)); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(); }
    const [px, py] = at(out[50], out[51]); for (let i = 0; i < 5; i++) if (out[150 + i * 4]) { g.beginPath(); g.arc(...at(out[151 + i * 4], out[152 + i * 4]), 4.5, 0, 7); g.lineWidth = 2.5; g.strokeStyle = POWERS[out[153 + i * 4]].col; g.stroke(); }
    g.fillStyle = '#f04a35'; g.fillRect(px - 1, py - 11, 2, 11); g.beginPath(); g.moveTo(px + 1, py - 11); g.lineTo(px + 9, py - 8); g.lineTo(px + 1, py - 5); g.fill();
    for (let i = 0; i < 8; i++) if (out[69 + i * 6]) dot(out[67 + i * 6], out[68 + i * 6], 3.5, FRIENDS[i]);
    dot(out[52], out[54], 4, '#fff');
  }
  const canPlay = () => playing && phase === AIM && !(out && out[146]);
  const club = i => { if (canPlay() && !hold && !pull) ex.set_club(Math.max(0, Math.min(PUTTER, i))); };
  const wake = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); };
  const hit = () => { const putt = out[35] === PUTTER; tone(260, 90, .26, .10 * power, 'triangle'); setTimeout(() => putt ? tone(700, 400, .06, .2, 'triangle') : (tone(1100, 200, .07, .3, 'triangle'), tone(200, 70, .12, .25)), 330); };
  function swing(p) { power = p; shot = out[35]; tipUntil = 0; ex.release(p); hit(); }
  // keyboard only: hold Space, and let go at the power you want
  function press() { wake(); if (canPlay() && !hold && !pull) { ex.overview(0); hold = performance.now(); } }
  function release() { if (!hold) return; hold = 0; if (canPlay()) swing(power); }
  const stop = () => { hold = 0; pull = null; power = 0; ex.pull(0); };
  // pull back from the ball like a slingshot: further is harder, and the ball goes the opposite way
  const FULL = () => Math.max(74, Math.min(230, Math.min(innerWidth, innerHeight) * .34, innerHeight - pull.y - 12)); // a full pull always fits under the ball
  const onBall = (x, y, touch) => { if (!canPlay() || out[49] || out[130] <= 0) return false; const r = touch ? 74 : 62; return Math.hypot(x - (out[128] * .5 + .5) * innerWidth, y - (.5 - out[129] * .5) * innerHeight) < r; };
  function pullTo(x, y) {
    const dx = x - pull.x, dy = y - pull.y, d = Math.hypot(dx, dy), putt = out[35] === PUTTER; if (d < 9) { power = 0; ex.pull(0); ex.turn(pull.yaw - out[55]); return; }
    const p = Math.min(1, (d - 9) / (FULL() - 9)); power = putt ? .35 * p + .65 * p * p : p;
    ex.turn(pull.yaw + Math.atan2(dx, dy) * (putt ? .5 : 1) - out[55]); ex.pull(Math.max(.01, power));
  }
  const strike = (x, y) => { if (canPlay()) ex.set_strike(x, y); };

  const keys = {};
  function input() {
    addEventListener('keydown', e => {
      if (!playing || e.target.closest('input, select')) return; const k = e.code; if (/^Arrow|Space/.test(k) && (e.target.id !== 'b-menu' || k !== 'Space')) e.preventDefault(); else if (k === 'Space') return;
      if (e.repeat) return; keys[k] = true;
      if (k === 'Space') press(); else if (k === 'ArrowUp') club(out[35] - 1); else if (k === 'ArrowDown') club(out[35] + 1); else if (/^Digit/.test(k)) club((+k[5] + 9) % 10); else if (k === 'KeyV') $('b-view').click(); else if (k === 'KeyX') strike(0, 0); else if (k === 'KeyR') { ex.zoom(zoom = 1); ex.tilt(-9); ex.tilt(.7985); } else if (/^Key[ZCB]$/.test(k)) ex.arm('ZCB'.indexOf(k[3])); else if (k === 'Escape') hold || pull ? stop() : menu();
    });
    addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') { if (hold) e.preventDefault(); release(); } });
    addEventListener('blur', () => { stop(); for (const k in keys) keys[k] = false; });
    const drag = (el, fn, first) => { let on = null; el.onpointerdown = e => { on = e.clientX; el.setPointerCapture(e.pointerId); if (first) fn(e, 0); }; el.onpointermove = e => { if (on !== null) { fn(e, e.clientX - on); on = e.clientX; } }; el.onpointerup = el.onpointercancel = () => { on = null; }; };
    const view = $('gl'); let look = null; const fingers = new Map(); let gap = 0;
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, zoomTo = z => ex.zoom(zoom = Math.max(.5, Math.min(3, z)));
    view.onpointerdown = e => {
      if (!playing) return; wake(); view.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size > 1) { stop(); look = null; gap = spread(); } // two fingers zoom, and call off a swing
      else if (onBall(e.clientX, e.clientY, e.pointerType !== 'mouse')) { pull = { x: e.clientX, y: e.clientY, yaw: out[55] }; power = 0; } else look = [e.clientX, e.clientY];
    };
    view.onpointermove = e => {
      if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse') view.style.cursor = playing && onBall(e.clientX, e.clientY) ? 'grab' : ''; return; }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 2) { const n = spread(); if (n > 10) zoomTo(zoom * gap / n); gap = n; }
      else if (pull) { view.style.cursor = 'grabbing'; pullTo(e.clientX, e.clientY); }
      else if (look && canPlay()) { ex.turn(-(e.clientX - look[0]) * (out[35] === PUTTER ? .0018 : .0032) * S.aim / 100); ex.tilt((e.clientY - look[1]) * .006); look = [e.clientX, e.clientY]; }
    };
    view.onpointerup = e => { fingers.delete(e.pointerId); if (pull) { const p = power, ok = canPlay() && p > .012; pull = null; view.style.cursor = ''; ok ? swing(p) : stop(); } look = null; };
    view.onpointercancel = e => { fingers.delete(e.pointerId); stop(); look = null; };
    view.addEventListener('wheel', e => { e.preventDefault(); zoomTo(zoom * Math.exp(e.deltaY * .001)); }, { passive: false });
    drag($('strike'), e => { const r = $('strike').getBoundingClientRect(); strike((e.clientX - r.x) / r.width * 2 - 1, 1 - (e.clientY - r.y) / r.height * 2); }, true);
    $('b-menu').onclick = () => menu(); $('b-view').onclick = () => ex.overview(out[49] ? 0 : 1);
    $('b-round').onclick = () => play({ how: 'round', holes: [...Array(9)].map((_, k) => course * 9 + k), scores: [] }); $('b-daily').onclick = () => play(saved('daily') || { how: 'daily', day: today(), holes: daily(today()), scores: [] });
    $('b-resume').onclick = () => { if (!started()) { const t = saved('round'); return t ? play(t) : menu(); } playing = true; ex.showcase(0); $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); };
    // tap the mini map to aim there
    $('map').onclick = e => { if (!canPlay()) return; const r = $('map').getBoundingClientRect(), f = mapFit(), x = out[58] - (e.clientX - r.x - f.x) / f.s / 2, z = out[59] - (e.clientY - r.y - f.y) / f.s / 2, a = Math.atan2(x - out[52], z - out[54]) - out[55]; ex.turn(Math.atan2(Math.sin(a), Math.cos(a))); };
    $('clubs').replaceChildren(...info.clubs.map((n, i) => { const b = el('button', { onclick: () => { club(i); $('gl').focus(); } }, el('i', { textContent: (i + 1) % 10 }), el('b', { textContent: n }), el('span')); return b; }));
    $('bag').onclick = e => { const b = e.target.closest('button'); if (b) { ex.arm(+b.dataset.slot); $('gl').focus(); } };
    $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
    // settings: each control is named after the setting it changes
    for (const c of document.querySelectorAll('[data-set]')) {
      const k = c.dataset.set, box = c.type === 'checkbox', num = c.type === 'range'; if (box) c.checked = S[k]; else c.value = S[k];
      c.oninput = () => { S[k] = box ? c.checked : num ? +c.value : c.value; if (k === 'quality') scale = 1; save('settings', S); };
    }
    $('board').ontoggle = () => { if ($('board').open) Board.draw(); }; $('board-f').onchange = () => Board.draw();
    $('name').onchange = () => { $('name').value = S.name = S.name.replace(/\s+/g, ' ').trim() || 'Guest'; save('settings', S); };
    $('net-make').onclick = () => Net.enter('create'); $('net-join').onsubmit = e => { e.preventDefault(); const c = $('net-join-code').value.trim().toUpperCase(); c.length === 5 ? Net.enter('join', c) : Net.say('A code is 5 letters and numbers.'); };
    $('net-rules').replaceChildren(...RULES.map(([name, ...of], i) => el('label', { className: 'field', textContent: name + ' ' }, el('select', { onchange: e => Net.choose(i + 1, e.target.selectedIndex) }, ...of.map(o => el('option', { textContent: o[1] }))))));
    $('net-start').onclick = () => Net.begin(); $('net-leave').onclick = () => Net.leave();
    $('net-copy').onclick = async () => { $('net-link').select(); try { await navigator.clipboard.writeText(Net.link()); Net.say('Link copied. Send it to your friends.'); } catch (e) { Net.say('Copy the link in the box and send it to your friends.'); } };
  }

  const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  const metres = (d, u = S.units, v = u === 'yd' ? d * 1.0936 : d) => `${v < 10 ? v.toFixed(1) : Math.round(v)} ${u}`;
  // each club's reach from this lie, worked out once per lie by asking the game
  let ranges = [], key = '';
  function measure() { const k = [out[33], out[38], out[34], out[132], S.units, phase].join(); if (k === key || phase !== AIM || pull || hold) return; ranges = info.clubs.map((_, i) => ex.range_of(i)); key = k; }
  let bagKey = '';
  function drawBag() {
    const k = [133, 134, 135, 132].map(i => out[i]).join(); if (k === bagKey) return; bagKey = k;
    $('bag').replaceChildren(...[0, 1, 2].filter(i => out[133 + i]).map(i => { const p = POWERS[out[133 + i] - 1], on = out[132] === i, b = el('button', { title: p.does }); b.dataset.slot = i; b.setAttribute('aria-pressed', on); b.style.setProperty('--c', p.col); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p.icon}"/></svg>`; b.append(el('b', { textContent: p.name }), el('span', { textContent: on ? 'Ready for this shot' : p.does })); return b; }));
  }
  function hud(now) {
    measure();
    const h = info.holes[out[34]], putting = out[35] === PUTTER, d = out[36], up = out[37], aim = phase === AIM, wind = out[42];
    text('h-name', `${number(out[34])}. ${h.name}`); text('h-info', `Par ${h.par}, stroke ${out[33] + (aim ? 1 : 0)}`);
    text('wind-n', S.units === 'yd' ? Math.round(wind * 2.237) + ' mph' : wind.toFixed(1) + ' m/s'); text('wind-w', windName(wind));
    $('needle').setAttribute('transform', `rotate(${Math.atan2(out[40], out[41]) * 57.2958} 30 30) translate(30 30) scale(1 ${.55 + wind / 5.5 * .45}) translate(-30 -30)`);
    text('b-view', out[49] ? 'Back to the ball' : 'See the green');
    [...$('clubs').children].forEach((b, i) => { const on = i === out[35]; if (b.classList.contains('on') !== on || !b.dataset.d || b.dataset.k !== key) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.dataset.k = key; b.dataset.d = 1; b.lastChild.textContent = metres(ranges[i]); if (on) $('clubs').scrollTo({ left: b.offsetLeft - ($('clubs').clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } });
    const live = (pull && power > 0) || hold; $('meter').classList.toggle('hidden', !live);
    if (live) { $('fill').style.transform = `scaleY(${power})`; $('mark').style.bottom = out[62] * 100 + '%'; text('m-p', Math.round(power * 100) + '%'); text('m-d', metres(out[39] * power)); }
    drawBag();
    $('hud').classList.toggle('flying', phase === 1); if (phase === 1 && out[35] !== PUTTER) say(metres(out[145]), 300);
    $('dot').style.left = 50 + out[43] * 40 + '%'; $('dot').style.top = 50 - out[44] * 40 + '%'; $('strike').style.visibility = putting ? 'hidden' : '';
    const start = !out[33] && number(out[34]) === 1 && aim;
    if (now > tipUntil) text('tip', phase === 2 ? (lostTo & WATER ? 'Splash! ' : 'Into the clouds. ') + 'One stroke added, and you play again from the same spot.' : aim && start && !live ? 'Pull back from the ball, then let go.' : aim && out[33] ? `${LIES[out[38]]}, ${metres(d)} to go` : '');
    const show = out[48] > 0 && phase !== DONE && d > 6; $('pin').classList.toggle('hidden', !show);
    if (show) { text('pin', metres(d) + (Math.abs(up) >= 1 ? `, ${metres(Math.abs(up))} ${up > 0 ? 'up' : 'down'}` : '')); const x = Math.max(60, Math.min(innerWidth - 60, (out[46] * .5 + .5) * innerWidth)), y = Math.max(70, (.5 - out[47] * .5) * innerHeight); $('pin').style.transform = `translate(${x}px, ${y}px) translate(-50%, -160%)`; }
    for (let i = 0; i < 8; i++) { const o = 64 + i * 6, p = out[o + 2] > 0 && Net.players.find(q => q.seat === i), t = tags[i]; t.classList.toggle('hidden', !p); if (p) { if (t.textContent !== p.name) t.textContent = p.name; t.style.transform = `translate(${(out[o] * .5 + .5) * innerWidth}px, ${(.5 - out[o + 1] * .5) * innerHeight}px) translate(-50%, -100%)`; } }
    drawMap();
  }
  // the newest power-up is the last one in the bag
  function won() { const p = POWERS[Math.max(out[133], 0) && out[out[135] ? 135 : out[134] ? 134 : 133] - 1]; if (p) banner(p.name, p.does, p.col); }
  function banner(name, text, col) { $('won').replaceChildren(el('b', { textContent: name }), el('span', { textContent: text })); $('won').style.setProperty('--c', col); $('won').classList.add('show'); clearTimeout(note); note = setTimeout(() => $('won').classList.remove('show'), 2600); }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, .1); last = now;
    // on Automatic, draw fewer dots when the device can't keep up, so it stays smooth
    slow += ((dt > .024 ? 1 : 0) - slow) * .02; if (S.quality === 'auto' && playing && slow > .6 && scale > .65) { scale *= .85; slow = 0; }
    const c = gl.canvas, k = S.quality === 'low' ? .7 : S.quality === 'high' ? Math.min(devicePixelRatio || 1, 2) : Math.min(devicePixelRatio || 1, 2) * scale, w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (canPlay()) {
      const t = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0); if (t) ex.turn(t * dt * (out[35] === PUTTER ? .18 : .45) * S.aim / 100);
      const x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); if (x || y) strike(out[43] + x * dt * 1.4, out[44] + y * dt * 1.4);
    }
    if (hold) { const t = (now - hold) / 1500 % 2; power = Math.max(0, t < 1 ? t : 2 - t); ex.pull(power); } // up the bar and back down until you let go
    const ev = ex.frame(dt, w / h);
    out = new Float32Array(ex.memory.buffer, ex.out_ptr(), 192); // memory may have grown and moved
    const was = phase; phase = out[32]; Draw.frame(out, { putt: S.slope && playing && out[35] === PUTTER, quality: S.quality === 'high' ? 2 : S.quality === 'low' || scale < .8 ? 0 : 1 });
    Net.tick(now); if (!playing) return; if (ev & LOST) lostTo = ev; if (ev & RING) { won(); tally({ rings: T.rings + 1 }); } if (ev & LOST) tally(ev & WATER ? { water: T.water + 1 } : { clouds: T.clouds + 1 });
    if (was === 1 && phase !== 2 && phase !== 1 && shot === 0 && out[45] > T.drive) tally({ drive: out[45] });
    if (ev & LIP) say('It ran over the hole. Try it softer.', 3000); sounds(ev); Net.share(now); hud(now); if (phase === DONE && was !== DONE) holeDone(ev);
  }
  async function boot() {
    try {
      gl = $('gl').getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('This browser can’t draw 3D games (it needs WebGL 2).');
      const [res] = await Promise.all([fetch('nimbus.wasm'), Draw.load()]); if (!res.ok) throw new Error('The game didn’t load. Reload the page to try again.');
      ex = (await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance.exports;
      ex.init(); info = JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ex.info_ptr(), ex.info_len())));
      Draw.init(gl, ex, info.kit); Draw.hole(); input();
      $('gl').addEventListener('webglcontextlost', e => e.preventDefault()); $('gl').addEventListener('webglcontextrestored', () => { Draw.init(gl, ex, info.kit); Draw.hole(); });
      if (!(BALLS[S.ball] && BALLS[S.ball][3]() >= 1)) S.ball = 0; paintBall(); paintMap(); menu('play'); $('b-round').disabled = $('b-daily').disabled = false; requestAnimationFrame(loop);
      const code = location.hash.slice(1).toUpperCase(); let seat; try { seat = JSON.parse(sessionStorage.getItem('nimbus_seat')); } catch (e) {}
      if (seat && (!code || code === seat.code)) Net.attach(seat); else if (/^[A-Z0-9]{5}$/.test(code)) { $('net-join-code').value = code; showTab('friends'); Net.say('Your friend is waiting. Pick a name, then press Join.'); $('name').focus(); }
    } catch (e) { $('b-round').textContent = 'Can’t start'; $('best').textContent = e.message; console.error(e); }
  }
  boot();
})();
