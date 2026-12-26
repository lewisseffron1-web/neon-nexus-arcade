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
    const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const mixHex = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
    const worst = (col, on) => Math.min(...on.map(s => contrast(col, s)));
    // text colour for these backgrounds: the softer pair when it reads, pure black or white when only that does
    const inkOn = (...on) => { const best = pair => pair.reduce((a, b) => worst(b, on) > worst(a, on) ? b : a), soft = best(['#eef1ff', '#10131f']); return worst(soft, on) >= 4.5 ? soft : best(['#ffffff', '#000000']); };
    // Everything written on one background. Picked colours used as text move towards the text colour until they read (4.5:1).
    function inkSet(pre, base, c, also = []) {
      const ink = inkOn(base, ...also), dark = lum(ink) < .3, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ');
      const safe = (col, k) => worst(ink, [base, ...also].map(s => mixHex(s, col, k))) >= 4.5;
      const hi = safe(ink, .1) ? ink : dark ? '#ffffff' : '#000000', low = dark ? mixHex(base, '#000000', .35) : '#000000', lo = safe(low, .32) ? low : dark ? '#ffffff' : '#000000';
      const soft = [.15, .1, .05, 0].find(k => safe(c.accent, k)) || 0;
      const on = [base, ...also].flatMap(s => [s, mixHex(s, hi, .1), mixHex(s, lo, .32), mixHex(s, c.accent, soft)]);
      const fit = col => { for (let k = 0; k < 1; k += .1) { const m = mixHex(col, ink, k); if (worst(m, on) >= 4.5) return m; } return ink; };
      const accent = fit(c.accent), ok = fit('#34d399'), warn = fit('#fbbf24'), bad = fit('#fb7185'), h = rgb(hi), n = rgb(ink), out = {};
      const set = { text: ink, muted: fit(mixHex(ink, base, .28)), faint: fit(mixHex(ink, base, .42)), 'accent-t': accent, 'accent2-t': fit(c.accent2), 'accent-line': accent + '90', 'accent-soft': `rgb(${rgb(c.accent)} / ${soft})`,
        ok, warn, bad, 'ok-text': ok, 'warn-text': warn, 'bad-text': bad, info: fit('#60a5fa'), hi: h, lo: rgb(lo), raise: `rgb(${h} / .045)`, 'raise-2': `rgb(${h} / .08)`, line: `rgb(${n} / .12)`, 'line-2': `rgb(${n} / .26)` };
      for (const k in set) out[`--${pre}${k}`] = set[k];
      return out;
    }
    function customVars(c) {
      const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ');
      const glow = [mixHex(c.bg, c.accent, .16), mixHex(c.bg, c.accent2, .12)], glowOk = worst(inkOn(c.bg, ...glow), [c.bg, ...glow]) >= 4.5; // the drifting background glow, if text still reads over it
      const end = mixHex(c.accent, c.accent2, .45), blend = worst(inkOn(c.accent, end), [c.accent, end]) >= 4.5, night = inkSet('d-', '#0a0d18', c);
      return { '--bg': c.bg, '--bg-2': c.bg, '--panel': c.panel, '--panel-solid': c.panel, '--accent': c.accent, '--accent-2': c.accent2, '--accent-ink': blend ? inkOn(c.accent, end) : inkOn(c.accent), '--accent-end': blend ? end : c.accent, '--glow': glowOk ? 1 : 0,
        '--slot': worst(inkOn(c.panel), [c.panel]) > 8 ? '20%' : '0%', '--shade': rgb(c.bg), '--shade-rail': rgb(c.panel), '--pop': rgb(c.panel), '--pop-dock': rgb(c.panel), '--accent-game': night['--d-accent-t'], '--accent-2-game': night['--d-accent2-t'],
        ...inkSet('', c.bg, c, glowOk ? glow : []), ...inkSet('p-', c.panel, c), ...night };
    }
    let customSet = null;
    function applyCustomVars(on) {
      const s = document.body.style; (customSet || [...s]).forEach(v => s.removeProperty(v)); customSet = []; // at first: what the page put back from ls_look
      if (!on) return false;
      const c = customTheme(), vars = customVars(c);
      for (const k in vars) s.setProperty(k, vars[k]);
      customSet = Object.keys(vars);
      return lum(inkOn(c.panel)) < .3;
    }
    // A theme's styles are a file of their own: nothing is returned when they're in. (A file that failed is listed too, but has no rules to read.)
    const styled = file => [...document.styleSheets].some(s => { try { return String(s.href).startsWith(location.origin + file) && s.cssRules.length > 0; } catch (e) { return false; } });
    function themeStyles(id) {
      const file = window.SITE_FILES && SITE_FILES.themes[id];
      if (!file || styled(file)) return;
      return new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = file; l.onload = ok; l.onerror = () => { l.remove(); no(); }; document.head.append(l); });
    }
    let themePick = '', themeOn = '';
    function changeTheme(id, quiet) {
      const t = themeOf(id), body = document.body, coming = themeStyles(t.id);
      themePick = t.id;
      if (coming) {
        coming.then(() => { if (themePick === t.id) changeTheme(id, quiet); }, () => {
          if (themePick !== t.id) return; // something else was picked since
          if (!quiet) loadError(SITE_FILES.themes[t.id]).then(e => showToast(e.message));
          if (!themeOn) changeTheme('aurora', true);
        });
        return;
      }
      themeOn = t.id;
      THEMES.forEach(x => body.classList.remove('theme-' + x));
      if (t.fonts && !document.getElementById('font-' + t.id)) { const l = document.createElement('link'); l.id = 'font-' + t.id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${t.fonts}&display=swap`; document.head.appendChild(l); }
      const light = applyCustomVars(t.id === 'custom') || !!t.light, newlook = THEMES.indexOf(t.id) > 5 && t.id !== 'custom'; // new looks put the party first on Home
      body.classList.add('theme-' + t.id); body.classList.toggle('light', light); body.classList.toggle('newlook', newlook);
      if (store.get('gm_theme', 'aurora') === t.id || !quiet) rawSet('ls_look', { id: t.id, cls: `theme-${t.id}${light ? ' light' : ''}${newlook ? ' newlook' : ''}`, css: customSet.map(v => v + ':' + body.style.getPropertyValue(v)).join(';') }); // the page starts with this look (build.js)
      const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t.id === 'custom' ? customTheme().bg : t.sw[0];
      const [bg, panel, accent, accent2] = t.sw || Object.values(customTheme()), look = { bg, panel, accent, accent2 };
      rawSet('ai_look', { ...customVars(look), 'color-scheme': lum(inkOn(bg)) < .3 ? 'light' : 'dark' }); // the AI page (ai/web) wears the same colours
      if (!quiet) { store.set('gm_theme', t.id); playTone(520, 'triangle', 0.08); }
      if (typeof drawSnakeFrame === 'function') drawSnakeFrame();
      if (typeof sizeBoard === 'function') requestAnimationFrame(() => { sizeBoard(); resizeArcadeCanvases(); });
      renderThemes(quiet);
    }
    // swatches are drawn in the theme's own colours: rail, title, panel and two tiles
    function themeCard(t) {
      const c = customTheme(), sw = t.sw || [c.bg, c.panel, c.accent, c.accent2], on = store.get('gm_theme', 'aurora') === t.id;
      return `<button class="theme-card ${on ? 'on' : ''}" aria-pressed="${on}" onclick="changeTheme('${t.id}')"><svg viewBox="0 0 160 90" aria-hidden="true"><rect width="160" height="90" fill="${sw[0]}"/><rect width="20" height="90" fill="${sw[1]}"/><rect x="5" y="8" width="10" height="10" rx="2" fill="${sw[2]}"/><rect x="30" y="10" width="60" height="8" fill="${sw[2]}"/><rect x="30" y="26" width="120" height="26" rx="3" fill="${sw[1]}"/><rect x="36" y="33" width="30" height="12" rx="2" fill="${sw[2]}"/><rect x="30" y="59" width="36" height="24" rx="3" fill="${sw[3]}"/><rect x="72" y="59" width="36" height="24" rx="3" fill="${sw[1]}"/><rect x="114" y="59" width="36" height="24" rx="3" fill="${sw[2]}"/></svg><b>${t.name}</b><small>${t.desc}</small></button>`;
    }
    function renderThemes(live) {
      const el = $('theme-grid'); if (!el || $('theme-modal').classList.contains('hidden')) return;
      // choosing colours: leave the pickers alone (redrawing would close the one in use), just refresh the preview
      if (live && store.get('gm_theme') === 'custom' && el.querySelector('.theme-own')) { el.querySelector('.theme-card.on').outerHTML = themeCard(themeOf('custom')); return; }
      const y = el.parentNode.scrollTop, c = customTheme(), orig = THEME_LIST.slice(0, 6), mine = store.get('gm_theme', 'aurora') === 'custom';
      el.innerHTML = `<div class="h3">Original</div><div class="theme-row">${orig.map(themeCard).join('')}</div><div class="h3">New looks</div><div class="theme-row">${THEME_LIST.slice(6).map(themeCard).join('')}</div>` + (mine ? `<div class="theme-own">${[['bg', 'Background'], ['panel', 'Panels'], ['accent', 'Main colour'], ['accent2', 'Second colour']].map(([k, l]) => `<label><input type="color" value="${c[k]}" oninput="setCustomColor('${k}',this.value)">${l}</label>`).join('')}</div>` : '');
      el.parentNode.scrollTop = y;
    }
    function setCustomColor(k, v) { if (!/^#[0-9a-f]{6}$/i.test(v)) return; store.setJson('nx_custom_theme', { ...customTheme(), [k]: v }); changeTheme('custom', true); }
    function randomTheme() { const now = store.get('gm_theme', 'aurora'), pool = THEMES.filter(t => t !== now && t !== 'custom'), t = pool[Math.floor(Math.random() * pool.length)]; changeTheme(t); showToast(themeOf(t).name); }
    function openThemes() { $('theme-modal').classList.remove('hidden'); renderThemes(); }
    function closeThemes() { $('theme-modal').classList.add('hidden'); }
