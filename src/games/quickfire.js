    /* ---------- party game: Quick-fire ---------- */
    PartyGames.quickfire = {
      icon: '⚡', color: '#2dd4bf', blurb: 'Ten tiny challenges. Fastest hands win.',
      art: '<svg viewBox="0 0 160 130"><ellipse cx="80" cy="102" rx="58" ry="20" fill="#0a0d28"/><path d="M38 88a42 30 0 0 1 84 0v8a42 15 0 0 1-84 0z" fill="#fff"/><path d="M80 10v28M34 26l16 22M126 26l-16 22" stroke="#0a0d28" stroke-width="8" stroke-linecap="round"/></svg>',
      mount(box, api) {
        const HOW = { green: ['Wait for green', 'Tap the moment it turns green. Too early and you’re out.'], mash: ['Mash it', 'Tap as many times as you can in 4 seconds.'], stop: ['Stop the clock', 'The numbers disappear. Stop as close as you can.'], odd: ['Odd one out', 'Tap the square that’s a different shade.'], count: ['Count the dots', 'How many dots are there?'], sum: ['Quick maths', 'Tap the right answer.'], ink: ['Ink, not word', 'Tap the colour of the letters, not what they say.'] };
        const INK = { Red: '#ef4444', Blue: '#3b82f6', Green: '#22c55e', Yellow: '#facc15' };
        let key = '', timers = [], sent = false;
        const clear = () => { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; };
        const send = (value, fail) => { if (sent || !api.me) return; sent = true; clear(); api.act({ value, fail: !!fail }); playTone(fail ? 160 : 820, 'triangle', 0.12); const s = box.querySelector('.qf-play'); if (s) s.innerHTML = `<div class="qf-big">${fail ? 'Missed it' : 'Locked in'}</div>`; };
        const unit = (k, v) => v == null ? 'Missed' : k === 'mash' ? v + ' taps' : k === 'stop' ? (v / 1000).toFixed(2) + 's off' : (v / 1000).toFixed(2) + 's';
        function play(v) {
          const s = box.querySelector('.qf-play'), d = v.data, t0 = performance.now(), ms = () => performance.now() - t0;
          if (!api.me) { s.innerHTML = '<div class="qf-big">They’re playing…</div>'; return; }
          const choices = (label, style = '') => { s.innerHTML = `${label}<div class="qf-choices">${d.choices.map(c => `<button class="btn lg" ${style}>${escapeHtml(c)}</button>`).join('')}</div>`; s.querySelectorAll('.qf-choices button').forEach((b, i) => { b.onclick = () => send(ms(), d.choices[i] !== d.answer); }); };
          if (v.kind === 'green') { s.innerHTML = '<button class="qf-pad wait">Wait…</button>'; const b = s.firstChild; let at = 0; timers.push(setTimeout(() => { at = performance.now(); b.className = 'qf-pad go'; b.textContent = 'Tap!'; }, d.wait)); b.onpointerdown = () => at ? send(performance.now() - at) : send(0, true); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); b.onpointerdown(); } }; b.focus(); }
          else if (v.kind === 'mash') { let n = 0; s.innerHTML = '<button class="qf-pad go"><span>0</span></button>'; const b = s.firstChild, c = b.firstChild; b.onpointerdown = () => { c.textContent = ++n; }; b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); b.onpointerdown(); } }; b.focus(); timers.push(setTimeout(() => send(n), d.for)); }
          else if (v.kind === 'stop') { s.innerHTML = `<div>Stop at <b>${(d.target / 1000).toFixed(2)}</b></div><div class="qf-big mono">0.00</div><button class="btn primary lg">Stop</button>`; const c = s.querySelector('.qf-big'); timers.push(setInterval(() => { c.textContent = ms() < 1500 ? (ms() / 1000).toFixed(2) : '?.??'; }, 40)); const b = s.querySelector('button'); b.onpointerdown = () => send(Math.abs(ms() - d.target)); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); b.onpointerdown(); } }; b.focus(); }
          else if (v.kind === 'odd') { s.innerHTML = `<div class="qf-odd">${Array.from({ length: 25 }, (_, i) => `<button aria-label="Square ${i + 1}" style="background:hsl(${d.hue} 70% ${i === d.at ? 64 : 52}%)"></button>`).join('')}</div>`; s.querySelectorAll('button').forEach((b, i) => { b.onclick = () => send(ms(), i !== d.at); }); }
          else if (v.kind === 'count') choices(`<div class="qf-dots">${d.dots.map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('')}</div>`);
          else if (v.kind === 'sum') choices(`<div class="qf-big mono">${escapeHtml(d.text)}</div>`);
          else if (v.kind === 'ink') choices(`<div class="qf-big" style="color:${INK[d.ink]}">${escapeHtml(d.word)}</div>`);
        }
        return {
          update(v) {
            const k = v.round + v.phase;
            if (k !== key) {
              key = k; clear();
              if (v.phase === 'intro') { sent = false; box.innerHTML = `<div class="qf-intro"><span class="muted">Round ${v.round} of ${v.rounds}</span><div class="h1">${HOW[v.kind][0]}</div><p>${HOW[v.kind][1]}</p></div>${PG.scores(v.score)}`; playTone(520, 'square', 0.08); }
              else if (v.phase === 'go') { box.innerHTML = '<div class="pg-time"></div><div class="qf-play"></div><p class="muted qf-done"></p>'; PG.bar(box.querySelector('.pg-time'), v.ms); play(v); }
              else box.innerHTML = `<div class="h2">${HOW[v.kind][0]}</div><div class="qf-table">${v.table.map(r => `<div class="lb-row ${r.id === api.me ? 'me' : ''}">${api.chip(r.id)}<span class="grow"></span><span class="mono">${unit(v.kind, r.value)}</span><b class="mono">+${r.pts}</b></div>`).join('')}</div>`;
            }
            const done = box.querySelector('.qf-done'); if (done) done.textContent = `${v.done.length} of ${api.players().length} done`;
          },
          destroy: clear
        };
      }
    };
