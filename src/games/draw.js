    /* ---------- party game: Draw and Guess ---------- */
    const DG_COLOURS = [['White', '#ffffff'], ['Black', '#16181d'], ['Grey', '#8b929e'], ['Red', '#e5342f'], ['Orange', '#fb8a1e'], ['Yellow', '#fcd62f'], ['Light green', '#6fcf3c'], ['Dark green', '#1b7f3b'], ['Light blue', '#4cc3f5'], ['Blue', '#2454d8'], ['Purple', '#8b3fd1'], ['Pink', '#f57ab8'], ['Brown', '#83502b'], ['Peach', '#f8c9a0']];
    const DG_WIDTHS = [6, 14, 30, 60];
    // Paints the server's list of ops (see lib/party/draw.js) on a 1000 x 750 canvas. `map` holds the colour of every
    // pixel, worked out with plain arithmetic, so fills spread the same way in every browser however it smooths lines.
    function dgPad(canvas) {
      const W = canvas.width = 1000, H = canvas.height = 750, c = canvas.getContext('2d'), map = new Uint8Array(W * H);
      let items = [];
      c.lineCap = 'round';
      const wipe = () => { c.clearRect(0, 0, W, H); map.fill(0); };
      function seg(colour, w, x0, y0, x1, y1) { // white is no paint at all
        c.globalCompositeOperation = colour ? 'source-over' : 'destination-out'; c.strokeStyle = DG_COLOURS[colour][1]; c.lineWidth = w;
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        const r = w / 2, dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy;
        for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - r)), ye = Math.min(H - 1, Math.max(y0, y1) + r); y <= ye; y++)
          for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - r)), xe = Math.min(W - 1, Math.max(x0, x1) + r); x <= xe; x++) {
            const px = x + .5 - x0, py = y + .5 - y0, t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0, ex = px - t * dx, ey = py - t * dy;
            if (ex * ex + ey * ey <= r * r) map[y * W + x] = colour;
          }
      }
      // curves through the halfway points; each step only looks back, so it doesn't matter how a line was split up
      function line(it, from) {
        for (let i = from; i < it.length; i += 2) {
          const x = it[i], y = it[i + 1];
          if (i === 3) { seg(it[1], it[2], x, y, x + .01, y); continue; }
          const cx = it[i - 2], cy = it[i - 1], first = i === 5, ax = first ? cx : (it[i - 4] + cx) / 2, ay = first ? cy : (it[i - 3] + cy) / 2, bx = (cx + x) / 2, by = (cy + y) / 2;
          const n = 1 + Math.floor((Math.abs(bx - ax) + Math.abs(by - ay)) / 12);
          for (let k = 1, px = ax, py = ay; k <= n; k++) { const t = k / n, u = 1 - t, qx = u * u * ax + 2 * u * t * cx + t * t * bx, qy = u * u * ay + 2 * u * t * cy + t * t * by; seg(it[1], it[2], px, py, qx, qy); px = qx; py = qy; }
        }
      }
      function fill(colour, x, y) {
        const old = map[y * W + x]; if (old === colour) return;
        const img = c.createImageData(W, H), px = new Uint32Array(img.data.buffer), hex = DG_COLOURS[colour][1], rgba = (0xff000000 | parseInt(hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3), 16)) >>> 0;
        const stack = [y * W + x]; map[stack[0]] = colour;
        const go = i => { if (map[i] === old) { map[i] = colour; stack.push(i); } };
        while (stack.length) {
          const i = stack.pop(), X = i % W; px[i] = rgba;
          // on bare paper the paint also goes one pixel under the lines around it, so no white shows at their edges
          if (!old) { if (X) px[i - 1] = rgba; if (X < W - 1) px[i + 1] = rgba; if (i >= W) px[i - W] = rgba; if (i < W * (H - 1)) px[i + W] = rgba; }
          if (X) go(i - 1); if (X < W - 1) go(i + 1); if (i >= W) go(i - W); if (i < W * (H - 1)) go(i + W);
        }
        const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(img, 0, 0);
        c.globalCompositeOperation = !colour ? 'destination-out' : old ? 'source-over' : 'destination-over'; c.drawImage(t, 0, 0);
      }
      const paint = it => { if (it[0] === 1) line(it, 3); else if (it[0] === 3) fill(it[1], it[2], it[3]); else wipe(); };
      return {
        map,
        get items() { return items; },
        load(list) { items = list.map(it => it.slice()); wipe(); items.forEach(paint); },
        apply(op) {
          if (op[0] === 4) { items.pop(); wipe(); items.forEach(paint); }
          else if (op[0] === 2) { const it = items[items.length - 1]; if (!it || it[0] !== 1) return; const from = it.length; for (let i = 1; i < op.length; i++) it.push(op[i]); line(it, from); }
          else { items.push(op.slice()); paint(op); }
        }
      };
    }
    function dgSave(canvas, name) {
      const t = document.createElement('canvas'); t.width = canvas.width; t.height = canvas.height;
      const c = t.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height); c.drawImage(canvas, 0, 0);
      t.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name.replace(/[^\w' -]/g, '') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); showToast('Drawing saved'); });
    }
    PartyGames.draw = {
      icon: '✏️', color: '#fbbf24', blurb: 'One draws, everyone else races to guess.',
      art: '<svg viewBox="0 0 160 130"><rect x="22" y="14" width="102" height="84" rx="8" fill="#fff" stroke="#0a0d28" stroke-width="7"/><path d="M46 98l-10 24M100 98l10 24" stroke="#0a0d28" stroke-width="8" stroke-linecap="round"/><path d="M48 76V50l-4-16 15 9h18l15-9-4 16v26c-9 9-31 9-40 0z" fill="#0a0d28"/><circle cx="60" cy="58" r="4.5" fill="#fff"/><circle cx="76" cy="58" r="4.5" fill="#fff"/><path d="M62 70q6 6 12 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><g transform="rotate(38 122 74)"><rect x="112" y="24" width="21" height="66" fill="#0a0d28"/><rect x="112" y="24" width="21" height="13" rx="4" fill="#fff" stroke="#0a0d28" stroke-width="5"/><path d="M112 90h21l-10.5 21z" fill="#fff" stroke="#0a0d28" stroke-width="5" stroke-linejoin="round"/></g></svg>',
      mount(box, api) {
        let view = {}, key = '', under = '', v = 0, tool = 'pen', colour = 1, width = 14, down = null, last = null, pending = [], sent = null, end = 0, tock = 0, asked = 0;
        box.innerHTML = `<div class="dg"><div class="dg-top"><span class="muted dg-turn"></span><span class="dg-clock mono" aria-hidden="true"></span></div><div class="pg-time"></div><div class="dg-say" role="status"></div><div class="dg-word" aria-live="polite"></div>
          <div class="dg-paper"><canvas role="img"></canvas><div class="dg-cover hidden"></div></div><div class="dg-under"></div><p class="dg-note" role="status"></p><div class="dg-feed" aria-hidden="true"></div><div class="dg-scores"></div></div>`;
        const q = s => box.querySelector(s), canvas = q('canvas'), pad = dgPad(canvas);
        const mine = () => api.me && view.by === api.me, drawing = () => mine() && view.phase === 'draw';
        const say = html => { const el = q('.dg-say'); if (el.innerHTML !== html) el.innerHTML = html; };
        const note = t => { q('.dg-note').textContent = t; };
        const who = () => `<b>${escapeHtml(view.name)}</b>`;
        const fine = matchMedia('(pointer: fine)').matches;

        /* ---------- drawing ---------- */
        // what I draw shows at once and waits here for the next batch
        function op(o) {
          pad.apply(o);
          const p = pending[pending.length - 1];
          if (o[0] === 2 && p && p[0] < 3 && p.length < 400) p.push(...o.slice(1)); else pending.push(o);
        }
        // one batch at a time, sent again if the server doesn't answer, so nothing is lost or arrives out of order
        function flush() {
          if (sent && Date.now() - sent.at < 1500) return;
          if (!sent) {
            if (!pending.length) return;
            let n = 0, size = 0; while (n < pending.length && n < 200 && size < 1000) size += pending[n++].length;
            sent = { turn: view.turn, n: v + 1, ops: pending.splice(0, n) };
          }
          sent.at = Date.now(); api.act({ t: 'draw', turn: sent.turn, n: sent.n, ops: sent.ops });
        }
        function load(pic, n) {
          pad.load(pic); v = n;
          if (!mine()) return;
          if (sent && sent.n <= v) sent = null;
          if (sent && sent.n > v + 1) { pending.unshift(...sent.ops); sent = null; } // the server restarted a few strokes behind: number them again
          [...(sent ? sent.ops : []), ...pending].forEach(pad.apply);
        }
        const at = e => { const r = canvas.getBoundingClientRect(); return [Math.max(-50, Math.min(1050, Math.round((e.clientX - r.left) / r.width * 1000))), Math.max(-50, Math.min(800, Math.round((e.clientY - r.top) / r.height * 750)))]; };
        canvas.onpointerdown = e => {
          if (!drawing()) { focusGuess(); return; }
          if (down !== null || e.button) return;
          e.preventDefault(); const [x, y] = at(e);
          if (tool === 'fill') { const X = Math.max(0, Math.min(999, x)), Y = Math.max(0, Math.min(749, y)); if (pad.map[Y * 1000 + X] !== colour) { op([3, colour, X, Y]); playTone(300, 'sine', .08); } return; }
          down = e.pointerId; canvas.setPointerCapture(down); last = [x, y]; op([1, tool === 'rubber' ? 0 : colour, width, x, y]);
        };
        canvas.onpointermove = e => {
          if (e.pointerId !== down || !drawing()) return;
          const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [], o = [2];
          for (const m of all.length ? all : [e]) { const [x, y] = at(m); if (Math.abs(x - last[0]) + Math.abs(y - last[1]) < 4) continue; o.push(x, y); last = [x, y]; }
          if (o.length > 1) op(o);
        };
        canvas.onpointerup = canvas.onpointercancel = e => {
          if (e.pointerId !== down) return;
          down = null; if (drawing()) op([2, ...last, ...last]); // the last point twice takes the curve all the way to it
        };
        const undo = () => { if (drawing() && down === null && pad.items.length) op([4]); };
        function tools() {
          const b = (id, label, body, on) => `<button class="btn ${on ? 'on' : ''}" data-t="${id}" ${on === undefined ? '' : `aria-pressed="${on}"`} title="${label}" aria-label="${label}">${body}</button>`;
          q('.dg-under').innerHTML = `<div class="dg-tools"><div class="dg-colours" role="group" aria-label="Colour">${DG_COLOURS.map(([n, h], i) => `<button data-c="${i}" style="--c:${h}" aria-pressed="${i === colour && tool !== 'rubber'}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
            <div class="dg-row" role="group" aria-label="Size">${DG_WIDTHS.map((w, i) => b('w' + w, ['Thin', 'Medium', 'Thick', 'Very thick'][i], `<i style="--s:${[5, 10, 17, 25][i]}px"></i>`, w === width)).join('')}</div>
            <div class="dg-row" role="group" aria-label="Tools">${b('pen', 'Pen', 'Pen', tool === 'pen')}${b('fill', 'Fill an area', 'Fill', tool === 'fill')}${b('rubber', 'Rubber', 'Rubber', tool === 'rubber')}${b('undo', 'Undo', icon('undo'))}${b('clear', 'Clear everything', icon('trash'))}</div></div>`;
          canvas.style.cursor = tool === 'fill' ? 'cell' : 'crosshair';
        }
        function press(b) {
          if (b.dataset.c) { colour = +b.dataset.c; if (tool === 'rubber') tool = 'pen'; }
          else if (b.dataset.t === 'undo') return undo();
          else if (b.dataset.t === 'clear') { if (drawing() && down === null && pad.items.length) op([5]); return; }
          else if (b.dataset.t[0] === 'w') { width = +b.dataset.t.slice(1); if (tool === 'fill') tool = 'pen'; }
          else tool = b.dataset.t;
          const sel = b.dataset.c ? `[data-c="${b.dataset.c}"]` : `[data-t="${b.dataset.t}"]`; tools(); q(sel).focus();
        }

        box.onclick = e => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.dataset.i && view.phase === 'pick') { box.querySelectorAll('.dg-choices button').forEach(x => { x.disabled = true; }); api.act({ t: 'pick', i: +b.dataset.i }); }
          else if (b.dataset.c || b.dataset.t) press(b);
        };

        /* ---------- guessing ---------- */
        const focusGuess = () => { const i = q('.dg-guess input'), a = document.activeElement; if (i && fine && !(a && a.id === 'party-chat-input' && a.value)) i.focus({ preventScroll: true }); };
        function onKey(e) {
          if (drawing()) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } return; }
          // typing anywhere goes in the guess box
          if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) focusGuess();
        }
        document.addEventListener('keydown', onKey);
        function guess(e) {
          e.preventDefault(); const i = e.target.g, t = i.value.trim(); if (!t) return;
          i.value = ''; note(''); Party.act('chat', { text: t });
        }

        /* ---------- what's on screen ---------- */
        function setUnder(k, fn) { if (k !== under) { under = k; note(''); fn(q('.dg-under')); } }
        function cover(html) { q('.dg-cover').innerHTML = html || ''; q('.dg-cover').classList.toggle('hidden', !html); }
        const letters = (s, cls = '') => `<span class="dg-letters ${cls}" role="img" aria-label="${s.replace(/[^_a-z]/gi, '').length} letters: ${escapeHtml([...s].map(c => c === '_' ? 'blank' : c === ' ' ? 'space' : c).join(' '))}">${s.split(' ').map(w => `<span>${[...w].map(c => c === '_' ? '<i></i>' : /[a-z]/i.test(c) ? `<i>${c}</i>` : c).join('')}</span>`).join('')}</span>`;
        function gallery() {
          box.innerHTML = `<div class="dg"><div class="pg-time"></div><div class="h1 dg-title">The gallery</div><div class="dg-gallery n${Math.min(4, view.drawings.length)}">${view.drawings.map((d, i) => `<figure style="--i:${i}"><canvas role="img" aria-label="${escapeHtml(`${d.word}, drawn by ${d.name}`)}"></canvas><figcaption><span><b>${escapeHtml(d.word)}</b><small class="muted">by ${escapeHtml(d.name)}</small></span><button class="btn icon" title="Save as a picture" aria-label="Save ${escapeHtml(d.word)} as a picture">${icon('download')}</button></figcaption></figure>`).join('')}</div></div>`;
          PG.bar(q('.pg-time'), view.ms, view.total);
          box.querySelectorAll('figure').forEach((f, i) => { const d = view.drawings[i], c = f.querySelector('canvas'); dgPad(c).load(d.pic); f.querySelector('button').onclick = () => dgSave(c, `${d.word} by ${d.name}`); });
          playTone(523, 'triangle', .2); setTimeout(() => playTone(784, 'triangle', .3), 160);
        }
        function phaseStart() {
          end = Date.now() + view.ms; tock = 0; PG.bar(q('.pg-time'), view.ms, view.total);
          if (view.phase === 'pick') { q('.dg-feed').innerHTML = ''; if (mine()) { [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 'triangle', .14), i * 110)); if (q('.dg-paper').getBoundingClientRect().top < 60) q('.dg').scrollIntoView(); } }
          if (view.phase === 'draw') playTone(660, 'square', .08);
          if (view.phase === 'show') { down = null; playTone(view.why === 'Everyone got it!' ? 880 : 440, 'triangle', .3); }
        }
        const clock = setInterval(() => {
          const el = q('.dg-clock'); if (!el) return;
          const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); el.textContent = view.phase === 'draw' ? s : '';
          el.classList.toggle('low', s <= 10);
          if (view.phase === 'draw' && s <= 5 && s > 0 && s !== tock) { tock = s; playTone(380, 'square', .04); }
        }, 200);
        const sender = setInterval(flush, 120);

        return {
          update(d) {
            const before = view; view = d;
            if (d.phase === 'gallery') { if (key !== 'gallery') { key = 'gallery'; gallery(); } return; }
            if (d.turn !== before.turn) { pending = []; sent = null; down = null; if (!d.pic) load([], 0); }
            if (d.pic) load(d.pic, d.v);
            else if (d.v !== v && api.me && Date.now() - asked > 1000) { asked = Date.now(); api.act({ t: 'sync' }); }
            const fresh = key !== d.turn + d.phase; key = d.turn + d.phase;
            if (fresh) phaseStart();
            const me = api.me, got = me && me in d.got;
            q('.dg-turn').textContent = `Turn ${d.turn} of ${d.turns}`;
            canvas.setAttribute('aria-label', mine() ? 'Your drawing' : `${d.name}’s drawing`);
            canvas.classList.toggle('live', !!drawing());
            if (d.phase === 'pick') {
              say(mine() ? '<b>Your turn to draw!</b>' : `${who()} is picking a word`);
              q('.dg-word').innerHTML = '';
              if (fresh || !before.phase) {
                cover(d.choices ? `<div class="h2">Pick a word to draw</div><div class="dg-choices">${d.choices.map((w, i) => `<button class="btn lg" data-i="${i}"><b>${escapeHtml(w)}</b><small>${['Easy', 'Medium', 'Hard, most points'][i]}</small></button>`).join('')}</div>` : `<div class="dg-wait">${faceOf(api.player(d.by) || { avatar: '✏️' })}</div><div class="h2">${me ? 'Get ready to guess' : 'You’re watching'}</div><p class="muted">${me ? 'The faster you guess, the more points you get.' : 'You can play in the next game.'}</p>`);
                if (d.choices) q('.dg-choices button').focus({ preventScroll: true });
              }
              setUnder('none', el => { el.innerHTML = ''; });
            } else cover('');
            if (d.phase === 'draw') {
              say(mine() ? 'Draw this. No letters or numbers!' : got ? `<b>You got it, +${d.got[me]}!</b> Don’t give it away` : me ? `What is ${who()} drawing?` : `You’re watching ${who()} draw`);
              const w = d.word ? letters(d.word, 'known') : letters(d.shape); if (q('.dg-word').innerHTML !== w) q('.dg-word').innerHTML = w;
              if (mine()) setUnder('tools' + d.turn, () => { tool = 'pen'; tools(); });
              else if (got) setUnder('got' + d.turn, el => { el.innerHTML = '<p class="dg-got">✓ You got it</p>'; });
              else if (me) setUnder('guess' + d.turn, el => { el.innerHTML = '<form class="dg-guess"><input name="g" class="field lg" maxlength="60" placeholder="Type your guess" aria-label="Your guess" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send"><button class="btn primary lg">Guess</button></form>'; el.firstChild.onsubmit = guess; focusGuess(); });
              else setUnder('watch', el => { el.innerHTML = ''; });
              const n = Object.keys(d.got).length; if (!fresh && n > Object.keys(before.got || {}).length) { playTone(got && !(me in (before.got || {})) ? 988 : 700, 'triangle', .18); if (got && !(me in (before.got || {}))) setTimeout(() => playTone(1318, 'triangle', .25), 110); }
            }
            if (d.phase === 'show') {
              say(`${escapeHtml(d.why)} The word was`);
              q('.dg-word').innerHTML = `<span class="dg-answer">${escapeHtml(d.word)}</span>`;
              setUnder('show' + d.turn, el => {
                el.innerHTML = `<div class="dg-after"><p class="muted">${d.next === me && me ? '<b>You draw next.</b>' : d.next ? `${api.chip(d.next)} draws next` : 'That was the last drawing.'}</p>${pad.items.length ? `<button class="btn">${icon('download')}Save this drawing</button>` : ''}</div>`;
                const b = el.querySelector('button'); if (b) b.onclick = () => dgSave(canvas, `${d.word} by ${d.name}`);
              });
            }
            q('.dg-scores').innerHTML = PG.scores(d.score, id => id === d.by ? `<span class="dg-tag">${d.earned ? '+' + d.earned : 'drawing'}</span>` : id in d.got ? `<span class="dg-tag ok">✓ +${d.got[id]}</span>` : '');
          },
          fx(name, d) {
            if (view.phase === 'gallery') return;
            if (name === 'note') { note(d); playTone(500, 'sine', .15); }
            if (name === 'guess') { const f = q('.dg-feed'); f.insertAdjacentHTML('beforeend', `<p>${api.chip(d.id)} ${escapeHtml(d.text)}</p>`); while (f.children.length > 3) f.firstChild.remove(); }
            if (!d || d.turn !== view.turn) return;
            if (name === 'ops' && d.v === v + 1) { v = d.v; d.ops.forEach(pad.apply); }
            if (name === 'pic') { if (d.full) showToast('Some of that didn’t fit. Undo a bit to make room.'); load(d.pic, d.v); }
            if (name === 'ack' && sent && d.n === sent.n) { v = d.n; sent = null; flush(); }
          },
          destroy() { clearInterval(clock); clearInterval(sender); document.removeEventListener('keydown', onKey); }
        };
      }
    };
