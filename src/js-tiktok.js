
    /* =========================================================
       8n. TIKTOK: a shared list you scroll through, one video to a screen.
       Only the video on screen has a player, so nothing plays behind it.
    ========================================================= */
    const TikTok = {
      list: [], at: '', seen: null,
      async open(top) {
        const feed = $('tt-feed');
        if (!this.list.length) feed.innerHTML = '<div class="empty">Loading…</div>';
        try { this.list = (await api('/api/tiktoks')).list; }
        catch (e) { feed.innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`; return; }
        if (currentTab === 'tiktok') this.draw(top ? '' : this.at);
      },
      draw(at) {
        const feed = $('tt-feed'), me = (Auth.get() || {}).name, admin = !!AdminAuth.get(), n = this.list.length;
        this.close();
        feed.innerHTML = this.list.map((t, i) => `<article class="tt-slide" data-id="${escapeHtml(t.id)}" aria-label="TikTok ${i + 1} of ${n}, added by ${escapeHtml(t.by)}"><div class="tt-frame"></div>
          <div class="tt-side"><button class="btn icon" onclick="TikTok.go(-1)" aria-label="Previous TikTok" ${i ? '' : 'disabled'}>▲</button><button class="btn icon primary" onclick="TikTok.go(1)" aria-label="Next TikTok">▼</button>
          ${admin || t.by === me ? `<button class="btn icon" onclick="TikTok.remove('${escapeHtml(t.id)}')" aria-label="Remove this TikTok">${icon('trash')}</button>` : ''}<small>${i + 1}/${n}<br>${escapeHtml(t.by)}</small></div></article>`).join('')
          + `<div class="tt-slide tt-end"><div class="empty">${n ? 'That’s all of them. Add one above to keep it going.' : 'No TikToks yet. Paste a link above to add the first one.'}${n ? '<br><br><button class="btn" onclick="TikTok.go(-Infinity)">Back to the top</button>' : ''}</div></div>`;
        const start = [...feed.children].find(s => s.dataset.id === at);
        feed.scrollTop = start ? start.offsetTop - feed.offsetTop : 0;
        this.seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) this.show(e.target); }, { root: feed, threshold: 0.6 });
        for (const s of feed.children) this.seen.observe(s);
      },
      show(slide) {
        const id = slide.dataset.id || '';
        if (slide.querySelector('iframe')) return;
        $('tt-feed').querySelectorAll('iframe').forEach(f => f.remove());
        this.at = id;
        if (!id) return;
        if (Player.state === 'playing') { Player.toggle(); showToast('Paused the music so you can watch'); }
        const f = document.createElement('iframe');
        f.src = tiktokPlayer(id); f.title = 'TikTok player';
        f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        slide.querySelector('.tt-frame').appendChild(f);
      },
      go(by) {
        const feed = $('tt-feed'), all = [...feed.children], now = Math.round(feed.scrollTop / feed.clientHeight);
        const to = all[Math.max(0, Math.min(all.length - 1, now + by))];
        if (to) feed.scrollTo({ top: to.offsetTop - feed.offsetTop, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      },
      close() { if (this.seen) this.seen.disconnect(); this.seen = null; $('tt-feed').querySelectorAll('iframe').forEach(f => f.remove()); },
      async add() {
        const box = $('tt-url'), item = parseVideoUrl(box.value);
        if (!item || item.type !== 'tiktok') { showToast('Paste a link to one TikTok video'); return; }
        if (!Auth.get()) { showToast('Sign in on your Profile to add TikToks'); return; }
        const id = await tiktokId(item);
        if (!id) { showToast('Can’t open that short link. Open it in a browser and copy the full address.', 5000); return; }
        try { await api('/api/tiktoks', { method: 'POST', body: { id } }); } catch (e) { showToast(e.message); return; }
        box.value = '';
        showToast('Added for everyone');
        this.open(true);
      },
      async remove(id) {
        if (!confirm('Remove this TikTok for everyone?')) return;
        const t = this.list.find(x => x.id === id), mine = t && t.by === (Auth.get() || {}).name;
        try { if (mine) await api('/api/tiktoks/remove', { method: 'POST', body: { id } }); else await adminApi('tiktok-remove', { id }); } catch (e) { showToast(e.message); return; }
        const i = this.list.indexOf(t);
        this.at = (this.list[i + 1] || {}).id || '';
        this.open();
      }
    };
