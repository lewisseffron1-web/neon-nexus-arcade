
    /* ---------- one-time note about what's new ---------- */
    const WHATS_NEW = '5'; // add one when the list below changes, so everyone sees it once more
    function whatsNew() {
      if (!Auth.get() || store.get('nx_whatsnew') === WHATS_NEW || Party.code) return;
      store.set('nx_whatsnew', WHATS_NEW);
      Party.modal('New on LS Arcade', `<div class="stack">
        <div class="set-row"><div><div class="t">Night Train</div><div class="d">A new game to play together. You’re the crew of the last train out, and something follows it. Up to 4 people with a code, or on your own with bot mates.</div></div><button class="btn sm primary" onclick="Party.closeModal();switchMainTab('games');openGame('list','night-train')">Play</button></div>
        <div class="set-row"><div><div class="t">Undercut racing</div><div class="d">3D racing with tyres, rain and damage. Qualify for your place on the grid and race for a championship, alone or with friends on the same Wi-Fi.</div></div><button class="btn sm" onclick="Party.closeModal();switchMainTab('games');openGame('list','undercut')">Play</button></div>
        <div class="set-row"><div><div class="t">Nimbus Nine golf</div><div class="d">27 holes above the clouds, now with new scenery and lighting. Play today’s three holes and see where you come on the leaderboard.</div></div><button class="btn sm" onclick="Party.closeModal();switchMainTab('games');openGame('list','nimbus-nine')">Play</button></div>
        <div class="set-row"><div><div class="t">AI chat</div><div class="d">It runs on your own computer, so nothing you type is sent anywhere. It’s a 2.6 GB download the first time.</div></div><button class="btn sm" onclick="Party.closeModal();openAI()">Open</button></div>
        <div class="set-row"><div><div class="t">TikToks</div><div class="d">Scroll through a list everyone can add to.</div></div><button class="btn sm" onclick="Party.closeModal();switchMainTab('tiktok')">Watch</button></div>
      </div>`);
    }
