    /* =========================================================
       2b. THEMES: the original look (in six colours), whole new looks (src/themes/*.css), and
       one you make yourself. A theme is one class on <body>; `light` marks the bright ones.
    ========================================================= */
    // sw: page, panel, accent, second colour (the little preview). fonts: loaded only when picked.
    const THEME_LIST = [
      { id: 'aurora', name: 'Original', desc: 'The look you know', sw: ['#05070f', '#0f1428', '#5eead4', '#a78bfa'] },
      { id: 'cyberpunk', name: 'Cyberpunk', desc: 'Original in hot pink', sw: ['#07030f', '#1a0a2c', '#ff4d8d', '#facc15'] },
      { id: 'midnight', name: 'Midnight', desc: 'Original in deep blue', sw: ['#03040a', '#0e1022', '#818cf8', '#38bdf8'] },
      { id: 'emerald', name: 'Emerald', desc: 'Original in green', sw: ['#020d0a', '#062a1f', '#34d399', '#bef264'] },
      { id: 'sunset', name: 'Sunset', desc: 'Original in orange', sw: ['#0c0507', '#2a1014', '#fb923c', '#f43f5e'] },
      { id: 'slate', name: 'Slate', desc: 'Original in grey-blue', sw: ['#0b0f17', '#172033', '#38bdf8', '#f472b6'] },
      { id: 'arcade', name: 'Player Select', desc: 'Fighting-game menus and arcade carpet', sw: ['#0d1136', '#171d4e', '#3df0d0', '#ff4f9a'], fonts: 'Saira:ital,wdth,wght@0,50..125,400..900;1,50..125,400..900&family=Tilt+Neon' },
      { id: 'table', name: 'Games Table', desc: 'Green table, playing cards, counters', sw: ['#14523f', '#0d3f30', '#f2b632', '#ffffff'], fonts: 'Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800' },
      { id: 'pier', name: 'Seaside Pier', desc: 'Awnings, tickets and sky', light: true, sw: ['#bde4f1', '#ffffff', '#e32f2b', '#ffcb2b'], fonts: 'Chango&family=Figtree:wght@400..900' },
      { id: 'console', name: 'Game Console', desc: 'Chunky cartridges on a shelf', light: true, sw: ['#d3d8dc', '#f3f5f6', '#ff5b2e', '#2d5bff'], fonts: 'Anybody:wdth,wght@50..150,400..900&family=Onest:wght@400..900' },
      { id: 'fight', name: 'Fight Night', desc: 'Loud yellow boxing poster', light: true, sw: ['#ffd400', '#ffffff', '#d42a20', '#17150f'], fonts: 'Anton&family=Familjen+Grotesk:wght@400..700' },
      { id: 'handheld', name: 'Handheld', desc: 'Four greens and big pixels', light: true, sw: ['#c4cfa1', '#9bad5b', '#2f4a27', '#6b8c3a'], fonts: 'Pixelify+Sans:wght@400..700' },
      { id: 'desktop', name: 'Old Computer', desc: 'Grey windows and title bars', light: true, sw: ['#008080', '#c0c0c0', '#000080', '#ffffff'], fonts: 'Arimo:wght@400..700' },
      { id: 'notebook', name: 'Doodle Book', desc: 'Biro on squared paper', light: true, sw: ['#fdfdf8', '#ffffff', '#1f4fd8', '#e4405f'], fonts: 'Gaegu:wght@400;700&family=Patrick+Hand' },
      { id: 'space', name: 'Star Cruiser', desc: 'A spaceship’s control deck', sw: ['#0a0c10', '#1a1f27', '#ffb000', '#5fd0ff'], fonts: 'Oxanium:wght@400..800' },
      { id: 'candy', name: 'Sweet Shop', desc: 'Squishy, sugary and bright', light: true, sw: ['#ffe3ef', '#ffffff', '#ff4f8b', '#35c9b5'], fonts: 'Baloo+2:wght@400..800' },
      { id: 'jungle', name: 'Jungle Temple', desc: 'Carved stone, vines and gold', sw: ['#16241b', '#3a4438', '#f0b429', '#58c26b'], fonts: 'Grenze+Gotisch:wght@400..900&family=Alegreya+Sans:wght@400;500;700;800' },
      { id: 'custom', name: 'Your own', desc: 'Pick the colours yourself', sw: null }
    ];
    const THEMES = THEME_LIST.map(t => t.id);
    const themeOf = id => THEME_LIST.find(t => t.id === id) || THEME_LIST[0];
    const CUSTOM_DEFAULT = { bg: '#10131f', panel: '#1c2133', accent: '#ff7ac6', accent2: '#7ad7ff' };
    function customTheme() { return { ...CUSTOM_DEFAULT, ...store.json('nx_custom_theme', {}) }; }
    const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const inkOn = hex => lum(hex) > .3 ? '#10131f' : '#ffffff';
    const CUSTOM_VARS = ['--bg', '--bg-2', '--panel', '--panel-solid', '--accent', '--accent-2', '--accent-ink', '--accent-soft', '--accent-line', '--text', '--muted', '--faint', '--hi', '--shade', '--shade-rail', '--pop', '--pop-dock'];
    function applyCustomVars(on) {
      const s = document.body.style; CUSTOM_VARS.forEach(v => s.removeProperty(v));
      if (!on) return false;
      const c = customTheme(), light = lum(c.panel) > .3, ink = inkOn(c.panel), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ');
      const set = { '--bg': c.bg, '--bg-2': c.bg, '--panel': c.panel, '--panel-solid': c.panel, '--accent': c.accent, '--accent-2': c.accent2, '--accent-ink': inkOn(c.accent), '--accent-soft': c.accent + '26', '--accent-line': c.accent + '70', '--text': ink, '--muted': `color-mix(in srgb, ${ink} 72%, ${c.panel})`, '--faint': `color-mix(in srgb, ${ink} 55%, ${c.panel})`, '--hi': rgb(ink), '--shade': rgb(c.bg), '--shade-rail': rgb(c.panel), '--pop': rgb(c.panel), '--pop-dock': rgb(c.panel) };
      for (const k in set) s.setProperty(k, set[k]);
      return light;
    }
    function changeTheme(id, quiet) {
      const t = themeOf(id), body = document.body;
      THEMES.forEach(x => body.classList.remove('theme-' + x));
      if (t.fonts && !document.getElementById('font-' + t.id)) { const l = document.createElement('link'); l.id = 'font-' + t.id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${t.fonts}&display=swap`; document.head.appendChild(l); }
      const light = applyCustomVars(t.id === 'custom');
      body.classList.add('theme-' + t.id); body.classList.toggle('light', !!t.light || light);
      body.classList.toggle('newlook', THEMES.indexOf(t.id) > 5 && t.id !== 'custom'); // new looks put the party first on Home
      const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t.id === 'custom' ? customTheme().bg : t.sw[0];
      if (!quiet) { store.set('gm_theme', t.id); playTone(520, 'triangle', 0.08); }
      if (typeof drawSnakeFrame === 'function') drawSnakeFrame();
      if (typeof sizeBoard === 'function') requestAnimationFrame(() => { sizeBoard(); resizeArcadeCanvases(); });
      renderThemes();
    }
    // swatches are drawn in the theme's own colours: rail, title, panel and two tiles
    function themeCard(t) {
      const c = customTheme(), sw = t.sw || [c.bg, c.panel, c.accent, c.accent2], on = store.get('gm_theme', 'aurora') === t.id;
      return `<button class="theme-card ${on ? 'on' : ''}" aria-pressed="${on}" onclick="changeTheme('${t.id}')"><svg viewBox="0 0 160 90" aria-hidden="true"><rect width="160" height="90" fill="${sw[0]}"/><rect width="20" height="90" fill="${sw[1]}"/><rect x="5" y="8" width="10" height="10" rx="2" fill="${sw[2]}"/><rect x="30" y="10" width="60" height="8" fill="${sw[2]}"/><rect x="30" y="26" width="120" height="26" rx="3" fill="${sw[1]}"/><rect x="36" y="33" width="30" height="12" rx="2" fill="${sw[2]}"/><rect x="30" y="59" width="36" height="24" rx="3" fill="${sw[3]}"/><rect x="72" y="59" width="36" height="24" rx="3" fill="${sw[1]}"/><rect x="114" y="59" width="36" height="24" rx="3" fill="${sw[2]}"/></svg><b>${t.name}</b><small>${t.desc}</small></button>`;
    }
    function renderThemes() {
      const el = $('theme-grid'); if (!el || $('theme-modal').classList.contains('hidden')) return;
      const y = el.parentNode.scrollTop, c = customTheme(), orig = THEME_LIST.slice(0, 6), mine = store.get('gm_theme', 'aurora') === 'custom';
      el.innerHTML = `<div class="h3">Original</div><div class="theme-row">${orig.map(themeCard).join('')}</div><div class="h3">New looks</div><div class="theme-row">${THEME_LIST.slice(6).map(themeCard).join('')}</div>` + (mine ? `<div class="theme-own">${[['bg', 'Background'], ['panel', 'Panels'], ['accent', 'Main colour'], ['accent2', 'Second colour']].map(([k, l]) => `<label><input type="color" value="${c[k]}" onchange="setCustomColor('${k}',this.value)">${l}</label>`).join('')}</div>` : '');
      el.parentNode.scrollTop = y;
    }
    function setCustomColor(k, v) { if (!/^#[0-9a-f]{6}$/i.test(v)) return; store.setJson('nx_custom_theme', { ...customTheme(), [k]: v }); changeTheme('custom'); }
    function randomTheme() { const now = store.get('gm_theme', 'aurora'), pool = THEMES.filter(t => t !== now && t !== 'custom'); changeTheme(pool[Math.floor(Math.random() * pool.length)]); showToast(themeOf(store.get('gm_theme')).name); }
    function openThemes() { $('theme-modal').classList.remove('hidden'); renderThemes(); }
    function closeThemes() { $('theme-modal').classList.add('hidden'); }
