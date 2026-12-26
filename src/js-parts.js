
    /* =========================================================
       0b. PARTS: a tab's code is a file of its own, fetched when the tab is first opened (build.js lists what's in each).
       The page names the files in SITE_FILES. The one-file copy of the site has no SITE_FILES: every part is already in it.
    ========================================================= */
    // what a tab needs before it works; a tab that isn't here only uses the code that's always loaded
    const TAB_PARTS = { chess: ['chess'], arcade: ['arcade'], radar: ['radar'], world: ['world'], music: ['music'], video: ['video'], tiktok: ['video'], sounds: ['sounds'], party: ['party', 'sounds'], admin: ['admin'] };
    const partIn = {}, partHooks = {}, partLoads = {};
    const tabReady = tab => (TAB_PARTS[tab] || []).every(p => partIn[p]);

    // Runs fn once the part's code is in: its own start-up (js-init.js), and whatever else adds to it.
    function onPart(name, fn) { if (partIn[name]) fn(); else (partHooks[name] = partHooks[name] || []).push(fn); }
    function startPart(name) {
      partIn[name] = true;
      const muted = isMuted; isMuted = true; // setting things up makes no sound
      for (const fn of partHooks[name] || []) try { fn(); } catch (e) { console.error(e); }
      isMuted = muted;
    }
    // Why a file of the site couldn't be loaded. After an update the old files are gone, so a page that's still open from before has to be refreshed.
    async function loadError(file) {
      const updated = await fetch('/', { cache: 'no-store' }).then(r => r.text()).then(page => page.includes('SITE_FILES') && !page.includes(file), () => false);
      return Object.assign(new Error(updated ? 'LS Arcade has been updated. Refresh the page to use this.' : 'That didn’t load. Check your connection and try again.'), { updated });
    }
    // Loads parts, each one once. If one can't be loaded it says why, and it can be asked for again.
    function need(...names) {
      return Promise.all(names.map(n => partIn[n] || (partLoads[n] = partLoads[n] || loadScriptOnce(SITE_FILES.parts[n]).then(() => startPart(n), async () => {
        delete partLoads[n];
        throw await loadError(SITE_FILES.parts[n]);
      }))));
    }
    // Runs fn now if the part is in, otherwise as soon as it is.
    function withPart(name, fn) { if (partIn[name]) fn(); else need(name).then(fn, e => showToast(e.message)); }
    // The same for something inside the open tab: dropped if you've left the tab by then. If it can't load, the tab says so.
    function inTab(name, fn) { const tab = currentTab; if (partIn[name]) fn(); else need(name).then(() => { if (currentTab === tab) fn(); }, () => {}); }

    /* What the rest of the site finds before a part is in. The part's own code replaces these when it runs, which only works
       for properties of window: a const, let or function here would clash with it. test/names.js finds any that are missing. */
    const nothing = () => {};
    const STAND_INS = {
      chess: {
        chessMode: 'local', lanSession: null, sizeBoard: nothing, redrawChess: nothing, clearPlanning: nothing, hideBoardBanner: nothing,
        setChessMode: (...a) => inTab('chess', () => setChessMode(...a))
      },
      arcade: {
        currentArcadeGame: 'snake', snakeRunning: false, Four: { net: null }, Pong: { net: null, pause: nothing },
        pauseSnake: nothing, drawSnakeFrame: nothing, resizeArcadeCanvases: nothing, refreshArcadeBests: nothing,
        switchArcadeGame: (...a) => inTab('arcade', () => switchArcadeGame(...a))
      },
      world: { worldMode: 'map', setWorldMode: (...a) => inTab('world', () => setWorldMode(...a)) },
      music: {
        Player: { current: null, el: null, state: 'idle', ytIds: [], ytTry: 0, toggle: nothing, setState: nothing, stop: nothing }, libTab: '',
        renderLib: nothing, updateDock: nothing, resizeMusicCanvases: nothing,
        playStation: (...a) => withPart('music', () => playStation(...a)), setLibTab: (...a) => withPart('music', () => setLibTab(...a))
      },
      video: { VideoPlayer: { item: null, mode: null, yt: null, speedIdx: 0, teardown: nothing }, TikTok: { close: nothing }, toggleCinema: nothing },
      sounds: { SFX_LIST: [], sfxFavs: () => [], sfxStopAll: nothing, sfxPlay: (...a) => withPart('sounds', () => sfxPlay(...a)) }
    };
    for (const p in STAND_INS) Object.assign(window, STAND_INS[p]);
