    /* ---------- one-time note about what's new ---------- */
    function whatsNew() {
      if (!Auth.get() || store.get('nx_whatsnew') === '1' || Party.code) return;
      store.set('nx_whatsnew', '1');
      Party.modal('New on LS Arcade', `<div class="stack">
        <div class="set-row"><div><div class="t">Play in a party</div><div class="d">Up to 8 friends on one link, with eight new party games.</div></div><button class="btn sm primary" onclick="Party.closeModal();switchMainTab('party')">Have a look</button></div>
        <div class="set-row"><div><div class="t">Change the whole look</div><div class="d">The site you know is still the default. There are new looks to try, and you can make your own.</div></div><button class="btn sm" onclick="Party.closeModal();openThemes()">Themes</button></div>
        <div class="set-row"><div><div class="t">Find anything</div><div class="d">Search every game, station and page from one box.</div></div><button class="btn sm" onclick="Party.closeModal();openFind()">Search</button></div>
      </div>`);
    }
