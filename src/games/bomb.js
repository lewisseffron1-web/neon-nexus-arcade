    /* ---------- party game: Word Bomb (rules: lib/party/bomb.js) ---------- */
    PartyGames.bomb = {
      icon: '💣', color: '#ff8a3d', blurb: 'Find a word before the bomb goes off.',
      art: '<svg viewBox="0 0 160 130"><path d="M104 38c6-20 22-24 34-14" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M140 4l4 12 12-3-7 11 10 8-13 2-1 13-9-10-11 6 4-12-11-7 13-3z" fill="#fff"/><rect x="84" y="26" width="28" height="20" rx="5" transform="rotate(32 98 36)" fill="#0a0d28"/><circle cx="72" cy="78" r="46" fill="#0a0d28"/><path d="M40 70a34 34 0 0 1 22-24" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><text x="72" y="93" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="38" fill="#fff">ST</text></svg>',
      mount(box, api) {
        const AZ = 'abcdefghilmnoprstu', phone = () => innerWidth <= 860, still = () => document.body.classList.contains('reduce-motion');
        box.innerHTML = `<div class="bomb-game"><p class="bomb-hint" role="status"></p>
          <div class="bomb-arena"><div class="bomb-arrow"></div><div class="bomb-ball"><div class="bomb-body"><svg viewBox="0 0 120 120" aria-hidden="true"><path d="M84 30c4-14 14-18 24-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path class="bomb-spark" d="M108 4l3 9 9-2-5 8 7 6-9 1-1 10-7-7-8 4 3-9-8-5 9-2z" fill="#fff"/><rect x="68" y="20" width="22" height="16" rx="4" transform="rotate(32 79 28)" fill="#0a0d28"/><circle cx="58" cy="66" r="46" fill="#0a0d28"/><path d="M24 58a35 35 0 0 1 20-23" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/></svg><b class="bomb-letters"></b></div></div><div class="bomb-seats"></div>
          <div class="bomb-bang" aria-hidden="true"><svg viewBox="-100 -100 200 200"><path d="M0-98 20-55 62-76 54-30 98-22 66 8 92 48 46 46 34 92 0 62-34 92-46 46-92 48-66 8-98-22-54-30-62-76-20-55z" fill="#fff"/><path d="M0-68 15-38 44-52 38-20 68-14 45 7 62 34 31 31 23 62 0 42-23 62-31 31-62 34-45 7-68-14-38-20-44-52-15-38z" fill="#ffd23f"/></svg><b>BANG!</b></div></div>
          <div class="bomb-live"><span class="bomb-word"></span><span class="bomb-why" role="alert"></span></div>
          <form class="bomb-form"><input class="field bomb-in" aria-label="Your word" maxlength="30" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="btn primary">Enter</button></form>
          <div class="bomb-az" role="img"></div></div>`;
        const $b = c => box.querySelector('.bomb-' + c), game = $b('game'), arena = $b('arena'), inp = $b('in'), word = $b('word'), why = $b('why');
        let v = null, lit = 0, ticker = 0, whyTimer = 0, angle = 0, sent = '', busy = false, again = false, dead = false;
        const mine = () => !!v && v.phase === 'play' && v.turn === api.me;
        const name = id => id === api.me ? 'You' : (api.player(id) || { name: 'Someone' }).name;
        const heart = n => n + (n === 1 ? ' heart' : ' hearts');
        const norm = s => s.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '');
        const mark = (w, p) => { const i = p ? w.indexOf(p) : -1; return i < 0 ? escapeHtml(w) : escapeHtml(w.slice(0, i)) + '<mark>' + escapeHtml(p) + '</mark>' + escapeHtml(w.slice(i + p.length)); };
        function live(w) {
          why.textContent = ''; word.classList.remove('bad');
          word.innerHTML = w ? mark(w, v.prompt) : v.last ? `<small>${escapeHtml(name(v.last.id))}</small> ${mark(v.last.w, v.last.prompt)}${v.last.bonus ? ' <small>every letter used: +1 heart</small>' : ''}` : '';
          $b('body').classList.toggle('hit', !!w && !!v.prompt && w.includes(v.prompt));
        }
        // one message at a time, so they arrive in order and never flood the server
        async function type() {
          if (busy) { again = true; return; }
          busy = true;
          do { again = false; await Promise.all([api.act({ t: 'type', w: inp.value }), new Promise(r => setTimeout(r, 110))]); } while (again && mine() && !dead);
          busy = false;
        }
        // the box is never disabled or replaced: on phones that would close the keyboard between turns
        inp.oninput = () => { if (!mine()) { inp.value = ''; return; } live(norm(inp.value)); type(); playTone(1500, 'sine', 0.02, 0.03); };
        box.querySelector('form').onsubmit = e => { e.preventDefault(); inp.focus(); if (!mine() || !norm(inp.value)) return; sent = inp.value; again = false; api.act({ t: 'word', w: sent }); };
        box.querySelector('form .btn').onpointerdown = box.querySelector('form .btn').onmousedown = e => e.preventDefault(); // keeps the keyboard up
        arena.onclick = () => { if (!$b('form').hidden) inp.focus({ preventScroll: true }); };
        // with the keyboard up only half the screen is left, so the game goes to the top of it
        const fit = () => { if (phone() && document.activeElement === inp) setTimeout(() => { if (!dead) box.scrollIntoView({ block: 'start', behavior: 'instant' }); }, 60); };
        inp.onfocus = fit; if (window.visualViewport) visualViewport.addEventListener('resize', fit);
        const keys = e => { if (mine() && /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && box.offsetParent && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) inp.focus(); };
        document.addEventListener('keydown', keys);

        // ticks faster and swells the longer it burns. That's all anyone knows: the server keeps the real time to itself
        function tick() {
          ticker = 0; if (dead || !v || v.phase !== 'play') return;
          const heat = Math.min(1, (performance.now() - lit) / v.longest);
          game.style.setProperty('--heat', heat.toFixed(3));
          if (box.offsetParent) {
            playTone(heat > 0.5 ? 1250 : 950, 'square', 0.03, 0.035 + heat * 0.05);
            if (!still()) $b('body').animate([{ transform: `scale(${1.05 + heat * 0.07})` }, { transform: 'none' }], { duration: 130 });
          }
          ticker = setTimeout(tick, 900 - 740 * heat);
        }
        function hint() {
          const p = v.prompt.toUpperCase(), out = api.me && !(v.hearts[api.me] > 0), t = escapeHtml(name(v.turn)), say = api.me ? '' : 'Watching. ';
          if (v.phase === 'intro') return v.turn === api.me ? '<b>You go first.</b> Type a word that has the bomb’s letters in it.' : `${t} goes first. On your turn, type a word with the bomb’s letters in it.`;
          if (v.phase === 'over') return `<b>${v.turn === api.me ? 'You win!' : t + ' wins!'}</b>`;
          if (v.phase === 'bang') return v.bang.id === api.me ? `<b>${v.bang.left ? `Too slow! You have ${heart(v.bang.left)} left.` : 'You’re out of hearts. Stay and watch!'}</b>` : `<b>${escapeHtml(name(v.bang.id))}</b> ${v.bang.left ? `lost a heart. ${v.bang.left} left.` : 'is out!'}`;
          if (mine()) return `<b>Your turn! Type a word with ${p} in it.</b>`;
          return `${say}${t} needs a word with <b>${p}</b>.${out ? ' You’re out.' : v.next === api.me ? ' <b>You’re next!</b>' : ''}`;
        }
        function seats() {
          const n = v.order.length, first = Math.max(0, v.order.indexOf(api.me)), W = arena.clientWidth, H = arena.clientHeight;
          $b('seats').innerHTML = v.order.map((id, i) => {
            const p = api.player(id), h = v.hearts[id], a = Math.PI / 2 + (i - first) / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), on = v.turn === id && v.phase !== 'bang';
            if (on) { const to = Math.atan2(y * H, x * W) * 180 / Math.PI + 90; angle += ((to - angle) % 360 + 540) % 360 - 180; }
            return !p ? '' : `<div class="bomb-seat ${on ? 'on' : ''} ${h ? '' : 'out'} ${v.bang && v.bang.id === id ? 'hurt' : ''}" style="--c:${PLAYER_COLORS[p.color]};left:${50 + x * 40}%;top:${50 + y * (H < 300 ? 34 : 37)}%" role="img" aria-label="${escapeHtml(p.name)}: ${h ? heart(h) : 'out'}${on ? ', has the bomb' : ''}"><i>${escapeHtml(p.avatar)}</i><b>${escapeHtml(name(id))}</b><span>${h ? '♥'.repeat(h) : 'Out'}</span></div>`;
          }).join('');
          $b('arrow').style.transform = `rotate(${angle}deg)`;
        }
        return {
          update(d) {
            const old = v, turned = !old || old.turns !== d.turns, wasMine = mine(); v = d; lit = performance.now() - d.lit;
            game.dataset.phase = d.phase;
            $b('letters').textContent = d.phase === 'intro' ? '?' : d.prompt.toUpperCase();
            $b('hint').innerHTML = `<span>${hint()}</span>`;
            const on = api.me && d.hearts[api.me] > 0 && d.phase !== 'over';
            box.querySelector('.bomb-bang b').textContent = d.phase === 'over' ? '👑' : 'BANG!';
            $b('form').hidden = $b('az').hidden = !on; game.classList.toggle('mine', mine());
            if (on) { const got = d.letters[api.me]; $b('az').innerHTML = `<span>Use them all for a heart</span>${[...AZ].map(c => `<i class="${got.includes(c) ? 'got' : ''}">${c.toUpperCase()}</i>`).join('')}`; $b('az').setAttribute('aria-label', `${got.length} of 18 letters used. Use them all for an extra heart.`); }
            inp.placeholder = mine() ? 'Type your word' : 'Wait for your turn';
            seats();
            if (turned || !old || old.phase !== d.phase) {
              if (wasMine || !mine()) inp.value = '';
              if (mine() && !inp.value) inp.value = d.typed; // back after a refresh
              live(d.typed);
              if (old && d.last && turned) { playTone(660, 'triangle', 0.09); setTimeout(() => playTone(d.last.bonus ? 1320 : 880, 'triangle', d.last.bonus ? 0.3 : 0.1), 80); }
              if (mine()) {
                if (navigator.vibrate) navigator.vibrate(60);
                playTone(523, 'square', 0.1); setTimeout(() => playTone(784, 'square', 0.16), 110);
                const a = document.activeElement; if (!(a && a.id === 'party-chat-input' && a.value)) inp.focus({ preventScroll: true }); // not in the middle of a message
              }
            }
            if (old && old.phase !== d.phase && d.phase === 'bang') { if (!isMuted && box.offsetParent) sfxPlay('explode'); if (navigator.vibrate && d.bang.id === api.me) navigator.vibrate([80, 40, 160]); }
            if (old && old.phase !== d.phase && d.phase === 'over') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.2), i * 120));
            if (d.phase === 'play') { if (!ticker) tick(); } else game.style.setProperty('--heat', 0);
          },
          fx(what, d) {
            if (!v || v.phase !== 'play' || d.id !== v.turn) return;
            if (what === 'type' && d.w !== v.typed) { v.typed = d.w; live(d.w); } // (one that turns up late must not wipe the reason)
            if (what === 'bad') {
              v.typed = d.w; live(d.w); word.offsetWidth; word.classList.add('bad'); why.textContent = d.why; playTone(150, 'sawtooth', 0.16);
              clearTimeout(whyTimer); whyTimer = setTimeout(() => { why.textContent = ''; word.classList.remove('bad'); }, 2200);
              if (d.id === api.me && inp.value === sent) inp.select(); // typing again replaces it
            }
          },
          destroy() { dead = true; clearTimeout(ticker); clearTimeout(whyTimer); document.removeEventListener('keydown', keys); if (window.visualViewport) visualViewport.removeEventListener('resize', fit); }
        };
      }
    };

