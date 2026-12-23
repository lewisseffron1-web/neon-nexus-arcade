    /* ---------- party game: Light Trails (how the messages work: lib/party/trails.js) ---------- */
    PartyGames.trails = {
      icon: '🏍️', color: '#8b7bff', blurb: 'Leave a trail, don’t crash, last rider wins.',
      art: '<svg viewBox="0 0 160 130"><path d="M-6 98h62V34h64v26" fill="none" stroke="#0a0d28" stroke-width="22" stroke-linejoin="round"/><path d="M-6 98h62V34h64v26" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-dasharray="16 9"/><path d="M166 112H98" fill="none" stroke="#fff" stroke-width="20"/><g fill="#0a0d28"><rect x="100" y="52" width="40" height="46" rx="14"/><circle cx="120" cy="62" r="17"/><rect x="62" y="96" width="44" height="32" rx="12"/></g><path d="M108 60a12 12 0 0 1 24 0v5h-24z" fill="#fff"/><rect x="69" y="104" width="13" height="16" rx="5" fill="#fff"/><path d="M30 14l5 11 11 5-11 5-5 11-5-11-11-5 11-5z" fill="#fff"/></svg>',
      mount(box, api) {
        const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], NAMES = ['up', 'right', 'down', 'left'];
        const KEYS = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3 };
        // what runs down the middle of each trail, as [colour, dashes] in grid steps, so trails differ by more than colour
        const INNER = [['#fff', []], ['#0a0d28', [1, 1]], ['#fff', [0.1, 1.4]], ['#0a0d28', []], ['#fff', [2, 1.2]], ['#0a0d28', [0.1, 1.2]]];
        const touch = matchMedia('(hover: none)').matches || innerWidth < 861, still = () => document.body.classList.contains('reduce-motion');
        const who = {}, HOW = touch ? 'Swipe the board or use the buttons to turn.' : 'Turn with the arrow keys or WASD.';
        box.innerHTML = `<p class="tr-say" role="status"></p><div class="tr-board" role="img" aria-label="The grid, with everyone’s light trails"><canvas></canvas><div class="tr-over"></div></div><div class="tr-pads"><button class="btn lg" aria-label="Turn left">↰<span>Left</span></button><button class="btn lg" aria-label="Turn right"><span>Right</span>↱</button></div><div class="tr-scores"></div>`;
        const q = s => box.querySelector(s), board = q('.tr-board'), cv = q('canvas'), cx = cv.getContext('2d'), over = q('.tr-over'), pads = q('.tr-pads');
        let v = null, bikes = [], tick = 0, ms = 78, phase = '', goAt = 0, beat = '', bits = [], raf = 0, before = 0;
        let turns = [], sent = [], no = 0; // my turns the server hasn't confirmed yet, the last two I sent, and how many there have been
        const mine = () => bikes.find(b => b.id === api.me), say = html => { if (q('.tr-say').innerHTML !== html) q('.tr-say').innerHTML = html; };
        const lastOf = c => c[c.length - 1], colour = b => PLAYER_COLORS[(who[b.id] || {}).color || 0], name = id => escapeHtml((who[id] || { name: 'Someone' }).name);
        function posAt(c, n) { let i = c.length - 1; while (i > 0 && c[i][0] > n) i--; const [n0, x, y, d] = c[i]; return [x + DX[d] * (n - n0), y + DY[d] * (n - n0), d]; }
        // my own bike turns on screen straight away; the server will agree a moment later
        function corners(b) { if (b.id !== api.me || !turns.length) return b.v; const c = [...b.v]; for (const t of turns) if (t.at >= lastOf(c)[0]) { const [x, y] = posAt(c, t.at); c.push([t.at, x, y, t.d]); } return c; }

        function adopt(view) {
          const same = v && v.round === view.round;
          v = view; tick = v.tick; ms = v.speed;
          bikes = v.bikes.map((b, i) => ({ ...b, i, v: b.v.map(c => [...c]), at: same && bikes[i] ? Math.min(bikes[i].at, b.n) : b.n, ox: 0, oy: 0 }));
          if (!same) { turns = []; sent = []; bits = []; }
          const m = mine(); if (m) no = same ? Math.max(no, m.no) : m.no;
        }
        function scores() { q('.tr-scores').innerHTML = PG.scores(v.score, id => { const b = bikes.find(x => x.id === id); return `<span class="tr-pips" role="img" aria-label="${v.wins[id]} rounds won">${Array.from({ length: v.need }, (_, i) => `<i class="${i < v.wins[id] ? 'on' : ''}"></i>`).join('')}</span>${phase === 'ride' && b && b.dead ? '<small class="muted">Out</small>' : ''}`; }) + `<p class="muted tr-note">Win ${v.need} rounds, or have the most points after ${v.rounds}.</p>`; }
        function status() {
          const m = mine();
          if (!api.me) return say(`<b>Watching round ${v.round}.</b> You can join in with the next game.`);
          if (phase === 'count') say(`<b>Round ${v.round} of ${v.rounds}. Yours is the bike marked “You”.</b> ${HOW}`);
          else if (phase === 'ride') say(m && m.dead ? '<b>You’re out this round.</b> See who lasts longest.' : `<b>Don’t hit a wall or a trail.</b> You can slip through the gaps. ${HOW}`);
        }
        function crash(b) {
          b.dead = true;
          const [x, y] = posAt(corners(b), b.n);
          if (!still()) for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, s = 4 + Math.random() * 16; bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, c: i % 3 ? colour(b) : '#fff' }); }
          if (b.id === api.me) { turns = []; playTone(90, 'sawtooth', 0.45); if (!still()) { board.classList.remove('hit'); board.offsetWidth; board.classList.add('hit'); } } else playTone(150, 'sawtooth', 0.22);
          scores(); status();
        }
        function onTick([n, speed, ...changes]) {
          if (!v || n <= tick) return;
          if (n > tick + 1 && api.me) api.act({ sync: 1 }); // missed something: ask for the whole picture
          tick = n; ms = speed;
          if (phase !== 'ride') { phase = 'ride'; v.phase = 'ride'; showGo(); scores(); status(); }
          const odd = {}; for (const c of changes) odd[c[1]] = c;
          for (const b of bikes) {
            const c = odd[b.i];
            if (b.dead) continue;
            if (!c) b.n++;
            else if (c[0] === 'x') crash(b);
            else if (c[0] === 't') {
              const [x, y] = posAt(corners(b), b.at); // others can turn a step or two in the past: slide there, don't jump
              if (c[2] >= lastOf(b.v)[0]) b.v.push(c.slice(2, 6));
              b.n = c[6]; if (b.id === api.me) turns = turns.filter(t => t.no > c[7]);
              const [x2, y2] = posAt(corners(b), b.at); b.ox += x - x2; b.oy += y - y2;
            }
          }
        }
        function steer(d) {
          const m = mine();
          if (!m || m.dead || turns.length > 1 || (phase !== 'ride' && phase !== 'count')) return;
          const c = lastOf(corners(m));
          if ((c[3] - d) % 2 === 0) return;
          const at = Math.max(Math.ceil(m.at - 0.3), c[0] + (corners(m).length > 1 ? 1 : 0), 0);
          turns.push({ d, at, no: ++no, t: 0 }); sent = [...sent, [d, at]].slice(-2);
          api.act({ q: sent, no, round: v.round });
          playTone(d % 2 ? 340 : 290, 'square', 0.035, 0.05);
        }
        const veer = by => { const m = mine(); if (m) steer((lastOf(corners(m))[3] + by + 4) % 4); };

        function showGo() { over.innerHTML = '<div class="tr-num go">Go!</div>'; beat = 'go'; playTone(880, 'square', 0.2); setTimeout(() => { if (beat === 'go') over.innerHTML = ''; }, 600); }
        function frame(now) {
          raf = requestAnimationFrame(frame);
          const dt = Math.min(100, now - before); before = now;
          if (!v || currentTab !== 'party') return;
          if (phase === 'count') { const n = String(Math.max(1, Math.min(3, Math.ceil((goAt - now) / 1000)))); if (n !== beat) { beat = n; over.innerHTML = `<div class="tr-num">${n}</div>`; playTone(440, 'square', 0.1); } }
          const wide = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)), s = wide / v.w;
          if (cv.width !== wide || cv.height !== Math.round(s * v.h)) { cv.width = wide; cv.height = Math.round(s * v.h); board.style.setProperty('--cell', cv.clientWidth / v.w + 'px'); }
          if (phase === 'ride') turns = turns.filter(t => (t.t += dt) < 700); // never confirmed: the server had other ideas
          cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
          cx.setTransform(s, 0, 0, s, s / 2, s / 2); cx.lineJoin = cx.lineCap = 'round';
          const px = cv.width / cv.clientWidth / s; // one screen pixel, in grid steps
          for (const b of bikes) {
            const gap = b.n - b.at;
            b.at = gap > 6 ? b.n - 1 : Math.min(b.n, b.at + dt / ms * Math.max(0.4, 1 + (gap - 1) * 0.5)); // stay about a step behind, so uneven messages don't show
            const k = Math.exp(-dt / 45); b.ox *= k; b.oy *= k;
            const c = corners(b), p = new Path2D(), [hx, hy] = posAt(c, b.at);
            for (let a = 0; a <= b.at;) { // each stretch between two gaps
              const into = (a + b.off) % v.period; if (into < v.gap) { a += v.gap - into; continue; }
              const end = Math.min(b.at, a + v.period - into - 1);
              p.moveTo(...posAt(c, a).slice(0, 2)); for (const t of c) if (t[0] > a && t[0] < end) p.lineTo(t[1], t[2]);
              if (end === b.at) p.lineTo(hx + b.ox, hy + b.oy); else p.lineTo(...posAt(c, end).slice(0, 2));
              a += v.period - into;
            }
            cx.setLineDash([]); cx.strokeStyle = colour(b);
            cx.globalAlpha = b.dead ? 0.08 : 0.28; cx.lineWidth = 1.7; cx.stroke(p);
            cx.globalAlpha = b.dead ? 0.5 : 1; cx.lineWidth = 0.9; cx.stroke(p);
            cx.strokeStyle = INNER[b.i][0]; cx.setLineDash(INNER[b.i][1]); cx.lineWidth = 0.3; cx.stroke(p); cx.setLineDash([]);
          }
          cx.globalAlpha = 1;
          for (const b of bikes) rider(b, px, now);
          for (const p of bits) { p.t += dt; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; cx.globalAlpha = Math.max(0, 1 - p.t / 650); cx.fillStyle = p.c; cx.fillRect(p.x - 0.3, p.y - 0.3, 0.6, 0.6); }
          bits = bits.filter(p => p.t < 650); cx.globalAlpha = 1;
        }
        function rider(b, px, now) {
          const c = corners(b), [x0, y0] = posAt(c, b.at), d = b.at < b.n || !b.n ? posAt(c, b.at)[2] : lastOf(c)[3], x = x0 + b.ox, y = y0 + b.oy, me = b.id === api.me, p = who[b.id] || {}, r = Math.max(0.85, 5 * px);
          if (b.dead) { cx.strokeStyle = '#0a0d28'; cx.lineWidth = 5 * px; const cross = () => { cx.beginPath(); cx.moveTo(x - r, y - r); cx.lineTo(x + r, y + r); cx.moveTo(x + r, y - r); cx.lineTo(x - r, y + r); cx.stroke(); }; cross(); cx.strokeStyle = '#fff'; cx.lineWidth = 2 * px; cross(); return; }
          cx.save(); cx.translate(x, y); cx.rotate(d * Math.PI / 2);
          cx.fillStyle = '#fff'; cx.strokeStyle = '#0a0d28'; cx.lineWidth = 1.5 * px;
          cx.beginPath(); cx.roundRect(-r * 0.75, -r * 1.1, r * 1.5, r * 2.5, r * 0.7); cx.fill(); cx.stroke();
          cx.fillStyle = colour(b); cx.beginPath(); cx.roundRect(-r * 0.42, -r * 0.7, r * 0.84, r * 0.9, r * 0.3); cx.fill();
          if (phase === 'count') { // which way it's about to go
            cx.strokeStyle = me ? '#fff' : colour(b); cx.lineWidth = 2.5 * px;
            for (let i = 0; i < 3; i++) { const u = -r * 2.2 - i * 6 * px; cx.globalAlpha = still() ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(now / 130 - i)); cx.beginPath(); cx.moveTo(-5 * px, u); cx.lineTo(0, u - 4 * px); cx.lineTo(5 * px, u); cx.stroke(); }
          }
          cx.restore(); cx.globalAlpha = 1;
          if (me && phase === 'count') { cx.strokeStyle = '#fff'; cx.lineWidth = 2.5 * px; cx.beginPath(); cx.arc(x, y, (still() ? 18 : 16 + 5 * Math.sin(now / 160)) * px, 0, 7); cx.stroke(); }
          // name tag: above the bike, or below when it's near the top or heading up
          const up = d === 0 || y < 34 * px ? 1 : -1, text = me ? 'You' : p.name || '', big = me ? 13 : 11;
          cx.font = `800 ${big * px}px Inter, system-ui, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
          const w = cx.measureText(text).width + 24 * px, tx = Math.max(w / 2, Math.min(v.w - 1 - w / 2, x)), ty = y + up * (phase === 'count' && me ? 34 : 20) * px;
          cx.globalAlpha = me || phase === 'count' ? 1 : 0.8; cx.fillStyle = me ? '#fff' : colour(b);
          cx.beginPath(); cx.roundRect(tx - w / 2, ty - 8.5 * px, w, 17 * px, 9 * px); cx.fill();
          cx.fillStyle = '#0a0d28'; cx.fillText(text, tx + 7 * px, ty + 0.5 * px); cx.font = `${11 * px}px sans-serif`; cx.fillText(p.avatar || '', tx - w / 2 + 11 * px, ty + 0.5 * px); cx.globalAlpha = 1;
        }

        const key = e => {
          const d = KEYS[e.key.toLowerCase()], el = document.activeElement;
          if (d === undefined || !api.me || currentTab !== 'party' || e.ctrlKey || e.metaKey || e.altKey || (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) || document.querySelector('.modal:not(.hidden)')) return;
          e.preventDefault(); if (!e.repeat) steer(d);
        };
        window.addEventListener('keydown', key);
        let from = null; // a swipe turns as soon as it's clear which way it goes; keep sliding to turn again
        board.onpointerdown = e => { from = [e.clientX, e.clientY]; if (api.me) { board.setPointerCapture(e.pointerId); if (document.activeElement) document.activeElement.blur(); } };
        board.onpointermove = e => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (Math.max(Math.abs(x), Math.abs(y)) < 16) return; steer(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0)); from = [e.clientX, e.clientY]; };
        board.onpointerup = board.onpointercancel = () => { from = null; };
        [...pads.children].forEach((b, i) => { const by = i ? 1 : -1; b.onpointerdown = e => { e.preventDefault(); veer(by); }; b.onclick = e => { if (!e.detail) veer(by); }; }); // detail 0: pressed with a keyboard
        raf = requestAnimationFrame(frame);
        return {
          update(view) {
            for (const p of api.players()) who[p.id] = p;
            const was = v && v.round + phase;
            adopt(view); phase = v.phase;
            board.style.setProperty('--w', v.w); board.style.setProperty('--h', v.h); pads.classList.toggle('hidden', !api.me);
            if (phase === 'count') goAt = performance.now() + v.ms;
            if (v.round + phase === was) { scores(); return; }
            if (phase === 'count') { beat = ''; if (v.round === 1 && touch) box.scrollIntoView({ block: 'start' }); }
            else if (phase === 'ride') over.innerHTML = '';
            else {
              beat = 'show'; const { winner, rows } = v.result, won = winner && winner === api.me;
              over.innerHTML = `<div class="tr-card"><div class="h2">${won ? 'You win the round!' : winner ? `${name(winner)} wins the round` : 'Nobody wins that one'}</div>${rows.map(r => `<div class="lb-row ${r.id === api.me ? 'me' : ''}">${api.chip(r.id)}<span class="grow"></span><b class="mono">+${r.pts}</b></div>`).join('')}</div>`;
              say(`<b>${won ? 'You were the last one riding.' : winner ? `${name(winner)} was the last one riding.` : 'The last riders went out together.'}</b> You get a point for everyone you outlast.`);
              if (won) [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.2), i * 110)); else playTone(392, 'triangle', 0.2);
            }
            scores(); status();
          },
          fx(n, d) { if (n === 't') onTick(d); else if (n === 'v') adopt(d); },
          destroy() { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); }
        };
      }
    };
