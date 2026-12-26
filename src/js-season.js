
    /* =========================================================
       8d. SEASONAL: Christmas snow and decorations (auto in December and early January)
    ========================================================= */
    function seasonActive() {
      const pref = store.get('nx_season', 'auto');
      if (pref === 'on') return true;
      if (pref === 'off') return false;
      const d = new Date(), m = d.getMonth(), day = d.getDate();
      return m === 11 || (m === 0 && day <= 6);
    }
    function seasonGreeting() {
      if (!seasonActive()) return '';
      const d = new Date(), m = d.getMonth(), day = d.getDate();
      if (m === 11 && day === 24) return 'Happy Christmas Eve 🎄';
      if (m === 11 && day === 25) return 'Merry Christmas 🎅';
      if (m === 11 && day === 26) return 'Happy Boxing Day 🎁';
      if ((m === 11 && day === 31) || (m === 0 && day === 1)) return 'Happy New Year 🎆';
      if (m === 11) return `${25 - day > 0 ? (25 - day) + (25 - day === 1 ? ' day' : ' days') + ' until Christmas 🎄' : 'Festive season 🎄'}`;
      return 'Festive season ❄️';
    }
    const Snow = {
      flakes: [], raf: 0, canvas: null, w: 0, h: 0, last: 0,
      start() {
        if (this.raf) return;
        this.canvas = $('snow-canvas'); if (!this.canvas) return;
        this.resize();
        const count = Math.round(Math.min(140, this.w * this.h / 14000));
        this.flakes = Array.from({ length: count }, () => this.flake(true));
        this.last = performance.now();
        const step = now => {
          this.raf = requestAnimationFrame(step);
          if (document.hidden) return;
          const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
          this.draw(dt, now / 1000);
        };
        this.raf = requestAnimationFrame(step);
      },
      stop() { cancelAnimationFrame(this.raf); this.raf = 0; const c = this.canvas; if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); },
      flake(anywhere) {
        const z = Math.random();
        return { x: Math.random() * this.w, y: anywhere ? Math.random() * this.h : -10, r: 0.8 + z * 2.4, vy: 14 + z * 36, sway: 8 + Math.random() * 22, ph: Math.random() * 6.3, a: 0.35 + z * 0.55 };
      },
      resize() {
        const c = this.canvas; if (!c) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.w = window.innerWidth; this.h = window.innerHeight;
        c.width = Math.round(this.w * dpr); c.height = Math.round(this.h * dpr);
        c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      },
      draw(dt, t) {
        const g = this.canvas.getContext('2d');
        g.clearRect(0, 0, this.w, this.h);
        g.fillStyle = '#fff';
        for (const f of this.flakes) {
          f.y += f.vy * dt;
          const x = f.x + Math.sin(t * 0.8 + f.ph) * f.sway;
          if (f.y > this.h + 10) Object.assign(f, this.flake(false));
          g.globalAlpha = f.a;
          g.beginPath(); g.arc(x, f.y, f.r, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      }
    };
    function applySeason() {
      const on = seasonActive();
      document.body.classList.toggle('xmas', on);
      const still = document.body.classList.contains('reduce-motion');
      if (on && !still) Snow.start(); else Snow.stop();
      const sel = $('setting-season'); if (sel) sel.value = store.get('nx_season', 'auto');
    }
    function setSeason(v) { store.set('nx_season', v); applySeason(); renderHome(); }
    window.addEventListener('resize', () => { if (Snow.raf) Snow.resize(); });

    /* ---------- installable app ---------- */
    let installPrompt = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; const b = $('install-row'); if (b) b.classList.remove('hidden'); });
    window.addEventListener('appinstalled', () => { installPrompt = null; showToast('LS Arcade is installed'); const b = $('install-row'); if (b) b.classList.add('hidden'); });
    async function installApp() {
      if (installPrompt) { installPrompt.prompt(); try { await installPrompt.userChoice; } catch (e) {} installPrompt = null; return; }
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      showToast(ios ? 'In Safari, tap Share, then "Add to Home Screen"' : 'Use your browser menu: "Install app" or "Add to Home screen"', 5000);
    }
    function registerServiceWorker() {
      if (!serverAvailable || !('serviceWorker' in navigator)) return;
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      if (window.SITE_FILES && window.caches && !(navigator.connection || {}).saveData) setTimeout(() => keepSite().catch(() => {}), 3000); // once things are quiet
    }
    // Keeps every file of the site in the browser: tabs then open at once, and it all works without a connection (sw.js).
    // The page goes in last and the old files go out after it, so the copy that's used is always a whole one.
    async function keepSite() {
      const { shell, base, parts, themes } = SITE_FILES, files = [shell, base, ...Object.values(parts), ...Object.values(themes)];
      const kept = await caches.open('ls-app'), had = (await kept.keys()).map(r => new URL(r.url).pathname);
      for (const f of files) if (!had.includes(f)) await kept.add(f);
      const page = await fetch('/', { cache: 'no-cache' }); // only sent again if it changed
      if (!(await page.clone().text()).includes(JSON.stringify(SITE_FILES))) return; // updated in the meantime: the next visit does it
      await kept.put('/', page);
      for (const f of had) if (f !== '/' && !files.includes(f)) await kept.delete(f);
    }
