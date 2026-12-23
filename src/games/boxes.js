    /* ---------- party game: Box Claim (how the board is numbered: lib/party/boxes.js) ---------- */
    PartyGames.boxes = {
      icon: '🟨', color: '#ffb020', blurb: 'Draw lines, close boxes, grab the most.',
      art: '<svg viewBox="0 0 160 130"><g stroke="#0a0d28" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M34 21h46v44H34z" fill="#fff"/><path d="M80 65h46v44H80z" fill="#0a0d28"/><path d="M80 21h46M34 65v44" fill="none"/></g><g fill="#0a0d28"><circle cx="48" cy="39" r="5"/><circle cx="66" cy="39" r="5"/><path d="M45 48h24a12 10 0 0 1-24 0z"/></g><path d="M92 83l8 6-8 6M114 83l-8 6 8 6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><g fill="#fff" stroke="#0a0d28" stroke-width="6"><circle cx="34" cy="21" r="8"/><circle cx="80" cy="21" r="8"/><circle cx="126" cy="21" r="8"/><circle cx="34" cy="65" r="8"/><circle cx="80" cy="65" r="8"/><circle cx="126" cy="65" r="8"/><circle cx="34" cy="109" r="8"/><circle cx="80" cy="109" r="8"/><circle cx="126" cy="109" r="8"/></g></svg>',
      mount(box, api) {
        const U = 20, NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760]; // U: half a box, in drawing units
        let v = null, W = 0, svg = null, pick = -1, ask = false, sent = -1, keys = false, down = null;
        box.innerHTML = '<div class="pg-time"></div><p class="bx-say" role="status"></p><div class="bx-seats"></div><div class="bx-wrap"></div><p class="sr-only" aria-live="polite"></p>';
        const q = s => box.querySelector(s), tell = q('.sr-only'), say = html => { if (q('.bx-say').innerHTML !== html) q('.bx-say').innerHTML = html; };
        const X = i => i % W, Y = i => Math.floor(i / W), isLine = i => (X(i) + Y(i)) % 2 === 1, isBox = i => X(i) % 2 && Y(i) % 2;
        const myTurn = () => !!api.me && v && v.phase === 'play' && v.seats[v.turn].id === api.me && sent !== v.moves;
        const colour = s => PLAYER_COLORS[v.seats[s].color], name = s => v.seats[s].id === api.me ? 'You' : escapeHtml(v.seats[s].name);
        const ends = i => Y(i) % 2 ? [X(i), Y(i) - 1, X(i), Y(i) + 1] : [X(i) - 1, Y(i), X(i) + 1, Y(i)];
        const lineTag = (i, cls) => { const [a, b, c, d] = ends(i).map(n => n * U); return `<line class="${cls}" data-i="${i}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; };

        function build() {
          W = v.w * 2 + 1;
          const all = v.at.map((_, i) => i), w = v.w * 2 * U + 28, h = v.h * 2 * U + 28;
          q('.bx-wrap').innerHTML = `<svg class="bx-board" viewBox="-14 -14 ${w} ${h}" style="--ratio:${w / h}" ${api.me ? 'tabindex="0" role="application" aria-label="Board. Arrow keys move between lines, Enter draws one."' : 'role="img" aria-label="Board"'}>${all.filter(isBox).map(i => `<g class="bx-box" data-i="${i}" transform="translate(${X(i) * U} ${Y(i) * U})"></g>`).join('')}${all.filter(isLine).map(i => lineTag(i, 'bx-line')).join('')}<g class="bx-pick"></g>${all.filter(i => X(i) % 2 === 0 && Y(i) % 2 === 0).map(i => `<circle class="bx-dot" cx="${X(i) * U}" cy="${Y(i) * U}" r="4"/>`).join('')}</svg>`;
          svg = q('svg');
          svg.onpointerdown = e => { if (!myTurn()) return; keys = false; down = { i: pick, ask, t: performance.now() }; svg.setPointerCapture(e.pointerId); aim(e); };
          svg.onpointermove = e => { if (myTurn() && (down || e.pointerType === 'mouse')) { keys = false; aim(e); } };
          svg.onpointerleave = () => { if (!down && !ask && !keys) show(-1); };
          svg.onpointercancel = () => { down = null; show(-1); };
          svg.onpointerup = e => {
            if (!down || !myTurn()) { down = null; return; }
            const was = down, a = aim(e); down = null;
            if (a.i < 0) return;
            // a mouse has already shown its line. A finger draws straight away if it was clearly on one line,
            // was held long enough to see the preview, or is confirming the line already picked; if not, we ask.
            if (e.pointerType === 'mouse' || a.sure || performance.now() - was.t > 350 || (was.ask && was.i === a.i)) go(a.i);
            else { ask = true; show(a.i); say('<b>Is that the line you want?</b> Tap it again to draw it.'); playTone(440, 'sine', 0.05); }
          };
          svg.onkeydown = e => {
            const k = e.key;
            if (e.ctrlKey || e.metaKey || e.altKey || !(k.startsWith('Arrow') || k === 'Enter' || k === ' ')) return;
            e.preventDefault(); if (!myTurn()) return;
            if (!k.startsWith('Arrow')) { if (pick >= 0 && !e.repeat) go(pick); return; }
            let x = X(pick), y = Y(pick);
            if (pick < 0) [x, y] = [v.w % 2 ? v.w : v.w + 1, v.h % 2 ? v.h - 1 : v.h]; // start in the middle
            else if (k === 'ArrowLeft') x = x > 1 ? x - 2 : x;
            else if (k === 'ArrowRight') x = x < W - 2 ? x + 2 : x;
            else { const to = y + (k === 'ArrowUp' ? -1 : 1); if (to >= 0 && to <= v.h * 2) { y = to; x += x % 2 || x === W - 1 ? -1 : 1; } }
            keys = true; ask = false; show(y * W + x);
            const i = pick; tell.textContent = `${y % 2 ? 'Upright' : 'Flat'} line, row ${Math.floor(y / 2) + 1}, column ${Math.floor(x / 2) + 1}, ${v.at[i] < 0 ? 'free' : 'already drawn'}${closes(i) ? ', finishes a box' : ''}`;
          };
        }
        const beside = i => (Y(i) % 2 ? [X(i) > 0 && i - 1, X(i) < W - 1 && i + 1] : [Y(i) > 0 && i - W, Y(i) < v.h * 2 && i + W]).filter(b => b !== false);
        const closes = i => v.at[i] < 0 && beside(i).some(b => [b - 1, b + 1, b - W, b + W].every(l => l === i || v.at[l] >= 0));
        // the free line nearest the pointer, and whether it was clearly that one
        function aim(e) {
          const m = svg.getScreenCTM(), px = (e.clientX - m.e) / m.a / U, py = (e.clientY - m.f) / m.d / U;
          const near = [];
          v.at.forEach((o, i) => { if (!isLine(i)) return; const [a, b, c, d] = ends(i); near.push([Math.hypot(px - Math.max(a, Math.min(c, px)), py - Math.max(b, Math.min(d, py))), i]); });
          near.sort((a, b) => a[0] - b[0]);
          const free = near.find(n => v.at[n[1]] < 0), other = near.find(n => n !== free);
          if (!free || free[0] > 1.1) { ask = false; show(-1); return { i: -1 }; }
          if (free[1] !== pick) ask = false;
          show(free[1]); return { i: free[1], sure: other[0] - free[0] > 0.3 };
        }
        function show(i) { pick = i; if (svg) svg.querySelector('.bx-pick').innerHTML = i < 0 || !myTurn() ? '' : lineTag(i, `bx-ghost ${ask ? 'ask' : ''} ${keys ? 'keys' : ''} ${v.at[i] >= 0 ? 'taken' : ''}`); }
        function go(i) { if (!myTurn() || v.at[i] >= 0) return; api.act({ line: i }); ask = false; show(i); sent = v.moves; const m = v.moves; setTimeout(() => { if (v && v.moves === m && sent === m) sent = -1; }, 1500); } // let them try again if it got lost

        function fill(g, i, k) { // k: null when it was already there
          const s = v.at[i], p = v.seats[s];
          g.style.setProperty('--c', colour(s)); g.style.setProperty('--wait', (k || 0) * 170 + 'ms');
          g.innerHTML = `<g class="${k === null ? '' : 'pop'}"><rect x="-17.5" y="-17.5" width="35" height="35" rx="6"/><text y="4" class="bx-face">${escapeHtml(p.avatar)}</text><text y="13.5" class="bx-name">${escapeHtml([...p.name].slice(0, 6).join(''))}</text></g>`;
          if (k !== null) setTimeout(() => playTone(NOTES[Math.min(NOTES.length - 1, v.run - fresh + k)] || 523, 'triangle', 0.22), k * 170);
        }
        let fresh = 0;
        return {
          update(view) {
            const old = v, moved = !old || old.moves !== view.moves, turned = !old || old.turn !== view.turn || moved;
            v = view; if (!svg) build();
            if (moved) { ask = false; sent = -1; }
            const nu = v.at.map((o, i) => i).filter(i => isBox(i) && v.at[i] >= 0 && !(old && old.at[i] >= 0)); fresh = nu.length;
            nu.forEach((i, k) => fill(svg.querySelector(`.bx-box[data-i="${i}"]`), i, old ? k : null));
            svg.querySelectorAll('.bx-line').forEach(l => { const i = +l.dataset.i, o = v.at[i]; l.setAttribute('class', `bx-line ${o >= 0 ? 'on' : ''} ${i === v.last ? 'last' : ''}`); if (i === v.last) l.style.setProperty('--c', colour(o)); });
            const mine = myTurn(), top = Math.max(...v.score), end = v.phase === 'end';
            if (mine) svg.style.setProperty('--c', colour(v.turn));
            svg.classList.toggle('mine', mine); show(keys ? pick : -1);
            q('.bx-seats').style.setProperty('--n', v.seats.length === 3 ? 3 : 2);
            q('.bx-seats').innerHTML = v.seats.map((s, i) => `<div class="bx-seat ${!end && i === v.turn ? 'now' : ''} ${end && v.score[i] === top ? 'now' : ''} ${s.gone ? 'gone' : ''}" style="--c:${PLAYER_COLORS[s.color]}"><i>${escapeHtml(s.avatar)}</i><span><b>${name(i)}</b><small>${s.gone ? 'Left' : end ? (v.score[i] === top ? 'Most boxes' : '') : i === v.turn ? 'Drawing' : ''}</small></span><strong class="mono" aria-label="${v.score[i]} boxes">${v.score[i]}</strong></div>`).join('');
            if (turned && !end) PG.bar(q('.pg-time'), v.ms, v.limit); else if (end) q('.pg-time').innerHTML = '';
            const lastBy = old && moved && v.last >= 0 ? v.at[v.last] : -1, auto = v.auto && lastBy >= 0 ? `Time ran out, so a line was drawn for ${v.seats[lastBy].id === api.me ? 'you' : name(lastBy)}. ` : '';
            if (end) { const w = v.seats.map((s, i) => i).filter(i => v.score[i] === top); say(`<b>All the boxes are taken.</b> ${w.length > 1 ? 'It’s a tie at the top.' : `${name(w[0])} got the most.`}`); }
            else if (mine) say(v.run ? `<b class="go">You claimed ${v.run === 1 ? 'a box' : v.run + ' boxes'}. Go again!</b> ${auto}` : `<b class="go">Your turn. Draw a line.</b> ${auto || 'Close a box to claim it. Careful: a third side hands it to the next player.'}`);
            else if (moved || !old || turned) say(`<b>${name(v.turn)} ${v.run ? 'claimed a box and goes again' : 'is drawing'}.</b> ${auto || (api.me ? 'Most boxes at the end wins.' : 'You’re watching. You can join in with the next game.')}`);
            if (old && moved && !fresh) playTone(260, 'square', 0.04, 0.07);
            if (mine && old && old.turn !== v.turn) { setTimeout(() => { playTone(660, 'triangle', 0.1); setTimeout(() => playTone(880, 'triangle', 0.16), 110); }, 60); svg.classList.remove('hello'); svg.getBoundingClientRect(); svg.classList.add('hello'); }
          },
          destroy() {}
        };
      }
    };
