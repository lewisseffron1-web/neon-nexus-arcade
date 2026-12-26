
    /* =========================================================
       4. ONLINE ROOMS & LIVE CHAT (uses the companion server.js)
    ========================================================= */
    let lanSession = null;
    let lanEventSource = null;
    let lanDataChannel = null;
    let lanMovePending = false;
    let lanLastSnapshotRevision = -1;
    let lanHeartbeatTimer = null;

    function setLanBadge(text, tone) {
      const b = $('lan-status-badge');
      if (!b) return;
      b.textContent = text;
      b.className = 'badge ' + (tone || 'warn');
    }
    function localLanName() {
      const name = ($('lan-player-name')?.value || '').trim().replace(/\s+/g, ' ').slice(0, 20);
      return name && name !== 'Player' ? name : (Auth.get() || {}).name || 'Player';
    }
    async function lanApi(path, payload) {
      if (!serverAvailable) throw new Error('Online rooms need the hosted site (open it from your server link, not a downloaded file).');
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(payload) });
      let data;
      try { data = await response.json(); } catch (e) { data = {}; }
      if (!response.ok || !data.ok) throw new Error(data.error || ('Server returned HTTP ' + response.status));
      return data;
    }
    function saveLanSession() { try { sessionStorage.setItem('gma_online_room', JSON.stringify(lanSession)); } catch (e) {} }
    function installLanDataChannel() {
      lanDataChannel = {
        get readyState() { return lanSession ? 'open' : 'closed'; },
        send(raw) {
          if (!lanSession) return;
          let message;
          try { message = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
          postLanAction(message).catch(err => showToast('Online action failed: ' + err.message));
        }
      };
    }
    function postLanAction(action) {
      if (!lanSession) return Promise.reject(new Error('You are not in a room.'));
      const me = lanSession, body = { room: me.room, token: me.token, action };
      const sent = action.type === 'leave' || action.type === 'ping' ? lanApi('/api/rooms/action', body)
        : mustPost('/api/rooms/action', body, () => lanSession === me).then(r => { if (!r.ok) throw new Error(r.error || 'The connection was lost.'); return r; });
      if (action.type === 'move') sent.then(() => setTimeout(lanCheckOver, 0), () => {}); // after the board has made the move
      return sent;
    }
    // a finished game started from a party goes back to the party as a result
    function lanCheckOver() {
      if (!lanSession || !gameOver || !moveHistory.length) return;
      const mate = isKingInCheck(board, turn) && !getAllLegalMoves(board, turn, castlingRights, enPassantTarget).length;
      Versus.ended('chess', lanSession.room, mate ? (turn === 'w' ? 1 : 0) : 'draw');
    }
    function setOnlinePlayerNames(players = {}) {
      const white = $('white-name-input'), black = $('black-name-input');
      if (white) { white.value = players.w || 'Waiting for White'; white.readOnly = !!lanSession; }
      if (black) { black.value = players.b || 'Waiting for opponent'; black.readOnly = !!lanSession; }
    }
    function updateLanRoomSummary(view = {}) {
      if (typeof setWatched === 'function') setWatched('chess', !!(lanSession && view.watching > 0));
      const summary = $('lan-room-summary'), leaveButton = $('lan-leave-button');
      if (!lanSession) {
        if (summary) summary.textContent = 'No room connected.';
        if (leaveButton) leaveButton.classList.add('hidden');
        return;
      }
      const players = view.players || {}, online = view.online || {};
      const myLabel = lanSession.color === 'w' ? 'White' : 'Black';
      const oppColor = lanSession.color === 'w' ? 'b' : 'w';
      const oppHere = !!online[oppColor];
      if (players[oppColor]) lanSession.met = true;
      const oppName = players[oppColor] || 'your opponent';
      if (summary) summary.innerHTML = `Room <b class="mono" style="color:var(--text)">${escapeHtml(lanSession.room)}</b> · you are <b style="color:var(--text)">${myLabel}</b><br>${oppHere ? escapeHtml(oppName) + ' is connected' : 'Waiting for ' + escapeHtml(oppName) + '…'}`;
      if (leaveButton) leaveButton.classList.remove('hidden');
      setOnlinePlayerNames(players);
      setLanBadge(oppHere ? 'Opponent online' : 'Waiting', oppHere ? 'ok' : 'warn');
    }
    function findLegalLanMove(wireMove) {
      if (!wireMove || !Array.isArray(wireMove.from) || !Array.isArray(wireMove.to)) return null;
      const [fr, fc] = wireMove.from, [tr, tc] = wireMove.to;
      if (![fr, fc, tr, tc].every(n => Number.isInteger(n) && n >= 0 && n <= 7)) return null;
      return getLegalMovesForPiece(board, fr, fc, castlingRights, enPassantTarget).find(m => m.to[0] === tr && m.to[1] === tc);
    }
    function applyRemoteLanMove(wireMove, quiet = false) {
      const legalMove = findLegalLanMove(wireMove);
      if (!legalMove) {
        if (!quiet) showToast('The server sent a move that does not match this board. Re-syncing…');
        return false;
      }
      executeMove(legalMove, true);
      return true;
    }
    function applyLanSnapshot(snapshot) {
      if (!lanSession) return;
      if (chessMode !== 'lan') setChessMode('lan');
      updateLanRoomSummary(snapshot);
      const chatLog = $('lan-chat-log');
      if (chatLog) {
        chatLog.innerHTML = '';
        (Array.isArray(snapshot.chat) ? snapshot.chat : []).forEach(item => {
          appendChatMessage(item.fromColor === lanSession.color ? 'You' : (item.name || 'Opponent'), item.text || '');
        });
        if (!snapshot.chat || !snapshot.chat.length) appendChatMessage('System', 'You are connected to the room chat.');
      }
      // Every (re)connection rebuilds from the start so the clients cannot drift apart.
      const keepPremoves = premoves.slice();
      resetChessGame(false);
      flippedBoard = lanSession.color === 'b';
      let replayOK = true;
      replayingHistory = true;
      try {
        (Array.isArray(snapshot.moves) ? snapshot.moves : []).forEach(move => { if (!applyRemoteLanMove(move, true)) replayOK = false; });
      } finally { replayingHistory = false; }
      if (!replayOK) {
        setLanBadge('Sync problem', 'bad');
        showToast('Could not replay the room history. Ask the host to start a new game.');
      }
      premoves = turn !== lanSession.color ? keepPremoves : [];
      lanLastSnapshotRevision = Number(snapshot.revision || 0);
      gameResultShown = true; // don't pop the banner for an old finished game on reconnect
      renderChessBoard();
      updateChessUI();
      gameResultShown = gameOver;
      lanCheckOver();
      maybeRunPremove();
    }
    function startLanHeartbeat() {
      if (lanHeartbeatTimer) clearInterval(lanHeartbeatTimer);
      // A small request every 8 minutes keeps an active room awake on free hosting tiers.
      lanHeartbeatTimer = setInterval(() => {
        if (!lanSession) return;
        postLanAction({ type: 'ping' }).catch(err => {
          if (/Room not found|session is no longer valid/i.test(err.message)) {
            showToast('This room expired after a server restart. Create or join a room again.');
            endLanSession(false);
            if (chessMode === 'lan') setChessMode('local');
          }
        });
      }, 8 * 60 * 1000);
    }
    function connectLanEvents() {
      if (!lanSession) return;
      startLanHeartbeat();
      if (lanEventSource) lanEventSource.close();
      const url = new URL('/events', window.location.href);
      url.searchParams.set('room', lanSession.room);
      url.searchParams.set('token', lanSession.token);
      lanEventSource = roomStream(url.toString(), es => { if (lanEventSource === es) connectLanEvents(); }, es => {
        if (lanEventSource !== es) return;
        showToast('This room is no longer available. Create or join a room again.');
        endLanSession(false);
        if (chessMode === 'lan') setChessMode('local');
      });
      lanEventSource.onopen = () => setLanBadge('Connecting…', 'warn');
      lanEventSource.onerror = () => { if (lanSession) setLanBadge('Reconnecting…', 'warn'); };
      lanEventSource.addEventListener('snapshot', e => { try { applyLanSnapshot(JSON.parse(e.data)); } catch (err) { showToast('Could not read the room state.'); } });
      lanEventSource.addEventListener('presence', e => { try { updateLanRoomSummary(JSON.parse(e.data)); } catch (err) {} });
      lanEventSource.addEventListener('closed', () => { showToast('An admin closed this room.'); endLanSession(false, true); });
      lanEventSource.addEventListener('move', e => {
        try {
          const data = JSON.parse(e.data);
          if (data.color !== lanSession?.color) {
            if (!applyRemoteLanMove(data.move)) {
              if (lanEventSource) lanEventSource.close();
              setTimeout(() => { if (lanSession) connectLanEvents(); }, 350);
            } else lanCheckOver();
          }
        } catch (err) { showToast('Received an unreadable move update.'); }
      });
      lanEventSource.addEventListener('reset', () => { resetChessGame(false); appendChatMessage('System', 'A new game was started in this room.'); });
      lanEventSource.addEventListener('chat', e => {
        try {
          const data = JSON.parse(e.data);
          const own = data.fromColor === lanSession?.color;
          appendChatMessage(own ? 'You' : (data.name || 'Opponent'), data.text || '');
          if (!own) playTone(600, 'triangle', 0.08);
        } catch (err) {}
      });
      lanEventSource.addEventListener('roomClosed', () => {
        appendChatMessage('System', 'The host closed this room.');
        endLanSession(false);
        if (chessMode === 'lan') setChessMode('local');
      });
    }
    async function createLanOffer() {
      try {
        await endLanSession(true, true);
        setChessMode('lan');
        $('lan-code-area').classList.remove('hidden');
        setLanBadge('Creating room…', 'warn');
        store.set('gm_lan_name', localLanName());
        const result = await lanApi('/api/rooms/create', { name: localLanName() });
        lanSession = { room: result.room, token: result.token, color: 'w', name: localLanName() };
        saveLanSession();
        installLanDataChannel();
        $('lan-sdp-box').value = result.room;
        flippedBoard = false;
        updateLanRoomSummary(result.view || { players: { w: localLanName(), b: '' }, online: { w: true, b: false } });
        connectLanEvents();
        appendChatMessage('System', 'Room created. Share code ' + result.room + ' with your opponent. You are White.');
        showToast('Room ' + result.room + ' created. Share the code with your friend.');
      } catch (err) {
        setLanBadge('Offline', 'warn');
        showToast('Could not create room: ' + err.message, 4200);
      }
    }
    async function acceptLanOffer() {
      const box = $('lan-sdp-box');
      const code = (box.value || '').trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) {
        $('lan-code-area').classList.remove('hidden');
        box.focus();
        showToast('Enter the 5-character room code first.');
        return;
      }
      try {
        await endLanSession(true, true);
        setChessMode('lan');
        $('lan-code-area').classList.remove('hidden');
        setLanBadge('Joining ' + code + '…', 'warn');
        store.set('gm_lan_name', localLanName());
        const result = await lanApi('/api/rooms/join', { room: code, name: localLanName() });
        lanSession = { room: result.room, token: result.token, color: 'b', name: localLanName() };
        saveLanSession();
        installLanDataChannel();
        box.value = result.room;
        flippedBoard = true;
        updateLanRoomSummary(result.view || {});
        connectLanEvents();
        appendChatMessage('System', 'Joined room ' + result.room + '. You are Black.');
        showToast('Joined room ' + result.room + '. You are Black.');
      } catch (err) {
        setLanBadge('Offline', 'warn');
        showToast('Could not join room: ' + err.message, 4200);
      }
    }
    async function endLanSession(notifyServer = true, quiet = false) {
      const old = lanSession;
      if (lanEventSource) { lanEventSource.close(); lanEventSource = null; }
      lanSession = null; lanDataChannel = null; lanMovePending = false;
      if (lanHeartbeatTimer) { clearInterval(lanHeartbeatTimer); lanHeartbeatTimer = null; }
      try { sessionStorage.removeItem('gma_online_room'); } catch (e) {}
      if (old && notifyServer) {
        Versus.left('chess', old.room, old.met);
        try { await lanApi('/api/rooms/action', { room: old.room, token: old.token, action: { type: 'leave' } }); }
        catch (e) { if (!quiet) console.warn('Room leave notice failed:', e.message); }
      }
      const white = $('white-name-input'), black = $('black-name-input');
      if (white) white.readOnly = false;
      if (black) black.readOnly = false;
      updateLanRoomSummary();
    }
    async function leaveLanRoom() {
      await endLanSession(true);
      if (chessMode === 'lan') setChessMode('local');
      setLanBadge('Offline', 'warn');
      appendChatMessage('System', 'You left the room.');
      showToast('You left the online room.');
    }
    async function restoreLanSession() {
      let saved = null;
      try { saved = JSON.parse(sessionStorage.getItem('gma_online_room') || 'null'); } catch (e) {}
      if (!saved || !saved.room || !saved.token || !['w', 'b'].includes(saved.color)) return;
      lanSession = saved;
      installLanDataChannel();
      $('lan-code-area').classList.remove('hidden');
      $('lan-sdp-box').value = saved.room;
      $('lan-player-name').value = saved.name || 'Player';
      setChessMode('lan');
      connectLanEvents();
      setLanBadge('Reconnecting…', 'warn');
    }
    function copyLanCode() {
      const code = $('lan-sdp-box').value.trim();
      if (code) copyText(code, 'Room code copied');
    }
    function appendChatMessage(sender, text) {
      const log = $('lan-chat-log');
      if (!log) return;
      const row = document.createElement('div');
      if (sender === 'System') { row.className = 'chat-sys'; row.textContent = text; }
      else {
        const me = sender === 'You';
        row.className = 'chat-msg' + (me ? ' me' : '');
        row.innerHTML = `<span class="who">${escapeHtml(sender)}</span>${escapeHtml(text)}`;
      }
      log.appendChild(row);
      while (log.children.length > 120) log.firstChild.remove();
      log.scrollTop = log.scrollHeight;
    }
    function sendChatPayload(msg) {
      msg = String(msg || '').trim().slice(0, 220);
      if (!msg) return;
      if (lanSession && lanDataChannel) lanDataChannel.send(JSON.stringify({ type: 'chat', text: msg }));
      else { appendChatMessage('You', msg); showToast('Join an online room to message another player.'); }
      playTone(580, 'sine', 0.06);
    }
    function handleChatSubmit(e) {
      e.preventDefault();
      const inp = $('lan-chat-input');
      sendChatPayload(inp.value);
      inp.value = '';
    }
    function sendQuickTaunt(t) { sendChatPayload(t); }
    function clearLanChat() { $('lan-chat-log').innerHTML = ''; }
