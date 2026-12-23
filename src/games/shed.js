    /* ---------- party game: Colour Clash ---------- */
    PartyGames.shed = (() => {
      // four suits: a colour and a shape each. tones: card, then the rings of its symbol from the outside in
      const SUITS = [
        { name: 'Flame', colour: 'red', tones: ['#ff5f52', '#ff7d68', '#ffa488', '#ffcdb0', '#fff4e6'], deep: ['#ff5f52', '#e2433b', '#b92c33', '#7c1c33', '#0a0d28'] },
        { name: 'Sun', colour: 'yellow', tones: ['#ffbd2e', '#ffcd58', '#ffdc86', '#ffebb8', '#fffbee'], deep: ['#ffbd2e', '#f59f0b', '#cf7a06', '#8a4a12', '#0a0d28'] },
        { name: 'Leaf', colour: 'green', tones: ['#2fc98a', '#58d8a2', '#8ae6bf', '#c0f2dc', '#f1fff8'], deep: ['#2fc98a', '#12a86c', '#0b8059', '#0c5147', '#0a0d28'] },
        { name: 'Moon', colour: 'purple', tones: ['#9a7cff', '#af97ff', '#c6b5ff', '#dfd5ff', '#f8f5ff'], deep: ['#9a7cff', '#7a58ee', '#5a3cc4', '#38277f', '#0a0d28'] }
      ];
      const SHAPES = [
        'M54 3C58 24 86 36 86 63A36 35 0 0 1 14 63C14 47 24 40 29 25C38 31 42 38 43 47C51 36 55 22 54 3Z',
        'M' + Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, r = i % 2 ? 35 : 49; return (50 + r * Math.sin(a)).toFixed(1) + ' ' + (50 - r * Math.cos(a)).toFixed(1); }).join('L') + 'Z',
        'M91 9C95 60 76 91 40 91C22 91 9 78 9 60C9 24 42 5 91 9Z',
        'M60 5A46 46 0 1 0 95 67A37 37 0 0 1 60 5Z'
      ];
      // our own chunky numbers, drawn as strokes in a 40 by 60 box
      const DIGITS = ['M20 5a15 15 0 0 1 15 15v20a15 15 0 0 1-30 0V20A15 15 0 0 1 20 5z', 'M9 15L23 5v50', 'M5 19a15 14 0 0 1 30 0c0 13-29 21-30 36h31', 'M6 5h28L20 24a15.5 15.5 0 1 1-15 20', 'M28 55V5L4 40h33', 'M33 5H9L7 27c4-4 8-5 13-5a15 16.5 0 1 1-15 22', 'M27 5C13 13 5 26 5 40a15 15 0 1 0 15-15c-6 0-11 3-14 9', 'M4 5h32L16 55', 'M20 5a12 11.5 0 1 1 0 23a12 11.5 0 0 1 0-23zM20 28a15 13.5 0 1 1 0 27a15 13.5 0 0 1 0-27z', 'M13 55C27 47 35 34 35 20a15 15 0 1 0-15 15c6 0 11-3 14-9'];
      const NAVY = '#0a0d28', RAIN = ['#ff5f52', '#ffbd2e', '#2fc98a', '#9a7cff'];
      const shape = (c, x, y, size, fill, more = '') => `<path d="${SHAPES[c]}" fill="${fill}" transform="translate(${x} ${y}) scale(${size / 100}) translate(-50 -50)" ${more}/>`;
      const line = (d, w = 9, col = NAVY, more = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
      const GLYPH = {
        skip: line('M9 47C11 14 41 14 44 38', 7.5) + line('M35 32l9.5 8.5 7-11', 7.5) + `<circle cx="27" cy="48" r="5.5" fill="${NAVY}"/>`,
        back: line('M46 53H24a14.5 14.5 0 0 1 0-29h20', 7.5) + line('M35 13l11 11-11 11', 7.5),
        two: line('M9 36h17M17.5 27.5v17', 7.5) + line(DIGITS[2], 10.5, NAVY, 'transform="translate(31 14) scale(.72)"'),
        pick: [[19, 22], [42, 22], [19, 46], [42, 46]].map(([x, y], i) => shape(i, x, y, 21, RAIN[i], `stroke="${NAVY}" stroke-width="13" stroke-linejoin="round" paint-order="stroke"`)).join(''),
        swap: line('M10 25h34M35 15l10 10-10 10', 7.5) + line('M46 48H12M21 38L11 48l10 10', 7.5)
      };
      const NAMES = { skip: 'Skip', back: 'Turn back', two: 'Plus two', pick: 'Pick a colour', swap: 'Swap' };
      const HELP = { skip: 'The next player misses a turn.', back: 'Play goes the other way.', two: 'Next player adds another Plus two, or draws them all.', pick: 'Goes on anything. You choose the colour.', swap: 'Choose a colour, then trade hands with someone.' };
      const nameOf = c => c.c === 4 ? `Rainbow ${NAMES[c.v]}` : `${SUITS[c.c].name} ${NAMES[c.v] || c.v}`;
      const svg = (inner, bg) => `<svg viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="140" fill="${bg}"/>${inner}</svg>`;
      function face(card) {
        if (card.c === 4) return svg([[126, RAIN[0]], [102, RAIN[1]], [78, RAIN[2]], [54, RAIN[3]], [30, NAVY]].map(([r, f]) => `<circle cx="100" cy="140" r="${r * .8}" fill="${f}"/>`).join('') + `<g transform="translate(4 2)">${GLYPH[card.v]}</g>`, '#fff7e8');
        const s = SUITS[card.c], num = typeof card.v === 'number', t = num ? s.tones : s.deep;
        const y = num ? 122 - card.v * 4 : 104; // the symbol climbs the card as the number goes up
        const rings = [210, 156, 106, 60].map((size, i) => shape(card.c, 66, y, size, t[i + 1], card.c === 1 ? 'stroke-linejoin="round"' : '')).join('');
        return svg(rings + (num ? line(DIGITS[card.v], 11, NAVY, 'transform="translate(9 9) scale(.92)"') : `<g transform="translate(4 2)">${GLYPH[card.v]}</g>`) + shape(card.c, 24, 83, 25, NAVY), t[0]);
      }
      // the back: two sets of rings running into each other
      const BACK = svg([0, 1].map(k => `<g transform="rotate(${k * 180} 50 70)">${[[78, k ? 3 : 0], [62, -1], [50, k ? 2 : 1], [34, -1], [22, k ? 3 : 0]].map(([r, c]) => `<circle cx="0" cy="0" r="${r}" fill="${c < 0 ? NAVY : RAIN[c]}"/>`).join('')}</g>`).join('') + line('M88 -8L12 148', 9, NAVY) + line('M88 -8L12 148', 3, '#fff7e8'), '#1a1f4d');
      const sym = c => `<svg class="shed-sym" viewBox="0 0 100 100" role="img" aria-label="${SUITS[c].name}">${shape(c, 50, 50, 92, SUITS[c].tones[0], `stroke="${NAVY}" stroke-width="10" stroke-linejoin="round" paint-order="stroke"`)}</svg>`;
      const order = c => c.c * 20 + (typeof c.v === 'number' ? c.v : 10 + ['skip', 'back', 'two', 'pick', 'swap'].indexOf(c.v));
      const tilt = id => (id * 47) % 19 - 9;
      const still = () => document.body.classList.contains('reduce-motion');

      return {
        icon: '🃏', color: '#ff7d68', blurb: 'Match the colour or number. Empty your hand first.',
        art: `<svg viewBox="0 0 160 130"><g transform="translate(24 36) rotate(-16 30 90) scale(.62)"><rect x="-4" y="-4" width="108" height="148" rx="15" fill="${NAVY}"/><rect width="100" height="140" rx="12" fill="#2fc98a"/>${shape(2, 56, 84, 92, '#c0f2dc')}</g><g transform="translate(78 32) rotate(14 30 90) scale(.62)"><rect x="-4" y="-4" width="108" height="148" rx="15" fill="${NAVY}"/><rect width="100" height="140" rx="12" fill="#9a7cff"/>${shape(3, 48, 84, 92, '#dfd5ff')}</g><g transform="translate(47 14) scale(.68)"><rect x="-5" y="-5" width="110" height="150" rx="16" fill="${NAVY}"/><rect width="100" height="140" rx="12" fill="#fff"/>${shape(1, 50, 72, 96, '#ffbd2e')}<circle cx="37" cy="68" r="6" fill="${NAVY}"/><circle cx="63" cy="68" r="6" fill="${NAVY}"/>${line('M36 82q14 13 28 0', 6)}</g></svg>`,
        mount(box, api) {
          box.innerHTML = `<div class="shed">
            <div class="shed-top"><span class="shed-hand-no"></span><span class="shed-clock mono"></span><span class="grow"></span><button class="btn sm ghost shed-help">What the cards do</button></div>
            <div class="shed-seats"></div>
            <div class="shed-table"><div class="shed-glow" aria-hidden="true"></div><div class="shed-way" aria-hidden="true"></div>
              <button class="shed-deck"><span class="shed-card"></span><small></small></button>
              <div class="shed-pile" role="img"></div>
              <div class="shed-now"></div><div class="shed-splash" aria-hidden="true"></div></div>
            <p class="shed-log" role="status"></p>
            <div class="pg-time"></div>
            <div class="shed-say"><p class="shed-prompt" role="status"></p><div class="shed-acts"></div></div>
            <div class="shed-hand" role="group" aria-label="Your hand"></div>
            <div class="shed-over hidden"></div><div class="shed-air" aria-hidden="true"></div></div>`;
          const root = box.firstChild, $q = s => root.querySelector(s), hand = $q('.shed-hand'), over = $q('.shed-over'), pile = $q('.shed-pile'), deck = $q('.shed-deck'), air = $q('.shed-air'), prompt = $q('.shed-prompt'), acts = $q('.shed-acts'), seats = $q('.shed-seats');
          deck.firstChild.innerHTML = BACK;
          let v = null, cur = null, picking = null, overKey = '', turnKey = '', handEnd = 0, timers = [], reasonT = 0;
          const btns = new Map(); // card id -> its button, kept between updates so focus stays put
          const later = (ms, fn) => timers.push(setTimeout(fn, ms));
          const who = id => { const p = api.player(id); return p ? p.name : 'Someone'; };
          const you = id => id === api.me ? 'You' : who(id), them = id => id === api.me ? 'you' : who(id);
          const myTurn = () => !!api.me && v.phase === 'play' && v.turn === api.me;
          const tune = (...n) => n.forEach((f, i) => later(i * 90, () => playTone(f, 'triangle', 0.14)));

          /* ----- cards in flight ----- */
          const rect = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: el.offsetWidth }; };
          const seatEl = id => id === api.me ? hand : [...seats.children].find(s => s.dataset.id === id);
          const spot = id => { const s = seatEl(id); if (!s) return rect(deck); return id === api.me ? { ...rect(s), w: 84 } : { ...rect(s.querySelector('.shed-backs')), w: 34 }; };
          function fly(from, to, html, { delay = 0, spin = 0, reveal } = {}) {
            if (still() || !air.animate || document.hidden) return;
            const base = air.getBoundingClientRect(), el = document.createElement('div'), w = 100;
            el.className = 'shed-card shed-fly'; el.innerHTML = html; air.appendChild(el);
            if (reveal) reveal.style.visibility = 'hidden';
            const at = (r, turn, lift = 0) => `translate(${r.x - base.left - w / 2}px, ${r.y - base.top - w * .7 - lift}px) scale(${r.w / w}) rotate(${turn}deg)`;
            const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: Math.max(from.w, to.w) * 1.08 };
            const a = el.animate([{ transform: at(from, 0) }, { transform: at(mid, spin / 2, 26), offset: .55 }, { transform: at(to, spin) }], { duration: 360, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
            const end = () => { el.remove(); if (reveal) reveal.style.visibility = ''; };
            a.onfinish = end; a.oncancel = end; later(delay + 700, end); // a tab in the background may never finish
          }

          /* ----- things you can do ----- */
          function reason(card) {
            if (v.phase !== 'play') return 'Not yet. The hand is about to start.';
            if (!myTurn()) return `Wait for your turn. It’s ${escapeHtml(who(v.turn))}’s go.`;
            if (v.drew != null) return 'You’ve drawn, so you can only play the card you just picked up.';
            if (v.stack) return `Only a Plus two will do here. Or draw ${v.stack}.`;
            return `${nameOf(card)} doesn’t match. You need ${need()}.`;
          }
          function need() { const t = v.pile[v.pile.length - 1]; return `a ${sym(v.colour)} ${SUITS[v.colour].colour} card${t.c === 4 ? '' : ` or any ${typeof t.v === 'number' ? t.v : NAMES[t.v]}`}`; }
          function tap(id) {
            const card = v.mine.find(c => c.id === id), b = btns.get(id); setCur(id);
            if (!v.can.includes(id)) {
              b.classList.remove('shake'); b.offsetWidth; b.classList.add('shake'); playTone(150, 'square', 0.08);
              prompt.innerHTML = reason(card); prompt.classList.add('no'); clearTimeout(reasonT); reasonT = setTimeout(() => { if (v) say(); }, 2600); return;
            }
            if (card.c !== 4) return api.act({ t: 'play', card: id });
            picking = { card, who: null }; pickStep();
          }
          const draw = () => { if (myTurn() && v.drew == null) { deck.classList.remove('dip'); deck.offsetWidth; deck.classList.add('dip'); api.act({ t: 'draw' }); } };
          function closePick(refocus) { if (!picking) return; const b = btns.get(picking.card.id); picking = null; overKey = ''; over.classList.add('hidden'); over.innerHTML = ''; if (refocus && b) b.focus({ preventScroll: true }); }
          function pickStep() {
            const swap = picking.card.v === 'swap' && v.mine.length > 1, rest = v.seats.filter(s => s.id !== api.me);
            if (swap && rest.length === 1) picking.who = rest[0].id;
            const askWho = swap && !picking.who;
            over.className = 'shed-over pick'; overKey = 'pick';
            over.innerHTML = `<div class="shed-sheet" role="dialog" aria-label="${askWho ? 'Swap hands with' : 'Pick a colour'}"><div class="h2">${askWho ? 'Swap hands with…' : 'Pick a colour'}</div>
              <div class="${askWho ? 'shed-who' : 'shed-colours'}">${askWho ? rest.map(s => `<button class="btn lg" data-who="${s.id}">${api.chip(s.id)}<span class="muted">${s.n} card${s.n === 1 ? '' : 's'}</span></button>`).join('') : SUITS.map((s, i) => { const n = v.mine.filter(c => c.c === i).length; return `<button data-c="${i}" style="--s:${s.tones[0]}">${sym(i)}<b>${s.colour[0].toUpperCase() + s.colour.slice(1)}</b><small>${swap ? s.name : `you have ${n}`}</small></button>`; }).join('')}</div>
              <button class="btn ghost" data-x>Go back</button></div>`;
            over.querySelector('button').focus({ preventScroll: true });
          }
          over.onclick = e => {
            const b = e.target.closest('button'); if (!picking) return;
            if (!b) { if (e.target === over) closePick(true); return; }
            if (b.dataset.who) { picking.who = b.dataset.who; return pickStep(); }
            const p = picking; closePick(!b.dataset.c); if (b.dataset.c) api.act({ t: 'play', card: p.card.id, colour: +b.dataset.c, who: p.who });
          };
          deck.onclick = draw;
          acts.onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t; if (t === 'draw') draw(); else api.act({ t, who: b.dataset.who }); };
          hand.onclick = e => { const b = e.target.closest('.shed-slot'); if (b) tap(+b.dataset.id); };
          hand.addEventListener('focusin', e => { const b = e.target.closest('.shed-slot'); if (b) setCur(+b.dataset.id); });
          $q('.shed-help').onclick = () => { if (overKey === 'help') { overKey = ''; show(); } else if (!picking && v.phase === 'play') { overKey = 'help'; over.className = 'shed-over pick'; over.innerHTML = `<div class="shed-sheet">${legend()}<button class="btn primary" data-close>Got it</button></div>`; const b = over.querySelector('[data-close]'); b.onclick = () => { overKey = ''; show(); $q('.shed-help').focus(); }; b.focus({ preventScroll: true }); } };
          function setCur(id) { cur = id; for (const [k, b] of btns) b.tabIndex = k === id ? 0 : -1; }
          function key(e) {
            const t = e.target;
            if (!v || !api.me || currentTab !== 'party' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || document.querySelector('.modal:not(.hidden)')) return;
            const k = e.key.toLowerCase(), step = { arrowleft: -1, arrowright: 1 }[k];
            if (k === 'escape' && picking) return closePick(true);
            if (overKey) { if (step) { const l = [...over.querySelectorAll('button')], i = l.indexOf(document.activeElement); if (l.length) { e.preventDefault(); l[(i + step + l.length) % l.length].focus(); } } return; }
            if (e.repeat && !step) return;
            if (step) {
              const l = [...hand.children]; if (!l.length) return; e.preventDefault();
              const i = l.indexOf(document.activeElement), first = v.can.length ? btns.get(v.can.slice().sort((a, b) => l.indexOf(btns.get(a)) - l.indexOf(btns.get(b)))[0]) : l[0];
              const b = i < 0 ? first : l[Math.max(0, Math.min(l.length - 1, i + step))]; b.focus({ preventScroll: true }); reach(b);
            } else if (k === 'd') draw();
            else if (k === 'k' && v.drew != null) api.act({ t: 'pass' });
            else if (k === 'l') api.act({ t: 'say' });
            else if (k === 'c') { const r = v.seats.find(s => s.id !== api.me && s.risk && s.risk.open); if (r) api.act({ t: 'catch', who: r.id }); }
          }
          document.addEventListener('keydown', key);

          /* ----- drawing the table ----- */
          const reach = b => { const l = b.offsetLeft - hand.clientWidth / 2 + b.offsetWidth / 2; hand.scrollTo({ left: l, behavior: still() ? 'auto' : 'smooth' }); };
          function fan() { // as spread out as fits, but never less than a finger's width showing
            const n = hand.children.length; if (!n) return;
            const w = hand.firstChild.offsetWidth, room = hand.clientWidth - 16, step = Math.max(44, Math.min(w * .8, (room - w) / Math.max(1, n - 1)));
            const fits = step * (n - 1) + w <= room + 1, bend = fits ? Math.min(3, 26 / n) : 0;
            hand.style.setProperty('--lap', step - w + 'px');
            [...hand.children].forEach((b, i) => { const x = i - (n - 1) / 2; b.style.setProperty('--r', (x * bend).toFixed(2) + 'deg'); b.style.setProperty('--y', (fits ? Math.min(26, x * x * bend * .35) : 0).toFixed(1) + 'px'); });
          }
          function drawHand() {
            if (!v.mine) { hand.innerHTML = `<p class="muted shed-watch">You’re watching this one. Everyone’s cards stay secret, and you can play in the next game.</p>`; return []; }
            const cards = [...v.mine].sort((a, b) => order(a) - order(b) || a.id - b.id), had = document.activeElement && hand.contains(document.activeElement) ? [...hand.children].indexOf(document.activeElement) : -1, fresh = [];
            for (const [id, b] of btns) if (!cards.some(c => c.id === id)) { b.remove(); btns.delete(id); }
            cards.forEach((c, i) => {
              let b = btns.get(c.id);
              if (!b) { b = document.createElement('button'); b.dataset.id = c.id; b.innerHTML = `<span class="shed-card">${face(c)}</span>`; btns.set(c.id, b); fresh.push(b); }
              const can = v.can.includes(c.id); b.className = 'shed-slot' + (can ? ' can' : myTurn() ? ' cant' : '') + (v.drew === c.id ? ' drew' : '') + (b.classList.contains('shake') ? ' shake' : '');
              b.setAttribute('aria-label', nameOf(c) + (can ? ', you can play this' : ''));
              if (NAMES[c.v]) b.title = `${NAMES[c.v]}: ${HELP[c.v]}`;
              if (hand.children[i] !== b) hand.insertBefore(b, hand.children[i] || null);
            });
            if (!btns.has(cur)) cur = cards.length ? cards[Math.min(Math.max(had, 0), cards.length - 1)].id : null;
            setCur(cur); fan();
            if (had >= 0 && !hand.contains(document.activeElement) && btns.get(cur)) btns.get(cur).focus({ preventScroll: true });
            return fresh;
          }
          function drawSeats() {
            const i = v.seats.findIndex(s => s.id === api.me), list = i < 0 ? v.seats : [...v.seats.slice(i + 1), ...v.seats.slice(0, i)], mid = (list.length - 1) / 2; // in playing order, starting after you
            seats.style.setProperty('--n', list.length);
            seats.innerHTML = list.map((s, k) => { const p = api.player(s.id), shown = Math.min(s.n, 7); return `<div class="shed-seat ${v.turn === s.id ? 'on' : ''} ${s.n === 1 && v.phase === 'play' ? 'one' : ''}" data-id="${s.id}" style="--c:${p ? PLAYER_COLORS[p.color] : 'var(--accent)'};--drop:${Math.round((k - mid) ** 2 * (list.length > 2 ? 7 : 0))}px">
              <div class="shed-backs" aria-hidden="true">${Array.from({ length: shown }, (_, j) => `<span class="shed-card" style="--r:${(j - (shown - 1) / 2) * 9}deg">${BACK}</span>`).join('')}</div>
              <b class="shed-n" aria-label="${s.n} card${s.n === 1 ? '' : 's'}">${s.n}</b>
              <div class="shed-name"><i>${p ? escapeHtml(p.avatar) : ''}</i><span>${escapeHtml(who(s.id))}</span></div>
              <small>${s.said && s.n === 1 ? 'Last card!' : s.auto ? 'Away' : v.turn === s.id ? 'Playing…' : `${v.score[s.id] || 0} pts`}</small></div>`; }).join('');
          }
          function say() {
            prompt.classList.remove('no');
            const me = v.seats.find(s => s.id === api.me), mine = myTurn();
            root.classList.toggle('mine', mine);
            prompt.innerHTML = v.phase !== 'play' ? '' : !mine ? `${escapeHtml(who(v.turn))}’s turn${me && v.turn !== api.me && !v.stack ? `<span class="muted"> · ${me.n} card${me.n === 1 ? '' : 's'} left in your hand</span>` : ''}`
              : v.drew != null ? '<b>It fits!</b> Play the card you drew, or keep it.'
              : v.stack ? v.can.length ? `<b>Your turn.</b> Add a Plus two to pass it on, or draw ${v.stack}.` : `<b>Your turn.</b> No Plus two, so draw ${v.stack}.`
              : v.can.length ? `<b>Your turn.</b> Play ${need()}.` : '<b>Your turn.</b> Nothing fits, so draw a card.';
            const on = document.activeElement && acts.contains(document.activeElement) && document.activeElement.dataset.t;
            const b = (t, label, cls = '', more = '') => `<button class="btn ${cls}" data-t="${t}" ${more}>${label}</button>`;
            acts.innerHTML = !me || v.phase !== 'play' ? '' :
              (me.risk ? b('say', 'Last card!', 'lg shed-last') : '') + v.seats.filter(s => s.id !== api.me && s.risk && s.risk.open).map(s => b('catch', `Catch ${escapeHtml(who(s.id))}!`, 'lg shed-catch', `data-who="${s.id}"`)).join('') +
              (me.auto ? b('back', 'I’m back', 'primary') : '') +
              (mine && v.drew != null ? b('pass', 'Keep it') : mine ? b('draw', v.stack ? `Draw ${v.stack}` : 'Draw', v.can.length ? '' : 'primary') : '');
            if (on) { const n = acts.querySelector(`[data-t="${on}"]:not(:disabled)`); if (n) n.focus({ preventScroll: true }); }
          }
          const plural = n => `${n} card${n === 1 ? '' : 's'}`;
          function story(l) {
            const by = you(l.by), late = l.late ? 'Time’s up. ' : '';
            switch (l.t) {
              case 'play': { const n = nameOf(l.card), s = l.card.v; return `${by} played ${n}.` + (s === 'skip' || (s === 'back' && l.to) ? ` ${you(l.to)} miss${l.to === api.me ? '' : 'es'} a turn.` : s === 'back' ? ' Play turns round.' : s === 'two' && l.to ? ` ${l.stack} to draw for ${them(l.to)}, unless there’s another Plus two.` : l.card.c === 4 ? ` The colour is ${SUITS[l.colour].colour}.${l.to ? ` ${by} swapped hands with ${them(l.to)}.` : ''}` : ''); }
              case 'draw': return `${late}${by} drew a card.`;
              case 'took': return `${late}${by} drew ${plural(l.n)}.`;
              case 'keep': return `${by} kept the card.`;
              case 'none': return `No cards left to draw, so ${them(l.by)} passed.`;
              case 'said': return `${by} said “Last card!”`;
              case 'caught': return `${by} caught ${them(l.to)}! ${you(l.to)} forgot to say “Last card!” and drew ${plural(l.n)}.`;
              default: return 'First to empty their hand wins.';
            }
          }
          function splash(text, c) { const s = $q('.shed-splash'); s.innerHTML = `<b style="--s:${c == null ? '#fff7e8' : SUITS[c].tones[0]}">${text}</b>`; }
          const legend = () => `<div class="shed-legend">${[{ c: 0, v: 'skip' }, { c: 1, v: 'back' }, { c: 2, v: 'two' }, { c: 4, v: 'pick' }, { c: 4, v: 'swap' }].map(c => `<div><span class="shed-card">${face(c)}</span><p><b>${NAMES[c.v]}</b><br>${HELP[c.v]}</p></div>`).join('')}</div><p class="muted">Down to one card? Press “Last card!” before someone catches you, or you draw two.</p>`;
          // the cover over the table: before a hand, and the scores after it
          function show() {
            const k = v.phase + v.hand;
            if (picking && (!v.can.includes(picking.card.id) || (picking.who && !v.seats.some(s => s.id === picking.who)))) closePick();
            if (picking || k === overKey || (overKey === 'help' && v.phase === 'play')) return;
            overKey = v.phase === 'play' ? '' : k;
            const win = v.table ? v.table.filter(r => r.place === 1).map(r => you(r.id)) : [];
            if (v.phase === 'play') { over.className = 'shed-over hidden'; over.innerHTML = ''; }
            else if (v.phase === 'deal') { over.className = 'shed-over'; over.innerHTML = `<div class="shed-sheet"><div class="h1">Hand ${v.hand} of ${v.hands}</div><p>Match the top card by colour or number. First to empty their hand wins.</p>${v.hand === 1 ? legend() : ''}</div>`; }
            else if (v.phase === 'won') { over.className = 'shed-over won'; over.innerHTML = `<div class="shed-sheet"><div class="h1">${v.why === 'out' ? `${escapeHtml(win[0])} ${win[0] === 'You' ? 'win' : 'wins'} the hand!` : v.why === 'time' ? 'Time’s up!' : 'No cards left!'}</div>${v.why === 'out' ? '' : '<p>Fewest cards left wins the hand.</p>'}</div>`; tune(...(win.includes('You') ? [523, 659, 784, 1047] : [523, 440])); }
            else {
              over.className = 'shed-over'; over.innerHTML = `<div class="shed-sheet"><div class="h2">${v.final ? 'Final scores' : `Scores after hand ${v.hand} of ${v.hands}`}</div><div class="shed-table-rows">${v.table.map(r => `<div class="lb-row ${r.id === api.me ? 'me' : ''}"><b class="mono">${r.place}</b>${api.chip(r.id)}<span class="grow"></span><span class="muted">${r.left ? plural(r.left) + ' left' : 'All gone'}</span><b class="mono">+${r.pts}</b><b class="mono shed-sum">${v.score[r.id]}</b></div>`).join('')}</div><p class="muted">${v.final ? 'Level on points? Fewest cards left over wins.' : 'The next hand starts in a moment.'}</p><div class="pg-time"></div></div>`;
              PG.bar(over.querySelector('.pg-time'), v.ms, v.wait);
            }
          }
          const clock = setInterval(() => { if (!v) return; const s = Math.max(0, Math.round((handEnd - Date.now()) / 1000)); $q('.shed-clock').textContent = v.phase === 'play' ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left` : ''; $q('.shed-clock').classList.toggle('low', s < 60); }, 500);
          const ro = window.ResizeObserver && new ResizeObserver(fan); if (ro) ro.observe(hand);

          return {
            update(nv) {
              const was = v, news = !was || was.last.n !== nv.last.n, l = nv.last, topCard = nv.pile[nv.pile.length - 1];
              const landed = was && was.pile[was.pile.length - 1].id !== topCard.id && nv.phase !== 'deal';
              const held = landed && btns.get(topCard.id), from = landed && (held ? rect(held.firstChild) : l.by && spot(l.by));
              const before = was ? Object.fromEntries(was.seats.map(s => [s.id, s.n])) : {};
              v = nv; if (v.handMs != null) handEnd = Date.now() + v.handMs;
              root.style.setProperty('--now', SUITS[v.colour].tones[0]);
              $q('.shed-hand-no').textContent = `Hand ${v.hand} of ${v.hands}`;
              if (!was || was.colour !== v.colour) { $q('.shed-glow').innerHTML = `<svg viewBox="0 0 100 100">${[100, 74, 48, 24].map(s => shape(v.colour, 50, 50, s, SUITS[v.colour].tones[0], 'opacity=".2"')).join('')}</svg>`; }
              $q('.shed-now').innerHTML = `${sym(v.colour)}<b>${SUITS[v.colour].colour[0].toUpperCase() + SUITS[v.colour].colour.slice(1)}</b>${v.stack ? `<em>Draw ${v.stack}</em>` : ''}`;
              if (!was || was.dir !== v.dir || was.seats.length !== v.seats.length) $q('.shed-way').innerHTML = v.seats.length > 2 ? '<i></i>'.repeat(5) : '';
              $q('.shed-way').classList.toggle('left', v.dir < 0);
              drawSeats();
              deck.disabled = !myTurn() || v.drew != null; deck.lastChild.textContent = v.deck; deck.classList.toggle('empty', !v.deck); deck.classList.toggle('go', myTurn() && !v.can.length && v.drew == null);
              deck.setAttribute('aria-label', `Draw pile, ${plural(v.deck)}`);
              pile.innerHTML = v.pile.map(c => `<span class="shed-card" style="--r:${tilt(c.id)}deg">${face(c)}</span>`).join(''); pile.setAttribute('aria-label', `Top card: ${nameOf(topCard)}. Colour: ${SUITS[v.colour].colour}`);
              const fresh = drawHand();
              if (news) $q('.shed-log').textContent = story(l);
              const turned = turnKey !== v.phase + v.turnNo;
              if (turned) {
                turnKey = v.phase + v.turnNo; clearTimeout(reasonT);
                const bar = root.querySelector(':scope > .pg-time'); bar.classList.remove('low'); if (v.phase === 'play' && v.wait > 2000) PG.bar(bar, v.ms, v.wait); else bar.innerHTML = '';
                if (myTurn()) {
                  tune(660, 880); prompt.classList.remove('pop'); prompt.offsetWidth; prompt.classList.add('pop');
                  const n = v.turnNo; later(v.ms - 5000, () => { if (v.turnNo === n && myTurn()) { bar.classList.add('low'); tune(440, 440); } });
                  const f = hand.querySelector('.can'); if (f) reach(f);
                }
              }
              say(); show();
              if (!was) return;

              // what just happened: cards fly, and the big moments get a word on the table
              const count = id => (v.seats.find(s => s.id === id) || {}).n || 0;
              if (landed && from) { fly(from, rect(pile), face(topCard), { spin: tilt(topCard.id), reveal: pile.lastChild }); playTone(typeof topCard.v === 'number' ? 300 + topCard.v * 35 : 240, 'triangle', 0.1); }
              const swapped = news && l.t === 'play' && l.card.v === 'swap' && l.to;
              if (swapped) for (const [a, b] of [[l.by, l.to], [l.to, l.by]]) for (let i = 0; i < Math.min(5, count(b)); i++) fly(spot(a), spot(b), BACK, { delay: 250 + i * 60 });
              else {
                const dealt = v.phase === 'deal' && was.phase !== 'deal';
                v.seats.forEach((s, k) => { const n = dealt ? 7 : s.n - (before[s.id] || 0); if (s.id !== api.me && n > 0 && !(was.phase !== 'play' && !dealt)) for (let i = 0; i < Math.min(n, 7); i++) fly(rect(deck), spot(s.id), BACK, { delay: i * 80 + k * 20 }); });
                fresh.forEach((b, i) => fly(rect(deck), rect(b.firstChild), b.firstChild.innerHTML, { delay: i * 80, reveal: b.firstChild }));
                if (fresh.length && !dealt) { playTone(200, 'sine', 0.12); reach(fresh[0]); }
              }
              if (!news) return;
              if (l.t === 'play' && typeof l.card.v !== 'number' && v.phase === 'play') { splash(l.card.v === 'pick' ? SUITS[l.colour].colour + '!' : l.card.v === 'two' ? `+${l.stack}` : NAMES[l.card.v] + '!', l.colour); tune(...({ skip: [500, 700], back: [600, 450], two: [300, 250], pick: [520, 660, 780], swap: [400, 600, 400] })[l.card.v]); }
              else if (l.t === 'caught') { splash('Caught!'); tune(700, 350); const s = seatEl(l.to); if (s) { s.classList.remove('shake'); s.offsetWidth; s.classList.add('shake'); } }
              else if (l.t === 'said') { splash('Last card!'); tune(880, 1100); }
            },
            destroy() { timers.forEach(clearTimeout); clearTimeout(reasonT); clearInterval(clock); if (ro) ro.disconnect(); document.removeEventListener('keydown', key); }
          };
        }
      };
    })();
