    /* ---------- party game: Find the Impostor (talkSet, talkForm and talkNames are in bluff.js) ---------- */
    PartyGames.impostor = {
      icon: '🕵️', color: '#f4569a', blurb: 'One of you doesn’t know the word. Who’s faking it?',
      art: '<svg viewBox="0 0 160 130"><g fill="#fff"><circle cx="32" cy="66" r="20"/><path d="M4 130c0-26 10-38 28-38s28 12 28 38z"/><circle cx="128" cy="66" r="20"/><path d="M100 130c0-26 10-38 28-38s28 12 28 38z"/></g><g fill="#0a0d28"><circle cx="25" cy="64" r="3.5"/><circle cx="37" cy="64" r="3.5"/><circle cx="123" cy="64" r="3.5"/><circle cx="135" cy="64" r="3.5"/><circle cx="80" cy="54" r="27"/><path d="M42 130c0-34 14-46 38-46s38 12 38 46z"/><path d="M36 40h88l-16-10-6-22H58l-6 22z"/></g><path d="M58 50h44v8c0 9-15 11-22 3-7 8-22 6-22-3z" fill="#fff"/><circle cx="69" cy="56" r="3.5" fill="#0a0d28"/><circle cx="91" cy="56" r="3.5" fill="#0a0d28"/></svg>',
      mount(box, api) {
        box.innerHTML = '<div class="im-top"><span class="muted im-round"></span><div class="im-card"></div></div><div class="pg-time"></div><div class="im-say" aria-live="polite"></div><div class="im-do"></div><div class="im-seats"></div><div class="im-scores"></div>';
        const at = c => box.querySelector('.' + c), LONG = { deal: 6000, clue: 25000, talk: 45000, vote: 25000, tally: 5000, guess: 20000, result: 10000 };
        let key = '', clues = 0, hurry = 0;
        box.onclick = e => {
          const b = e.target.closest('[data-vote],[data-ready],[data-guess],[data-chat]'); if (!b || !api.me) return;
          if ('chat' in b.dataset) { $('party-chat-input').focus(); return; }
          playTone(620, 'triangle', 0.07);
          api.act('vote' in b.dataset ? { t: 'vote', id: b.dataset.vote } : 'guess' in b.dataset ? { t: 'guess', word: b.dataset.guess } : { t: 'ready' });
        };
        const name = id => talkNames(api, [id]);
        // what to do now: a headline and one line under it
        function say(v) {
          const me = api.me, bad = v.role === 'impostor';
          if (v.phase === 'deal') return !me ? ['A new round', 'Everyone has the same secret word, except one impostor. You’ll see it at the end.'] : bad ? ['You’re the impostor', 'Everyone else knows a secret word. Listen to their clues and blend in.'] : ['Remember your word', 'One person doesn’t know it. Give clues that show you do, but don’t make it easy for them.'];
          if (v.phase === 'clue') return v.turn === me ? ['Your turn', bad ? 'Type one or two words that could fit. Don’t get caught.' : 'Type a one or two word clue about your word.'] : [`${name(v.turn)} is thinking of a clue`, v.passes > 1 ? `Everyone gives two clues. This is clue ${v.step < v.order.length ? 'one' : 'two'}.` : 'Everyone gives one clue.'];
          if (v.phase === 'talk') return ['Who’s faking it?', me ? 'Talk it over in the party chat. Nobody can say the word.' : 'They’re talking it over in the party chat.'];
          if (v.phase === 'vote') return [me ? 'Vote for the impostor' : 'They’re voting', !me ? 'You’ll see who chose who in a moment.' : v.mine ? `You picked ${name(v.mine)}. Tap someone else to change it.` : bad ? 'Tap someone. Pick well and they’ll take the blame.' : 'Tap who you think it is.'];
          if (v.phase === 'tally') return v.out ? [`${name(v.out)} got the most votes`, `<span class="im-wait">${v.out === me ? 'You are' : name(v.out) + ' is'}…</span>`] : [v.tie ? 'It’s a tie' : 'Nobody voted', 'So nobody gets caught.'];
          if (v.phase === 'guess') return bad ? ['You’ve been caught', 'Guess the secret word and you still get 2 points.'] : [`Got them! ${name(v.impostor)} is the impostor`, 'They get one guess at the secret word.'];
          const who = v.impostor === me ? 'You were' : `${name(v.impostor)} was`, word = `The word was <b>${escapeHtml(v.word)}</b>.`;
          if (v.how === 'left') return ['The impostor has left', `${word} Nobody scores this round.`];
          if (v.how === 'escaped') return [`${v.impostor === me ? 'You' : name(v.impostor)} got away with it`, `${who} the impostor. ${word}`];
          if (v.how === 'stolen') return [`${v.impostor === me ? 'You' : name(v.impostor)} guessed the word`, `${word} That earns the impostor 2 points.`];
          return ['Impostor caught', `${who} the impostor and ${v.guess ? `guessed ${escapeHtml(v.guess)}` : 'didn’t guess in time'}. ${word}`];
        }
        function seat(p, v) {
          const me = api.me, fresh = v.clues.length > clues && v.clues.length - 1;
          const said = v.clues.map((c, n) => c.id === p.id ? `<span class="im-bubble ${n === fresh ? 'new' : ''} ${c.text ? '' : 'none'}">${c.text ? escapeHtml(c.text) : 'No clue'}</span>` : '').join('') + (v.turn === p.id ? '<span class="im-bubble dots" aria-hidden="true"><i></i><i></i><i></i></span>' : '');
          const can = v.phase === 'vote' && me && p.id !== me, picked = v.mine === p.id && v.phase === 'vote';
          const by = v.votes ? Object.keys(v.votes).filter(id => v.votes[id] === p.id).map(id => api.player(id)).filter(Boolean) : [];
          const note = v.impostor === p.id ? '<span class="im-tag">Impostor</span>' : v.phase === 'clue' && v.turn === p.id ? 'Their turn' : v.phase === 'talk' && v.ready.includes(p.id) ? '✓ Ready' : v.phase === 'vote' ? (picked ? '✓ Your vote' : v.voted.includes(p.id) ? 'Has voted' : can ? 'Tap to vote' : 'Choosing') : p.id === me ? 'You' : '';
          const inner = `<span class="im-said">${said}</span><span class="im-face">${escapeHtml(p.avatar)}</span><b>${escapeHtml(p.name)}</b><small>${v.turn === p.id && p.id === me ? 'Your turn' : note}</small>${v.votes ? `<span class="im-by" ${by.length ? `role="img" aria-label="Votes from ${escapeHtml(by.map(b => b.name).join(', '))}"` : ''}>${by.map((b, n) => `<i style="--c:${PLAYER_COLORS[b.color]};animation-delay:${n * 0.25}s" title="${escapeHtml(b.name)}">${escapeHtml(b.avatar)}</i>`).join('')}</span>` : ''}`;
          const cls = `im-seat ${v.turn === p.id ? 'turn' : ''} ${picked ? 'picked' : ''} ${v.impostor === p.id ? 'bad' : ''} ${v.phase === 'tally' && v.out === p.id ? 'out' : ''}`;
          return can ? `<button class="${cls}" style="--c:${PLAYER_COLORS[p.color]}" data-k="s${p.id}" data-vote="${p.id}" aria-pressed="${picked}">${inner}</button>` : `<div class="${cls}" style="--c:${PLAYER_COLORS[p.color]}">${inner}</div>`;
        }
        return {
          update(v) {
            const me = api.me, my = v.phase === 'clue' && v.turn === me, k = v.round + v.phase + (v.phase === 'clue' ? v.step : '');
            const moved = k !== key;
            if (moved) {
              key = k; clearTimeout(hurry); PG.bar(at('pg-time'), v.ms, LONG[v.phase]);
              if (my) { [660, 880].forEach((f, i) => setTimeout(() => playTone(f, 'square', 0.12), i * 120)); hurry = setTimeout(() => playTone(300, 'square', 0.2), v.ms - 6000); }
              else if (v.phase === 'tally') [180, 200, 220, 240].forEach((f, i) => setTimeout(() => playTone(f, 'sawtooth', 0.2), i * 600));
              else if (v.phase === 'guess') [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.18), i * 110));
              else if (v.phase === 'result') (v.how === 'caught' ? [659, 784, 1047] : [330, 262, 196]).forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.22), i * 140));
              else playTone(v.phase === 'clue' ? 440 : 520, 'triangle', 0.08);
            }
            at('im-round').textContent = `Round ${v.round} of ${v.rounds}`;
            // both kinds of card look alike, so a glance at someone's screen doesn't give them away
            talkSet(at('im-card'), `<span><small>Category</small><b>${escapeHtml(v.cat)}</b></span><span><small>Secret word</small><b>${v.word ? escapeHtml(v.word) : v.role ? 'You’re the impostor' : 'Hidden'}</b></span>`);
            at('im-card').classList.toggle('big', v.phase === 'deal');
            const [head, line] = say(v); talkSet(at('im-say'), `<div class="h1">${head}</div><p>${line}</p>`);
            const act = at('im-do'), had = act.nxHtml;
            talkSet(act, my ? `<form class="talk-form" data-n="${v.round}-${v.step}"><input class="field lg" maxlength="30" placeholder="Your clue" aria-label="Your clue" autocomplete="off" enterkeyhint="send"><button class="btn primary lg">Send</button></form><p class="talk-no" role="alert"></p>`
              : v.phase === 'talk' ? `<div class="im-ready">${!me ? '' : v.ready.includes(me) ? '<b>You’re ready</b>' : '<button class="btn primary lg" data-k="r" data-ready>Ready to vote</button>'}${me ? '<button class="btn lg" data-k="c" data-chat>Open the chat</button>' : ''}<span class="muted">${v.ready.length} of ${api.players().length} ready</span></div>`
              : v.phase === 'guess' ? `<div class="im-guess">${v.choices.map((w, i) => v.role === 'impostor' ? `<button class="btn lg" data-k="g${i}" data-guess="${escapeHtml(w)}">${escapeHtml(w)}</button>` : `<span>${escapeHtml(w)}</span>`).join('')}</div>` : '');
            if (my && had !== act.nxHtml) talkForm(act, text => api.act({ t: 'clue', text }));
            const ps = v.order.map(id => api.player(id)).filter(Boolean);
            talkSet(at('im-seats'), ps.map(p => seat(p, v)).join('')); clues = v.clues.length;
            talkSet(at('im-scores'), PG.scores(v.score, id => v.gains && v.gains[id] ? `<small class="talk-up">+${v.gains[id]}</small>` : ''));
            // the game moves on by itself, so bring a phone back up to what to do now
            if (moved && (my || ['deal', 'vote', 'tally', 'result'].includes(v.phase)) && box.getBoundingClientRect().top < 0) {
              const chat = $('party-chat-input');
              if (chat && chat === document.activeElement && chat.value) showToast(my ? 'It’s your turn' : v.phase === 'vote' ? 'Time to vote' : 'The game has moved on'); else { if (chat) chat.blur(); box.scrollIntoView({ block: 'start', behavior: 'instant' }); }
            }
          },
          fx(n, text) { if (n === 'no') talkNo(box, text); },
          destroy() { clearTimeout(hurry); box.onclick = null; }
        };
      }
    };
