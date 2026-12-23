    function openFind() { showToast('Search is on its way'); }
    function onCatalogue() {}
    function similarGames(g, n) { return ALL_GAMES.filter(x => x.cat === g.cat && x.id !== g.id).slice(0, n); }
