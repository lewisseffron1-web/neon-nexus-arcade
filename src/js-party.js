    /* =========================================================
       8l. PARTY: up to 8 friends who stay together from game to game.
       The server (lib/party.js) runs every party game; this file is the lobby around them.
       Each game adds itself to PartyGames (src/games/*.js; see lib/party/README.md).
    ========================================================= */
    const PartyGames = {};
    // two-player games from the rest of the site that a party can start (js-together.js runs them)
    const VERSUS_GAMES = {
      chess: { name: 'Chess', icon: '♞', color: '#64748b', blurb: 'Classic chess with premoves.' },
      arena: { name: 'Block Arena', icon: '⚔️', color: '#4d9f2f', thumb: '/arena/thumb.jpg', blurb: 'Mace PvP. Computers only.' },
      four: { name: 'Four in a Row', icon: '🔴', color: '#2563eb', blurb: 'Line up four discs.' },
      pong: { name: 'Pong', icon: '🏓', color: '#0f9d6b', blurb: 'First to the target wins.' },
      flags: { name: 'Flag duel', icon: '🏳️', color: '#db2777', blurb: 'Ten hidden flags each.' },
      radar: { name: 'Radar duel', icon: '📡', color: '#7c3aed', blurb: 'The rarest answers win.' }
    };
    const AVATARS = ['🦊', '🐸', '🐙', '🐼', '🐯', '🦁', '🐵', '🐧', '🦄', '🐲', '👾', '🤖', '👻', '💀', '👽', '🎃', '🧙', '🥷', '🦖', '🦈', '🐝', '🦉', '🐺', '🐻', '🐰', '🐨', '🦝', '🐢', '🍕', '🍩', '⚡', '🔥'];
    const PLAYER_COLORS = ['#2dd4bf', '#f4569a', '#4d9fff', '#facc15', '#fb7c3c', '#a78bfa', '#5fd35f', '#f36c6c'];
    const REACTIONS = ['😂', '🔥', '👏', '😱', '💀', '🤔', '👀', '❤️'];
    const PARTY_SOUNDS = ['airhorn', 'rimshot', 'sadtrom', 'applause', 'wrong'];

    // someone's picture if they have one, else their character. Looked up live, so a picture an admin removes is gone from every game too.
    function faceOf(p) { const m = Party.member(p.id) || p, e = escapeHtml(p.avatar); return m.pic ? `<img class="pic-face" src="${picUrl(m.pic)}" data-pic="${m.pic}" data-e="${e}" alt="" onerror="this.replaceWith(this.dataset.e)">` : e; }
    const Party = {
      code: '', token: '', id: '', es: null, party: null, game: null, stage: null, chat: [], games: [], unread: 0, listeners: [], pending: '',
      me() { return this.party && this.party.members.find(m => m.id === this.id); },
      member(id) { return this.party && this.party.members.find(m => m.id === id); },
      isHost() { return !!this.party && this.party.host === this.id; },
      gameName(id) { const g = this.games.find(x => x.id === id); return g ? g.name : VERSUS_GAMES[id] ? VERSUS_GAMES[id].name : id; },
      link() { return location.origin + '/?party=' + this.code; },
      look() { return { avatar: store.get('nx_avatar', '🦊'), color: +store.get('nx_color', '0') || 0, level: levelFor(statsSnapshot().xp).lvl }; },
      async post(path, body) { return api('/api/party/' + path, { method: 'POST', body }); },
      async create() { try { this.attach(await this.post('create', this.look())); switchMainTab('party'); } catch (e) { showToast(e.message); } },
      async join(code) {
        code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (code.length !== 5) { showToast('Party codes have 5 letters and numbers.'); return; }
        if (this.code === code) { switchMainTab('party'); return; }
        try { if (this.code) await this.leave(true); this.attach(await this.post('join', { code, ...this.look() })); switchMainTab('party'); }
        catch (e) { showToast(e.message, 4500); }
      },
      attach(j) {
        this.code = j.code; this.token = j.token; this.id = j.id; this.party = j.party; this.chat = [];
        try { sessionStorage.setItem('nx_party', this.code); } catch (e) {}
        this.connect(); this.render();
      },
      connect() {
        if (this.es) this.es.close();
        const es = this.es = roomStream(`/api/party/events?code=${this.code}&token=${this.token}`, s => { if (this.es === s) this.connect(); }, s => { if (this.es === s) this.rejoin(this.code); });
        const on = (ev, fn) => es.addEventListener(ev, e => { if (this.es === es) fn(JSON.parse(e.data)); });
        on('party', d => this.onParty(d));
        on('chatlog', d => { this.chat = d; this.renderChat(); });
        on('chat', d => { this.chat.push(d); if (this.chat.length > 60) this.chat.shift(); if (d.from && d.from !== this.id && currentTab !== 'party') { this.unread++; this.renderPill(); } this.renderChat(); });
        on('game', d => this.onGame(d));
        on('fx', d => this.onFx(d));
        on('out', d => { this.reset(); if (d.reason) showToast(d.reason, 5000); });
        es.onopen = () => { this.lost = false; this.renderPill(); this.hold(); };
        es.onerror = () => { if (this.es !== es) return; this.lost = true; this.renderPill(); this.hold(); };
      },
      async rejoin(code) {
        for (let wait = 1000, was = this.code; ; wait = Math.min(10000, wait * 1.4)) {
          try { return this.attach(await this.post('join', { code, ...this.look() })); }
          catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { if (this.code) showToast(e.message); return this.reset(); } }
          await waitFor(wait); if (this.code !== was || !Auth.get()) return; // the server is away, not the party
        }
      },
      // the game stands still: we're cut off, or the site was updated and not everyone is back yet
      hold() {
        const g = this.game, el = $('party-hold'), why = !g ? '' : this.lost ? 'Reconnecting…' : g.paused ? 'The site was just updated. Carrying on in a moment…' : ''; if (!el) return;
        if (el.textContent !== why) el.textContent = why; el.classList.toggle('hidden', !why); $('party-stage').inert = !!why;
      },
      async act(t, body = {}) { if (!this.code) return; try { await this.post('act', { code: this.code, token: this.token, t, ...body }); } catch (e) { if (!/Slow down/.test(e.message) && !(this.lost && t === 'g')) showToast(e.message); } },
      async leave(quiet) { const b = { code: this.code, token: this.token }; this.reset(); try { await this.post('leave', b); } catch (e) {} if (!quiet) showToast('You left the party'); },
      reset() {
        if (this.es) this.es.close();
        this.es = null; this.code = this.token = this.id = ''; this.party = null; this.unread = 0; this.endStage();
        try { sessionStorage.removeItem('nx_party'); } catch (e) {}
        this.tell(); this.render();
      },
      tell() { for (const f of this.listeners) try { f(this.party); } catch (e) { console.error(e); } },
      onParty(d) {
        const before = this.party; this.party = d;
        if (this.game && !d.playing) this.endStage();
        if (d.result && !(before && before.result && before.result.n === d.result.n)) { const mine = d.result.places.find(p => p.id === this.id); playTone(mine && mine.place === 1 ? 988 : 520, 'triangle', 0.25); if (mine && mine.place === 1 && d.result.places.some(p => p.place > 1)) store.set('nx_party_wins', (+store.get('nx_party_wins', '0') || 0) + 1); if (mine) store.set('nx_party_played', (+store.get('nx_party_played', '0') || 0) + 1); }
        const names = d.members.filter(m => m.id !== this.id).map(m => m.name), met = store.json('nx_met', []);
        if (names.some(n => !met.includes(n))) store.setJson('nx_met', [...new Set([...names, ...met])].slice(0, 12));
        this.tell(); this.render();
        document.querySelectorAll('img.pic-face').forEach(i => { if (!d.members.some(m => m.pic === i.dataset.pic)) i.replaceWith(i.dataset.e); });
      },
      onGame(d) {
        const fresh = !this.game || this.game.n !== d.n;
        this.game = d;
        if (fresh) { this.endStage(); this.game = d; if (currentTab !== 'party') { switchMainTab('party'); } playTone(660, 'square', 0.12); this.render(); }
        this.hold();
        if (this.stage && d.view && !d.paused) try { this.stage.update(d.view); } catch (e) { console.error(e); }
      },
      onFx(d) {
        if (d.name === 'react' && !d.game) return this.floatEmoji(d.data, d.from);
        if (d.name === 'sound' && !d.game) { if (!isMuted) need('sounds').then(() => { if (SFX_LIST.some(s => s.id === d.data)) sfxPlay(d.data); }, () => {}); return; }
        if (this.stage && this.game && d.game === this.game.id && this.stage.fx) try { this.stage.fx(d.name, d.data); } catch (e) { console.error(e); }
      },
      endStage() { if (this.stage && this.stage.destroy) try { this.stage.destroy(); } catch (e) {} this.stage = null; this.game = null; },
      floatEmoji(e, from) {
        const m = this.member(from), el = document.createElement('div');
        el.className = 'react-float'; el.innerHTML = `<span>${escapeHtml(e)}</span><small>${m ? escapeHtml(m.name) : ''}</small>`;
        el.style.left = 12 + Math.random() * 76 + '%';
        document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
      },
      chip(id) { const m = this.member(id) || (this.game && this.game.players.find(p => p.id === id)); return m ? `<span class="pchip" style="--c:${PLAYER_COLORS[m.color]}"><i>${faceOf(m)}</i>${escapeHtml(m.name)}</span>` : ''; },

      /* ---------- what's on screen ---------- */
      slot(m, n) {
        if (!m) return `<button class="pslot open" onclick="Party.invite()"><em>P${n}</em><i>+</i><b>Invite</b><small>Send the link</small><u>Open</u></button>`;
        const p = this.party, state = !m.online ? 'Reconnecting' : m.ready ? 'Ready' : m.id === p.host ? 'Host' : 'In the lobby';
        return `<div class="pslot ${m.ready ? 'ready' : ''} ${m.online ? '' : 'away'}" style="--c:${PLAYER_COLORS[m.color]}"><em>P${n}</em>${m.id === this.id ? `<button class="pslot-edit" onclick="Party.openLook()" aria-label="Change your character">✎</button>` : `<button class="pslot-edit" onclick="Party.manage('${m.id}')" aria-label="More about ${escapeHtml(m.name)}">⋯</button>`}<i>${faceOf(m)}</i><b>${escapeHtml(m.name)}</b><small>Level ${m.level} · ${m.points} pts${m.wins ? ' · ' + m.wins + ' won' : ''}</small><u>${state}</u></div>`;
      },
      slotsHtml(min) { const ms = this.party.members, n = Math.min(8, Math.max(min, ms.length + 1)); let h = ''; for (let i = 0; i < n; i++) h += this.slot(ms[i], i + 1); return `<div class="pslots n${n}">${h}</div>`; },
      soloSlots() {
        const l = this.look(), a = Auth.get();
        return `<div class="pslots n4"><div class="pslot" style="--c:${PLAYER_COLORS[l.color]}"><em>P1</em><button class="pslot-edit" onclick="Party.openLook()" aria-label="Change your character">✎</button><i>${faceOf({ ...l, pic: myPic() })}</i><b>${escapeHtml(a ? a.name : 'You')}</b><small>Level ${l.level}</small><u>Ready to play</u></div>` + [2, 3, 4].map(n => `<button class="pslot open" onclick="Party.create()"><em>P${n}</em><i>+</i><b>Add a friend</b><small>Start a party</small><u>Open</u></button>`).join('') + '</div>';
      },
      joinForm() { return `<form class="row party-join" onsubmit="event.preventDefault();Party.join(this.code.value)"><input name="code" class="field mono" maxlength="5" placeholder="CODE" aria-label="Party code" autocomplete="off" oninput="this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'')"><button class="btn">Join</button></form>`; },
      codeBar() { return `<button class="party-code mono" onclick="Party.copyLink()" title="Copy the invite link" aria-label="Party code ${this.code}. Copy the invite link">${this.code}</button><button class="btn" onclick="Party.invite()">${icon('users')}Invite</button>`; },
      render() { this.renderPill(); this.renderHome(); if (currentTab === 'party') this.renderPage(); },
      renderPill() {
        const el = $('party-pill'); if (!el) return;
        el.classList.toggle('hidden', !this.code || currentTab === 'party' || currentTab === 'home');
        if (this.code) el.innerHTML = `<span class="pp-faces">${this.party.members.slice(0, 5).map(m => `<i style="--c:${PLAYER_COLORS[m.color]}">${faceOf(m)}</i>`).join('')}</span><b>${this.lost ? 'Reconnecting…' : this.game ? 'Game on' : 'Party ' + this.code}</b>${this.unread ? `<span class="pp-n">${this.unread}</span>` : ''}`;
      },
      renderHome() {
        const el = $('home-party'); if (!el) return;
        el.innerHTML = this.code
          ? `<div class="party-head"><div class="h1">Player select</div><div class="row wrap">${this.codeBar()}<button class="btn primary" onclick="switchMainTab('party')">${this.game ? 'Back to the game' : 'Choose a game'}</button></div></div>${this.slotsHtml(4)}`
          : `<div class="party-head"><div><div class="h1">Player select</div><div class="muted">Start a party, send one link, and stay together from game to game.</div></div><div class="row wrap"><button class="btn primary" onclick="Party.create()">${icon('plus')}Start a party</button>${this.joinForm()}</div></div>${this.soloSlots()}`;
      },
      tiles() {
        const p = this.party, host = this.isHost(), n = p.members.filter(m => m.online).length;
        const votes = {}; p.members.forEach(m => { if (m.vote) (votes[m.vote] = votes[m.vote] || []).push(m); });
        const tile = (id, g, need) => {
          const v = votes[id] || [], me = this.me(), mine = me && me.vote === id, short = n < need[0];
          return `<div class="ptile ${mine ? 'mine' : ''} ${short ? 'short' : ''}" style="--c:${g.color}"><button class="ptile-main" onclick="Party.act('vote',{game:${mine ? 'null' : `'${id}'`}})" aria-pressed="${mine}"><span class="ptile-art">${g.thumb ? `<img src="${g.thumb}" alt="">` : g.art || `<span class="ptile-e">${g.icon}</span>`}<span class="ptile-votes">${v.map(m => `<i style="--c:${PLAYER_COLORS[m.color]}">${faceOf(m)}</i>`).join('')}</span></span><b>${escapeHtml(this.gameName(id))}</b><small>${need[1] ? `${need[0]} to ${need[1]} players` : '2 players'}</small><span class="ptile-blurb">${escapeHtml(g.blurb)}</span></button>${host ? `<button class="btn sm ${short ? '' : 'primary'}" ${short ? 'disabled' : ''} onclick="Party.${need[1] ? 'start' : 'startVersus'}('${id}')">${short ? `Needs ${need[0]}` : 'Start'}</button>` : `<span class="ptile-hint">${mine ? 'Your vote' : 'Tap to vote'}</span>`}</div>`;
        };
        return `<div class="ptiles">${this.games.filter(g => PartyGames[g.id]).map(g => tile(g.id, PartyGames[g.id], [g.min, g.max])).join('')}</div><div class="h2 party-sub">One on one</div><div class="ptiles small">${Object.entries(VERSUS_GAMES).map(([id, g]) => tile(id, g, [2])).join('')}</div>`;
      },
      podium() {
        const r = this.party.result; if (!r) return '';
        const top = [...this.party.members].sort((a, b) => b.points - a.points);
        return `<div class="panel pad podium"><div class="row between wrap"><div><div class="h2">${escapeHtml(this.gameName(r.game))}: ${r.places.length ? escapeHtml(r.places.filter(p => p.place === 1).map(p => p.name).join(' and ')) + (r.places.filter(p => p.place === 1).length > 1 ? ' tie' : ' wins') : 'no result'}</div>${r.summary ? `<div class="muted">${escapeHtml(r.summary)}</div>` : ''}</div>${this.isHost() ? `<button class="btn primary" onclick="Party.start('${r.game}')">${icon('refresh')}Play again</button>` : `<button class="btn" onclick="Party.act('vote',{game:'${r.game}'})">Vote to play again</button>`}</div>
          <div class="podium-steps">${[1, 0, 2].map(i => r.places[i]).map(p => p ? `<div class="step s${p.place}" style="--c:${PLAYER_COLORS[p.color]}"><i>${faceOf(p)}</i><b>${escapeHtml(p.name)}</b><span>${['', '1st', '2nd', '3rd'][p.place] || p.place + 'th'}<small>+${p.points}</small></span></div>` : '').join('')}</div>
          <div class="party-table"><b>Party scores</b>${top.map((m, i) => `<div class="lb-row ${m.id === this.id ? 'me' : ''}"><span class="lb-rank">${i + 1}</span><span class="lb-name">${faceOf(m)} ${escapeHtml(m.name)}</span><b class="mono">${m.points}</b></div>`).join('')}</div></div>`;
      },
      renderPage() {
        const root = $('party-root'); if (!root || !tabReady('party')) return;
        if (!this.code) {
          root.innerHTML = `<div class="party-intro"><div class="party-head"><div><div class="h1">Player select</div><div class="muted">Up to 8 friends, one link. Your party stays together while you move from game to game.</div></div><div class="row wrap"><button class="btn primary lg" onclick="Party.create()">${icon('plus')}Start a party</button>${this.joinForm()}</div></div>${this.soloSlots()}<div id="party-friends" class="panel pad"></div><div class="h2 party-sub">What you can play together</div><div class="ptiles">${this.games.filter(g => PartyGames[g.id]).map(g => { const c = PartyGames[g.id]; return `<div class="ptile" style="--c:${c.color}"><button class="ptile-main" onclick="Party.create()"><span class="ptile-art">${c.art || `<span class="ptile-e">${c.icon}</span>`}</span><b>${escapeHtml(g.name)}</b><small>${g.min} to ${g.max} players</small><span class="ptile-blurb">${escapeHtml(c.blurb)}</span></button></div>`; }).join('')}</div></div>`;
          this.renderFriendsOn(); return;
        }
        if (this.game) {
          if (!$('party-stage')) {
            root.innerHTML = `<div class="party-live"><div class="grow"><div class="party-bar"><div class="h2">${escapeHtml(this.gameName(this.game.id))}</div>${this.game.me ? '' : '<span class="badge">Watching</span>'}<span class="grow"></span>${this.isHost() ? `<button class="btn sm ghost" onclick="Party.confirmStop()">End game</button>` : ''}</div><div class="party-stand"><div id="party-stage" class="panel pg-${this.game.id}"></div><div id="party-hold" class="hidden" role="status"></div></div></div><aside class="party-side" id="party-side"></aside></div>`;
            this.sideHtml();
            const g = PartyGames[this.game.id], self = this;
            if (g) this.stage = g.mount($('party-stage'), { act: d => self.act('g', { d }), get me() { return self.game && self.game.me; }, players: () => self.game ? self.game.players : [], player: id => self.game && self.game.players.find(p => p.id === id), chip: id => self.chip(id) });
            if (this.stage && this.game.view && !this.game.paused) this.stage.update(this.game.view);
            this.hold();
          }
          return;
        }
        const keep = document.activeElement && document.activeElement.id === 'party-chat-input' ? $('party-chat-input').value : null, y = window.scrollY;
        const me = this.me(), v = this.party.versus;
        root.innerHTML = `<div class="party-head"><div class="h1">Player select</div><div class="row wrap">${this.codeBar()}<button class="btn ${me && me.ready ? 'primary' : ''}" onclick="Party.act('ready',{on:${!(me && me.ready)}})">${me && me.ready ? '✓ Ready' : 'Ready up'}</button><button class="btn icon" onclick="Party.menu()" aria-label="Party options" title="Party options">${icon('sliders')}</button></div></div>
          ${this.slotsHtml(4)}<div id="party-versus"></div><div id="party-media"></div>${v ? '' : this.podium()}
          <div class="party-lobby"><div class="grow"><div class="party-head"><div class="h2">Choose a game</div>${this.isHost() ? `<button class="btn" onclick="Party.spin()">${icon('dice')}Spin the wheel</button>` : '<span class="muted">Vote for one. The host starts it.</span>'}</div>${this.tiles()}</div><aside class="party-side" id="party-side"></aside></div>`;
        this.sideHtml();
        if (keep !== null) { const i = $('party-chat-input'); i.value = keep; i.focus(); }
        window.scrollTo(0, y);
        this.tell();
      },
      sideHtml() {
        const el = $('party-side'); if (!el) return;
        el.innerHTML = `<div class="panel pad-sm party-chat"><div class="party-reacts">${REACTIONS.map(e => `<button onclick="Party.act('react',{e:'${e}'})" aria-label="React ${e}">${e}</button>`).join('')}</div><div class="party-reacts sounds">${[...new Set([...sfxFavs(), ...PARTY_SOUNDS])].filter(id => SFX_LIST.some(x => x.id === id)).slice(0, 5).map(id => { const s = SFX_LIST.find(x => x.id === id); return s ? `<button onclick="Party.act('sound',{id:'${id}'})" title="Play ${escapeHtml(s.name)} for everyone" aria-label="Play ${escapeHtml(s.name)} for everyone">${s.e}</button>` : ''; }).join('')}<button onclick="Party.moreSounds()" aria-label="More sounds" title="More sounds">⋯</button></div><div id="party-chat-log" class="party-log" aria-live="polite"></div><form class="row" onsubmit="event.preventDefault();Party.sendChat()"><input id="party-chat-input" class="field" maxlength="200" placeholder="Message your party" aria-label="Message your party" autocomplete="off"><button class="btn primary icon" aria-label="Send">${icon('send')}</button></form></div>`;
        this.renderChat();
      },
      moreSounds() { this.modal('Play a sound for everyone', `<div class="party-pads">${SFX_LIST.map(s => `<button onclick="Party.act('sound',{id:'${s.id}'})"><i>${s.e}</i>${escapeHtml(s.name)}</button>`).join('')}</div>`); },
      sendChat() { const i = $('party-chat-input'), t = i.value.trim(); if (!t) return; i.value = ''; this.act('chat', { text: t }); },
      renderChat() {
        const el = $('party-chat-log'); if (!el) return;
        el.innerHTML = this.chat.map(l => l.from ? `<p><b style="--c:${(m => m ? PLAYER_COLORS[m.color] : 'var(--muted)')(this.member(l.from))}">${escapeHtml((this.member(l.from) || { name: 'Someone' }).name)}</b> ${escapeHtml(l.text)}</p>` : `<p class="sys">${escapeHtml(l.text)}</p>`).join('') || '<p class="sys">Say hello. Everyone in the party sees it.</p>';
        el.scrollTop = el.scrollHeight;
      },
      async renderFriendsOn() {
        const el = $('party-friends'); if (!el) return;
        const fs = friends(); let on = [];
        try { on = (await fetchJson('/api/online', 6000)).people.filter(p => p.account && fs.some(f => f.toLowerCase() === p.name.toLowerCase())); } catch (e) {}
        if (!$('party-friends')) return;
        el.innerHTML = `<div class="row between wrap"><div class="h2">Friends on now</div><form class="row" onsubmit="event.preventDefault();Party.addFriend(this.n)"><input name="n" class="field" maxlength="16" placeholder="Add by username" aria-label="Friend’s username"><button class="btn">Add</button></form></div>` + (on.length ? on.map(p => `<div class="online-row"><span class="dot"></span><b>${escapeHtml(p.name)}</b><span class="muted grow">${escapeHtml(p.doing || '')}</span><button class="btn sm" data-n="${escapeHtml(p.name)}" onclick="Party.${this.code ? 'inviteFriend' : 'ask'}(this.dataset.n)">${this.code ? 'Invite' : 'Ask to join'}</button></div>`).join('') : `<p class="muted">${fs.length ? 'None of your friends are on right now. Send them your party link.' : 'Add friends by username and you’ll see here when they’re on.'}</p>`) + (met => met.length ? `<div class="row wrap party-met"><span class="muted">Played with lately:</span>${met.map(n => `<button class="btn sm" data-n="${escapeHtml(n)}" onclick="Party.befriend(this.dataset.n)">${icon('plus')}${escapeHtml(n)}</button>`).join('')}</div>` : '')(store.json('nx_met', []).filter(n => !fs.some(f => f.toLowerCase() === n.toLowerCase())).slice(0, 6));
      },
      async befriend(name) { store.setJson('nx_noinvites', store.json('nx_noinvites', []).filter(n => n !== name)); $('friend-input').value = name; await addFriend(); this.renderFriendsOn(); },
      async addFriend(input) { await this.befriend(input.value); input.value = ''; },
      async inviteFriend(name) { try { await this.post('invite', { code: this.code, name }); showToast(`Invited ${name}`); } catch (e) { showToast(e.message, 4000); } },
      async ask(name) { try { await this.post('ask', { name }); showToast(`Asked ${name}. If they invite you, it pops up here.`, 4000); } catch (e) { showToast(e.message, 4000); } },
      // invites and requests from friends arrive with the "who's online" check
      onCmd(c) {
        if (store.json('nx_noinvites', []).includes(c.from)) return;
        if (c.type === 'party-invite') this.ping(`${c.from} invited you to a party`, 'Join', () => this.join(c.code), c.from);
        if (c.type === 'party-ask') this.ping(`${c.from} wants to play`, 'Invite', async () => { if (!this.code) await this.create(); if (this.code) this.inviteFriend(c.from); }, c.from);
      },
      ping(text, yes, fn, from) {
        const el = document.createElement('div'); el.className = 'party-ping'; el.setAttribute('role', 'alert');
        el.innerHTML = `<b>${escapeHtml(text)}</b><span class="row"><button class="btn primary sm">${yes}</button><button class="btn sm">Not now</button><button class="btn sm ghost">Stop these</button></span>`;
        const [a, b, c] = el.querySelectorAll('button'); c.onclick = () => { el.remove(); store.setJson('nx_noinvites', [...store.json('nx_noinvites', []), from].slice(-100)); showToast(`You won’t get any more from ${from}`); }; a.onclick = () => { el.remove(); fn(); }; b.onclick = () => el.remove();
        document.body.appendChild(el); playTone(780, 'sine', 0.2); setTimeout(() => el.remove(), 45000);
      },
      copyLink() { const t = this.link(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => showToast('Invite link copied'), () => showToast(t, 8000)); },
      modal(title, html) { $('party-modal-title').textContent = title; $('party-modal-body').innerHTML = html; $('party-modal').classList.remove('hidden'); },
      closeModal() { $('party-modal').classList.add('hidden'); },
      invite() {
        this.modal('Invite friends', `<div class="party-invite"><div class="party-qr" id="party-qr"></div><div class="stack grow"><div class="party-bigcode mono">${this.code}</div><p class="muted">Friends can scan this, open the link, or type the code. They sign in first, then land in your party.</p><div class="row wrap"><button class="btn primary" onclick="Party.copyLink()">${icon('copy')}Copy link</button>${navigator.share ? `<button class="btn" onclick="navigator.share({title:'Join my party on LS Arcade',url:Party.link()}).catch(()=>{})">Share</button>` : ''}</div></div></div><div id="party-friends"></div>`);
        if (typeof qrSvg === 'function') $('party-qr').innerHTML = qrSvg(this.link()); else $('party-qr').remove();
        this.renderFriendsOn();
      },
      menu() {
        const h = this.isHost(), p = this.party;
        this.modal('Party options', `<div class="stack"><button class="btn" onclick="Party.closeModal();Party.openLook()">Change your character</button>${h ? `<button class="btn" onclick="Party.act('lock',{on:${!p.locked}});Party.closeModal()">${p.locked ? 'Unlock the party' : 'Lock the party (nobody new can join)'}</button><button class="btn" onclick="Party.act('reset');Party.closeModal()">Reset the scores</button>` : ''}<button class="btn danger" onclick="Party.closeModal();Party.leave()">Leave the party</button></div>`);
      },
      async manage(id) {
        const m = this.member(id); if (!m) return;
        const known = friends().some(f => f.toLowerCase() === m.name.toLowerCase());
        this.modal(m.name, `<p class="muted" id="party-h2h">Checking your record…</p><div class="stack" style="margin-top:14px">${known ? '' : `<button class="btn primary" data-n="${escapeHtml(m.name)}" onclick="Party.befriend(this.dataset.n);Party.closeModal()">Add as a friend</button>`}${this.isHost() ? `<button class="btn" onclick="Party.act('host',{id:'${id}'});Party.closeModal()">Make them the host</button><button class="btn danger" onclick="Party.act('kick',{id:'${id}'});Party.closeModal()">Remove from the party</button>` : ''}</div>`);
        let line = 'No party games between you two yet.';
        try { const r = await api('/api/party/record?with=' + encodeURIComponent(m.name)); if (r.you + r.them) line = `Party wins against each other: you ${r.you}, ${m.name} ${r.them}.`; } catch (e) { line = ''; }
        const el = $('party-h2h'); if (el) el.textContent = line;
      },
      confirmStop() { this.modal('End this game?', `<p class="muted">Nobody gets points for it.</p><div class="row" style="margin-top:14px"><button class="btn danger" onclick="Party.act('stop');Party.closeModal()">End game</button><button class="btn" onclick="Party.closeModal()">Keep playing</button></div>`); },
      openLook() {
        const l = this.look();
        this.modal('Your character', `<div class="row wrap look-pic">${picButtons()}${myPic() ? '<span class="muted">Your picture shows instead of your character. A few games still draw the character.</span>' : ''}</div><div class="look-grid" role="group" aria-label="Character">${AVATARS.map(a => `<button class="${a === l.avatar ? 'on' : ''}" aria-pressed="${a === l.avatar}" onclick="Party.setLook('${a}',null)">${a}</button>`).join('')}</div><div class="look-colors" role="group" aria-label="Colour">${PLAYER_COLORS.map((c, i) => `<button class="${i === l.color ? 'on' : ''}" aria-pressed="${i === l.color}" aria-label="Colour ${i + 1}" style="--c:${c}" onclick="Party.setLook(null,${i})"></button>`).join('')}</div>`);
      },
      setLook(a, c) { if (a) store.set('nx_avatar', a); if (c !== null) store.set('nx_color', c); playTone(600, 'triangle', 0.06); this.openLook(); if (this.code) this.act('look', this.look()); else this.render(); },
      start(id) { this.act('start', { game: id }); },
      startVersus(id) {
        const ms = this.party.members.filter(m => m.online);
        if (ms.length === 2) { this.act('versus', { game: id, a: ms[0].id, b: ms[1].id }); return; }
        const opts = sel => ms.map((m, i) => `<option value="${m.id}" ${i === sel ? 'selected' : ''}>${escapeHtml(m.avatar)} ${escapeHtml(m.name)}</option>`).join('');
        this.modal(this.gameName(id) + ': who’s playing?', `<form class="stack" onsubmit="event.preventDefault();if(this.a.value===this.b.value)return showToast('Pick two different players');Party.act('versus',{game:'${id}',a:this.a.value,b:this.b.value});Party.closeModal()"><select name="a" class="field" aria-label="Player 1">${opts(0)}</select><select name="b" class="field" aria-label="Player 2">${opts(1)}</select><button class="btn primary">Start</button></form>`);
      },
      // picks from what the party voted for, or from everything that fits
      spin() {
        const n = this.party.members.filter(m => m.online).length, fits = this.games.filter(g => PartyGames[g.id] && n >= g.min);
        const voted = this.party.members.map(m => m.vote).filter(v => fits.some(g => g.id === v));
        const pool = voted.length ? voted : fits.map(g => g.id);
        if (!pool.length) { showToast('You need at least 2 players. Invite someone first.'); return; }
        const pick = pool[Math.floor(Math.random() * pool.length)], names = Array.from({ length: 18 }, (_, i) => i === 17 ? pick : fits[i % fits.length].id);
        this.modal('Spin the wheel', '<div class="spin-name h1" id="spin-name"></div>');
        let i = 0; const step = () => { const el = $('spin-name'); if (!el || $('party-modal').classList.contains('hidden')) return; el.textContent = this.gameName(names[i]); playTone(300 + i * 25, 'square', 0.04); if (++i < names.length) setTimeout(step, 50 + i * i * 1.3); else setTimeout(() => { if ($('party-modal').classList.contains('hidden')) return; this.closeModal(); this.start(pick); }, 900); };
        step();
      }
    };
    // helpers shared by the party games
    const PG = {
      // a bar that empties over `ms`; call again with a new time to restart it
      bar(el, ms, total) { if (!el) return; const t = total || ms; el.innerHTML = '<div></div>'; const b = el.firstChild; b.style.width = Math.min(100, ms / t * 100) + '%'; b.offsetWidth; b.style.transition = `width ${ms}ms linear`; b.style.width = '0%'; },
      scores(score, extra = () => '') { const ps = [...(Party.game ? Party.game.players : [])].sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0)); return `<div class="pg-scores">${ps.map(p => `<div class="pg-score" style="--c:${PLAYER_COLORS[p.color]}"><i>${faceOf(p)}</i><b>${escapeHtml(p.name)}</b><span class="mono">${score[p.id] || 0}</span>${extra(p.id)}</div>`).join('')}</div>`; }
    };
    function onPartyTab() { Party.unread = 0; Party.render(); }
    function initParty() {
      if (!serverAvailable) { const b = document.querySelector('.rail-btn[data-tab="party"]'); if (b) b.classList.add('hidden'); $('home-party').classList.add('hidden'); return; }
      fetchJson('/api/party/games').then(j => { Party.games = j.games; Party.render(); }).catch(() => {});
      const q = new URLSearchParams(location.search).get('party');
      if (q) { try { sessionStorage.setItem('nx_party_invite', q); } catch (e) {} history.replaceState(null, '', '/' + location.hash); }
      Party.openInvite();
      Party.render();
    }
    // after a refresh, or once someone who followed an invite link has signed in
    Party.openInvite = function () {
      if (!Auth.get() || this.code) return;
      let invite = null, last = null; try { invite = sessionStorage.getItem('nx_party_invite'); last = sessionStorage.getItem('nx_party'); sessionStorage.removeItem('nx_party_invite'); } catch (e) {}
      if (invite) this.join(invite); else if (last) this.rejoin(last);
    };
