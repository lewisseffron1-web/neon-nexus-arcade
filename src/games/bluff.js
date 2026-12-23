    /* ---------- party game: Bluff Master ---------- */
    // Fills part of a game only when it has changed, and keeps keyboard focus on buttons marked data-k (Find the Impostor uses it too)
    function talkSet(el, html) {
      if (el.nxHtml === html) return;
      const f = el.contains(document.activeElement) && document.activeElement.dataset.k;
      el.innerHTML = el.nxHtml = html;
      const b = f && el.querySelector(`[data-k="${f}"]`); if (b) b.focus();
    }
    // one line to type in, with room underneath for why it was turned down. It isn't focused if that would interrupt someone's chat message.
    function talkForm(el, send) {
      const form = el.querySelector('form'), input = form.querySelector('input'), chat = $('party-chat-input');
      form.onsubmit = e => { e.preventDefault(); if (!input.value.trim()) return; el.querySelector('.talk-no').textContent = ''; send(input.value); };
      if (!(chat && chat === document.activeElement && chat.value)) input.focus({ preventScroll: true });
    }
    function talkNo(box, text) {
      const el = box.querySelector('.talk-no'); playTone(170, 'triangle', 0.18);
      if (!el) { showToast(text); return; }
      el.textContent = text; const i = box.querySelector('.talk-form input'); if (i) i.select();
    }
    const talkNames = (api, ids) => { const n = ids.map(id => (api.player(id) || Party.member(id) || { name: 'someone who left' }).name); return escapeHtml(n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || ''); };

    PartyGames.bluff = {
      icon: '🤥', color: '#a78bfa', blurb: 'Write a lie, spot the truth, fool your friends.',
      art: '<svg viewBox="0 0 160 130"><circle cx="62" cy="68" r="46" fill="#fff"/><path d="M20 50a44 44 0 0 1 84 0c-22-13-62-13-84 0z" fill="#0a0d28"/><circle cx="48" cy="64" r="6.5" fill="#0a0d28"/><circle cx="78" cy="64" r="6.5" fill="#0a0d28"/><path d="M66 70h72a8 8 0 0 1 0 17H66a8.500 8.500 0 0 1 0-17z" fill="#fff" stroke="#0a0d28" stroke-width="6"/><path d="M44 96q14 10 30 2" stroke="#0a0d28" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M134 66c-2-16 6-24 16-26 0 14-4 22-16 26z" fill="#0a0d28"/></svg>',
      mount(box, api) {
        box.innerHTML = '<div class="row between"><span class="muted bl-round"></span><span class="bl-double"></span></div><div class="pg-time"></div><div class="bl-q"></div><p class="bl-now" aria-live="polite"></p><div class="bl-do"></div><div class="bl-stage" aria-live="polite"></div><div class="bl-list"></div><div class="bl-who"></div>';
        const at = c => box.querySelector('.' + c);
        let key = '', step = '';
        box.onclick = e => { const b = e.target.closest('[data-pick],[data-like]'); if (!b || !api.me) return; playTone(620, 'triangle', 0.07); api.act('pick' in b.dataset ? { t: 'pick', i: +b.dataset.pick } : { t: 'like', i: +b.dataset.like }); };
        const doing = v => {
          const wrote = v.lie !== null, me = api.me;
          if (v.phase === 'write') return !me ? 'You’re watching. They’re all writing a lie to fill the gap.' : wrote ? 'Your lie is in. Waiting for the others.' : 'Fill the gap with a lie your friends will believe.';
          if (v.phase === 'pick') return !me ? 'One of these is true. They’re choosing now.' : v.pick === null ? 'One of these is true. Tap the one you believe.' : 'Locked in. You can change your mind until everyone has picked.';
          if (v.phase === 'reveal') return me ? 'Tap a heart to like the funniest lie.' : 'Who fooled who?';
          return me ? 'Last chance to like the funniest lie.' : 'Scores so far';
        };
        const card = (s, api) => {
          const who = s.picks.length ? `${talkNames(api, s.picks)} believed it` : 'Nobody believed it';
          const what = s.truth ? '<b class="bl-stamp true">✓ The truth</b>' : `<b class="bl-stamp">✗ ${s.house ? 'A lie made up by the game' : 'A lie by ' + talkNames(api, s.by)}</b>`;
          return `<div class="bl-card"><div class="bl-text">${escapeHtml(s.text)}</div><p>${who}</p>${what}</div>`;
        };
        const mine = g => { const parts = [g.truth && 'found the truth', g.fooled && `fooled ${g.fooled}`, g.likes && `${g.likes} ${g.likes > 1 ? 'likes' : 'like'}`].filter(Boolean); return `<div class="bl-card"><div class="bl-text">+${g.points}</div><p>${parts.length ? 'You ' + parts.join(', ') : 'Nothing this time'}</p></div>`; };
        return {
          update(v) {
            const k = v.round + v.phase + v.shown.length, truth = v.shown.find(s => s.truth), talk = v.phase === 'write' && api.me && v.lie === null;
            if (k !== key) {
              key = k; PG.bar(at('pg-time'), v.phase === 'reveal' ? 0 : v.ms, { write: 45000, pick: 30000, sum: 9000 }[v.phase]);
              if (v.phase === 'write') playTone(520, 'square', 0.08);
              if (v.phase === 'pick') playTone(700, 'square', 0.1);
            }
            at('bl-round').textContent = `Question ${v.round} of ${v.rounds}`;
            talkSet(at('bl-double'), v.round === v.rounds ? '<span class="badge warn">Last one: double points</span>' : '');
            const [a, b] = v.q.split('____');
            talkSet(at('bl-q'), `${escapeHtml(a)}<span class="bl-gap ${truth ? 'full' : ''}">${truth ? escapeHtml(truth.text) : '<span class="sr-only">blank</span>'}</span>${escapeHtml(b)}`);
            const now = doing(v); if (at('bl-now').textContent !== now) at('bl-now').textContent = now;
            const form = at('bl-do'), had = form.nxHtml;
            talkSet(form, talk ? `<form class="talk-form" data-n="${v.round}"><input class="field lg" maxlength="40" placeholder="Your lie" aria-label="Your lie" autocomplete="off" enterkeyhint="send"><button class="btn primary lg">Send</button></form><p class="talk-no" role="alert"></p>` : v.phase === 'write' && api.me ? `<div class="bl-mine">${escapeHtml(v.lie)}</div>` : '');
            if (talk && had !== form.nxHtml) talkForm(form, text => api.act({ t: 'lie', text }));
            const last = v.shown[v.shown.length - 1];
            talkSet(at('bl-stage'), v.phase === 'reveal' ? card(last, api) : v.phase === 'sum' && api.me && v.gains[api.me] ? mine(v.gains[api.me]) : '');
            if (v.phase === 'reveal' && step !== k) { step = k; const m = api.me, good = last.truth ? last.picks.includes(m) : last.by.includes(m) && last.picks.length; playTone(300, 'triangle', 0.1); setTimeout(() => { if (key !== k) return; (last.truth ? [523, 659, 784] : good ? [660, 880] : last.picks.includes(m) ? [240, 170] : [330]).forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.16), i * 110)); }, 1100); }
            talkSet(at('bl-list'), v.phase === 'pick'
              ? `<div class="bl-options">${v.options.map((t, i) => i === v.own || !api.me ? `<div class="bl-opt off">${escapeHtml(t)}${i === v.own ? '<small>Yours</small>' : ''}</div>` : `<button class="bl-opt ${v.pick === i ? 'on' : ''}" data-k="p${i}" data-pick="${i}" aria-pressed="${v.pick === i}">${escapeHtml(t)}${v.pick === i ? '<small>✓ Your pick</small>' : ''}</button>`).join('')}</div>`
              : v.phase === 'reveal' || v.phase === 'sum'
                // the one on show joins the list when the next one comes up; its heart is there straight away
                ? v.shown.slice().reverse().map(s => `<div class="bl-row ${s.truth ? 'true' : ''}"><span class="grow"><b>${escapeHtml(s.text)}</b><small>${s === last && v.phase === 'reveal' ? '' : s.truth ? 'The truth' : s.house ? 'Made up by the game' : 'By ' + talkNames(api, s.by)}</small></span>${s.truth ? '' : !api.me || s.i === v.own ? `<span class="bl-heart off">♥ ${s.likes}</span>` : `<button class="bl-heart ${v.like === s.i ? 'on' : ''}" data-k="l${s.i}" data-like="${s.i}" aria-pressed="${v.like === s.i}" aria-label="Like ${escapeHtml(s.text)}. ${s.likes} so far">${v.like === s.i ? '♥' : '♡'} ${s.likes}</button>`}</div>`).join('')
                : '');
            const g = v.gains, total = g ? Object.fromEntries(Object.entries(v.score).map(([id, n]) => [id, n + (g[id] ? g[id].points : 0)])) : v.score;
            talkSet(at('bl-who'), v.phase === 'write' || v.phase === 'pick'
              ? `<div class="bl-done">${api.players().map(p => `<span class="${v.done.includes(p.id) ? 'in' : ''}">${api.chip(p.id)}<small>${v.done.includes(p.id) ? '✓ done' : 'thinking'}</small></span>`).join('')}</div>`
              : v.phase === 'sum' ? PG.scores(total, id => g[id] && g[id].points ? `<small class="talk-up">+${g[id].points}</small>` : '') : '');
          },
          fx(name, text) { if (name === 'no') talkNo(box, text); },
          destroy() { box.onclick = null; }
        };
      }
    };
