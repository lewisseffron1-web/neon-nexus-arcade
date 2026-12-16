
    /* =========================================================
       8b. SOUNDBOARD: pads of synthesised sound effects (no audio files), plus your own recordings
    ========================================================= */
    const SFX = { master: null, noiseBuf: null, playing: new Map(), volume: +store.get('nx_sfx_vol', '0.8'), overlap: store.get('nx_sfx_overlap', '1') === '1', cat: 'all', q: '', custom: [], buffers: new Map(), rec: null };
    function sfxCtx() {
      const c = getAudioCtx();
      if (!SFX.master) { SFX.master = c.createGain(); SFX.master.gain.value = SFX.volume; SFX.master.connect(c.destination); }
      return c;
    }
    function sfxNoise(c) {
      if (SFX.noiseBuf) return SFX.noiseBuf;
      const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return (SFX.noiseBuf = b);
    }
    // Building blocks. Every helper schedules on `bus` (one gain node per press) so a press can be stopped.
    function sTone(c, bus, o) {
      const t = c.currentTime + (o.t || 0) + 0.01, d = o.d || 0.2, v = o.v ?? 0.3;
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) (o.lin ? osc.frequency.linearRampToValueAtTime(o.f2, t + (o.glide || d)) : osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.glide || d)));
      if (o.detune) osc.detune.value = o.detune;
      if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + d + 0.05); }
      const a = o.a ?? 0.005;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + a);
      if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      let node = osc;
      if (o.lp || o.bp || o.hp) { const f = c.createBiquadFilter(); f.type = o.lp ? 'lowpass' : o.bp ? 'bandpass' : 'highpass'; f.frequency.value = o.lp || o.bp || o.hp; f.Q.value = o.q || 0.8; node.connect(f); node = f; }
      node.connect(g); g.connect(bus);
      osc.start(t); osc.stop(t + d + 0.05);
    }
    function sNoise(c, bus, o) {
      const t = c.currentTime + (o.t || 0) + 0.01, d = o.d || 0.2, v = o.v ?? 0.3;
      const src = c.createBufferSource(); src.buffer = sfxNoise(c); src.loop = true;
      const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 2000, t); f.Q.value = o.q || 0.7;
      if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + (o.glide || d));
      const g = c.createGain();
      const a = o.a ?? 0.003;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + a);
      if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(f); f.connect(g); g.connect(bus);
      src.start(t, Math.random() * 1.5); src.stop(t + d + 0.05);
    }
    const seq = (c, bus, notes, base) => notes.forEach(([f, t, d, extra]) => sTone(c, bus, { ...base, f, t, d, ...(extra || {}) }));
    const N = n => 440 * Math.pow(2, (n - 69) / 12); // midi note -> Hz

    const SFX_CATS = [['all', 'All'], ['fav', '★ Favourites'], ['react', 'Reactions'], ['game', 'Game'], ['toon', 'Cartoon'], ['drum', 'Drums & music'], ['alert', 'Alerts & world'], ['mine', 'My sounds']];
    const SFX_LIST = [
      // --- reactions ---
      { id: 'airhorn', name: 'Air horn', cat: 'react', e: '📯', c: '#f97316', d: 1.6, play: (c, b) => { [[0, .2], [.27, .2], [.54, .95]].forEach(([t, d]) => [0, 7, -6].forEach(det => sTone(c, b, { type: 'sawtooth', f: 415, f2: 440, glide: .06, t, d, v: .16, a: .01, hold: d - .1, lp: 2600, detune: det }))); } },
      { id: 'rimshot', name: 'Ba-dum-tss', cat: 'react', e: '🥁', c: '#eab308', d: 1.6, play: (c, b) => { sTone(c, b, { f: 240, f2: 150, t: 0, d: .28, v: .5 }); sNoise(c, b, { type: 'bandpass', f: 1800, t: 0, d: .12, v: .25 }); sTone(c, b, { f: 160, f2: 90, t: .2, d: .34, v: .55 }); sNoise(c, b, { type: 'highpass', f: 5500, t: .44, d: 1.1, v: .28, a: .002 }); } },
      { id: 'sadtrom', name: 'Sad trombone', cat: 'react', e: '😢', c: '#64748b', d: 2.4, play: (c, b) => seq(c, b, [[N(62), 0, .42], [N(61), .42, .42], [N(60), .84, .42], [N(59), 1.26, 1.1, { vib: [6, 7] }]], { type: 'sawtooth', v: .2, a: .04, hold: .25, lp: 1100 }) },
      { id: 'applause', name: 'Applause', cat: 'react', e: '👏', c: '#22c55e', d: 3, play: (c, b) => { for (let i = 0; i < 170; i++) { const t = Math.random() * 2.7; const env = Math.min(1, t / .5) * Math.min(1, (2.9 - t) / .8); sNoise(c, b, { type: 'bandpass', f: 1200 + Math.random() * 2200, q: 1.4, t, d: .045, v: .32 * env }); } } },
      { id: 'wrong', name: 'Wrong buzzer', cat: 'react', e: '❌', c: '#ef4444', d: .9, play: (c, b) => { sTone(c, b, { type: 'square', f: 110, t: 0, d: .8, v: .14, hold: .6 }); sTone(c, b, { type: 'sawtooth', f: 116, t: 0, d: .8, v: .1, hold: .6 }); } },
      { id: 'correct', name: 'Correct!', cat: 'react', e: '✅', c: '#10b981', d: 1.2, play: (c, b) => { sTone(c, b, { f: N(83), t: 0, d: .5, v: .3 }); sTone(c, b, { f: N(88), t: .12, d: 1, v: .3 }); sTone(c, b, { f: N(100), t: .12, d: .6, v: .06 }); } },
      { id: 'drumroll', name: 'Drum roll', cat: 'react', e: '🎖️', c: '#a855f7', d: 3, play: (c, b) => { let t = 0, gap = .085; while (t < 2.1) { sNoise(c, b, { type: 'bandpass', f: 2400, q: .6, t, d: .07, v: .12 + t * .08 }); sTone(c, b, { type: 'triangle', f: 190, t, d: .05, v: .1 }); t += gap; gap = Math.max(.045, gap * .985); } sTone(c, b, { f: 120, f2: 50, t: 2.15, d: .4, v: .6 }); sNoise(c, b, { type: 'highpass', f: 4500, t: 2.15, d: .85, v: .35 }); } },
      { id: 'suspense', name: 'Dun dun dunn', cat: 'react', e: '😱', c: '#7c3aed', d: 2.6, play: (c, b) => seq(c, b, [[N(48), 0, .38], [N(47), .45, .38], [N(46), .9, 1.6, { vib: [5, 3] }]], { type: 'sawtooth', v: .2, a: .02, hold: .25, lp: 900 }) },
      { id: 'tada', name: 'Ta-da!', cat: 'react', e: '🎉', c: '#ec4899', d: 1.8, play: (c, b) => { [N(60), N(64), N(67)].forEach(f => sTone(c, b, { type: 'sawtooth', f, t: 0, d: .2, v: .09, lp: 2200 })); [N(72), N(76), N(79), N(84)].forEach(f => sTone(c, b, { type: 'sawtooth', f, t: .2, d: 1.5, v: .08, a: .02, hold: .7, lp: 2600, vib: [5.5, 4] })); } },
      { id: 'crickets', name: 'Awkward crickets', cat: 'react', e: '🦗', c: '#84cc16', d: 3, play: (c, b) => { [0, .9, 1.9].forEach(g => [0, .09, .18].forEach(o => sTone(c, b, { f: 4400, t: g + o, d: .06, v: .12, vib: [55, 400] }))); } },
      { id: 'laughtrack', name: 'Ha-ha horn', cat: 'react', e: '😂', c: '#f59e0b', d: 1.5, play: (c, b) => [0, .22, .44, .66].forEach((t, i) => sTone(c, b, { type: 'square', f: N(70 - i), t, d: .18, v: .12, lp: 1800, a: .01 })) },
      { id: 'record', name: 'Record scratch', cat: 'react', e: '💿', c: '#0ea5e9', d: .6, play: (c, b) => { sNoise(c, b, { type: 'bandpass', f: 3200, f2: 500, glide: .18, q: 3, t: 0, d: .2, v: .5 }); sNoise(c, b, { type: 'bandpass', f: 600, f2: 2600, glide: .2, q: 3, t: .2, d: .25, v: .45 }); } },

      // --- game ---
      { id: 'coin', name: 'Coin', cat: 'game', e: '🪙', c: '#facc15', d: .6, play: (c, b) => { sTone(c, b, { type: 'square', f: N(84), t: 0, d: .07, v: .12 }); sTone(c, b, { type: 'square', f: N(91), t: .07, d: .45, v: .12 }); } },
      { id: 'jump', name: 'Jump', cat: 'game', e: '🦘', c: '#38bdf8', d: .3, play: (c, b) => sTone(c, b, { type: 'square', f: 180, f2: 760, glide: .16, t: 0, d: .22, v: .12 }) },
      { id: 'powerup', name: 'Power up', cat: 'game', e: '⚡', c: '#a3e635', d: 1, play: (c, b) => { for (let i = 0; i < 12; i++) sTone(c, b, { type: 'square', f: N(60 + i * 2 + (i % 3)), t: i * .055, d: .09, v: .1 }); } },
      { id: 'laser', name: 'Laser', cat: 'game', e: '🔫', c: '#f43f5e', d: .35, play: (c, b) => sTone(c, b, { type: 'sawtooth', f: 1900, f2: 110, glide: .26, t: 0, d: .3, v: .16, lp: 5000 }) },
      { id: 'explode', name: 'Explosion', cat: 'game', e: '💥', c: '#ea580c', d: 2, play: (c, b) => { sNoise(c, b, { f: 1600, f2: 60, glide: 1.4, t: 0, d: 1.8, v: .8, a: .004 }); sTone(c, b, { f: 90, f2: 28, t: 0, d: 1, v: .7 }); } },
      { id: 'levelup', name: 'Level up', cat: 'game', e: '🆙', c: '#22d3ee', d: 1.2, play: (c, b) => { seq(c, b, [[N(72), 0, .12], [N(76), .1, .12], [N(79), .2, .12], [N(84), .3, .7]], { type: 'triangle', v: .25 }); for (let i = 0; i < 6; i++) sTone(c, b, { f: N(96 + i), t: .35 + i * .06, d: .2, v: .05 }); } },
      { id: 'gameover', name: 'Game over', cat: 'game', e: '💀', c: '#6b7280', d: 2, play: (c, b) => seq(c, b, [[N(67), 0, .3], [N(64), .32, .3], [N(60), .64, .3], [N(55), .96, 1, { vib: [5, 4] }]], { type: 'square', v: .11, lp: 2000 }) },
      { id: 'extralife', name: 'Extra life', cat: 'game', e: '💚', c: '#4ade80', d: .9, play: (c, b) => seq(c, b, [[N(83), 0, .1], [N(86), .1, .1], [N(90), .2, .1], [N(93), .3, .1], [N(95), .4, .4]], { type: 'square', v: .1 }) },
      { id: 'hurt', name: 'Ouch', cat: 'game', e: '🤕', c: '#fb7185', d: .35, play: (c, b) => { sTone(c, b, { type: 'square', f: 420, f2: 130, glide: .22, t: 0, d: .26, v: .12 }); sNoise(c, b, { f: 1800, t: 0, d: .1, v: .15 }); } },
      { id: 'teleport', name: 'Teleport', cat: 'game', e: '🌀', c: '#8b5cf6', d: .9, play: (c, b) => sTone(c, b, { f: 180, f2: 2200, glide: .7, t: 0, d: .8, v: .2, vib: [24, 60] }) },
      { id: 'select', name: 'Menu blip', cat: 'game', e: '🕹️', c: '#14b8a6', d: .2, play: (c, b) => { sTone(c, b, { type: 'square', f: N(79), t: 0, d: .05, v: .1 }); sTone(c, b, { type: 'square', f: N(86), t: .05, d: .1, v: .1 }); } },
      { id: 'countdown', name: 'Race start', cat: 'game', e: '🏁', c: '#e11d48', d: 3.4, play: (c, b) => { [0, 1, 2].forEach(t => sTone(c, b, { type: 'square', f: N(69), t, d: .3, v: .12, hold: .2 })); sTone(c, b, { type: 'square', f: N(81), t: 3, d: .5, v: .12, hold: .35 }); } },

      // --- cartoon ---
      { id: 'slideup', name: 'Slide whistle up', cat: 'toon', e: '⬆️', c: '#06b6d4', d: .8, play: (c, b) => sTone(c, b, { f: 380, f2: 1700, glide: .65, t: 0, d: .75, v: .25, a: .03, hold: .5, vib: [7, 12] }) },
      { id: 'slidedown', name: 'Slide whistle down', cat: 'toon', e: '⬇️', c: '#0891b2', d: .9, play: (c, b) => sTone(c, b, { f: 1700, f2: 320, glide: .75, t: 0, d: .85, v: .25, a: .03, hold: .6, vib: [7, 12] }) },
      { id: 'boing', name: 'Boing', cat: 'toon', e: '🌀', c: '#f472b6', d: .9, play: (c, b) => sTone(c, b, { type: 'triangle', f: 160, f2: 420, glide: .12, t: 0, d: .8, v: .35, vib: [16, 70] }) },
      { id: 'pop', name: 'Pop', cat: 'toon', e: '🫧', c: '#38bdf8', d: .15, play: (c, b) => { sTone(c, b, { f: 900, f2: 160, glide: .05, t: 0, d: .08, v: .5 }); sNoise(c, b, { type: 'highpass', f: 2000, t: 0, d: .02, v: .2 }); } },
      { id: 'whoosh', name: 'Whoosh', cat: 'toon', e: '💨', c: '#94a3b8', d: .7, play: (c, b) => sNoise(c, b, { type: 'bandpass', f: 300, f2: 2800, glide: .3, q: 1.2, t: 0, d: .6, v: .6, a: .2 }) },
      { id: 'bonk', name: 'Bonk', cat: 'toon', e: '🔨', c: '#d97706', d: .4, play: (c, b) => { sTone(c, b, { type: 'triangle', f: 330, f2: 140, glide: .15, t: 0, d: .3, v: .5 }); sNoise(c, b, { type: 'bandpass', f: 900, q: 4, t: 0, d: .08, v: .5 }); } },
      { id: 'tiptoe', name: 'Tiptoe', cat: 'toon', e: '🐾', c: '#c084fc', d: 1.8, play: (c, b) => [64, 67, 64, 67, 65, 69, 65, 69].forEach((n, i) => sTone(c, b, { type: 'triangle', f: N(n), t: i * .2, d: .14, v: .3 })) },
      { id: 'fall', name: 'Long fall', cat: 'toon', e: '🪂', c: '#0ea5e9', d: 2.3, play: (c, b) => { sTone(c, b, { f: 1900, f2: 260, glide: 1.7, t: 0, d: 1.75, v: .22, a: .05, hold: 1.4, vib: [6, 10] }); sTone(c, b, { f: 110, f2: 40, t: 1.85, d: .4, v: .8 }); sNoise(c, b, { f: 600, t: 1.85, d: .3, v: .5 }); } },
      { id: 'honk', name: 'Bike horn', cat: 'toon', e: '📢', c: '#fbbf24', d: .8, play: (c, b) => [0, .36].forEach(t => { sTone(c, b, { type: 'square', f: 340, t, d: .26, v: .12, hold: .15, lp: 1400 }); sTone(c, b, { type: 'sawtooth', f: 343, t, d: .26, v: .08, hold: .15, lp: 1400 }); }) },
      { id: 'zip', name: 'Zip', cat: 'toon', e: '🤐', c: '#a78bfa', d: .35, play: (c, b) => { for (let i = 0; i < 14; i++) sNoise(c, b, { type: 'bandpass', f: 2000 + i * 260, q: 5, t: i * .02, d: .02, v: .3 }); } },

      // --- drums & music ---
      { id: 'kick', name: 'Kick', cat: 'drum', e: '🦶', c: '#ef4444', d: .5, play: (c, b) => { sTone(c, b, { f: 160, f2: 42, glide: .12, t: 0, d: .45, v: .9 }); sNoise(c, b, { f: 3000, t: 0, d: .015, v: .2 }); } },
      { id: 'snare', name: 'Snare', cat: 'drum', e: '🥁', c: '#f97316', d: .3, play: (c, b) => { sNoise(c, b, { type: 'highpass', f: 1200, t: 0, d: .22, v: .5 }); sTone(c, b, { type: 'triangle', f: 200, f2: 150, t: 0, d: .1, v: .4 }); } },
      { id: 'hat', name: 'Hi-hat', cat: 'drum', e: '🎩', c: '#eab308', d: .1, play: (c, b) => sNoise(c, b, { type: 'highpass', f: 7500, t: 0, d: .06, v: .35 }) },
      { id: 'clap', name: 'Clap', cat: 'drum', e: '🙌', c: '#84cc16', d: .35, play: (c, b) => { [0, .012, .025].forEach(t => sNoise(c, b, { type: 'bandpass', f: 1300, q: 1.2, t, d: .03, v: .5 })); sNoise(c, b, { type: 'bandpass', f: 1300, q: 1.2, t: .035, d: .25, v: .3 }); } },
      { id: '808', name: '808 bass', cat: 'drum', e: '🔊', c: '#dc2626', d: 1.4, play: (c, b) => { sTone(c, b, { f: 110, f2: 49, glide: .08, t: 0, d: 1.3, v: .8, hold: .3 }); sTone(c, b, { type: 'triangle', f: 98, t: 0, d: 1.2, v: .15 }); } },
      { id: 'cowbell', name: 'Cowbell', cat: 'drum', e: '🐄', c: '#a16207', d: .4, play: (c, b) => { sTone(c, b, { type: 'square', f: 545, t: 0, d: .35, v: .12, bp: 800, q: 2 }); sTone(c, b, { type: 'square', f: 815, t: 0, d: .35, v: .12, bp: 800, q: 2 }); } },
      { id: 'gong', name: 'Gong', cat: 'drum', e: '🔔', c: '#ca8a04', d: 4, play: (c, b) => { [[90, .35], [143, .2], [211, .14], [302, .1], [417, .07], [588, .05]].forEach(([f, v]) => sTone(c, b, { f, t: 0, d: 3.8, v, a: .08, vib: [3 + Math.random(), 1.5] })); sNoise(c, b, { f: 500, t: 0, d: .2, v: .2 }); } },
      { id: 'chime', name: 'Chimes', cat: 'drum', e: '🎐', c: '#67e8f9', d: 2.4, play: (c, b) => [88, 91, 95, 98, 100, 95].forEach((n, i) => sTone(c, b, { f: N(n), t: i * .09 + Math.random() * .03, d: 1.6, v: .07 })) },
      { id: 'stab', name: 'Synth stab', cat: 'drum', e: '🎹', c: '#6366f1', d: .6, play: (c, b) => [N(60), N(63), N(67), N(70)].forEach(f => sTone(c, b, { type: 'sawtooth', f, t: 0, d: .5, v: .08, lp: 2400 })) },
      { id: 'bassdrop', name: 'Bass drop', cat: 'drum', e: '📉', c: '#be123c', d: 2.2, play: (c, b) => { sNoise(c, b, { type: 'bandpass', f: 400, f2: 6000, glide: .9, q: 2, t: 0, d: 1, v: .3, a: .8 }); sTone(c, b, { type: 'sawtooth', f: 220, f2: 36, glide: 1.1, t: 1, d: 1.2, v: .35, lp: 500 }); } },

      // --- alerts & world ---
      { id: 'siren', name: 'Siren', cat: 'alert', e: '🚨', c: '#2563eb', d: 2.6, play: (c, b) => { const c0 = c.currentTime + .01; const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(650, c0); [1, 2, 3, 4].forEach(i => o.frequency.linearRampToValueAtTime(i % 2 ? 1350 : 650, c0 + i * .6)); g.gain.setValueAtTime(.0001, c0); g.gain.linearRampToValueAtTime(.25, c0 + .05); g.gain.setValueAtTime(.25, c0 + 2.3); g.gain.exponentialRampToValueAtTime(.0001, c0 + 2.5); o.connect(g); g.connect(b); o.start(c0); o.stop(c0 + 2.55); } },
      { id: 'alarm', name: 'Alarm clock', cat: 'alert', e: '⏰', c: '#f59e0b', d: 2.2, play: (c, b) => { for (let gI = 0; gI < 4; gI++) for (let i = 0; i < 4; i++) sTone(c, b, { type: 'square', f: 2100, t: gI * .55 + i * .08, d: .05, v: .08 }); } },
      { id: 'heartbeat', name: 'Heartbeat', cat: 'alert', e: '💓', c: '#e11d48', d: 2.4, play: (c, b) => [0, .8, 1.6].forEach(t => { sTone(c, b, { f: 70, f2: 40, t, d: .18, v: .8 }); sTone(c, b, { f: 60, f2: 35, t: t + .22, d: .2, v: .6 }); }) },
      { id: 'thunder', name: 'Thunder', cat: 'alert', e: '⛈️', c: '#475569', d: 3.5, play: (c, b) => { sNoise(c, b, { type: 'highpass', f: 1500, t: 0, d: .25, v: .6 }); sNoise(c, b, { f: 900, f2: 90, glide: 2.5, t: .05, d: 3.3, v: .9, a: .05 }); for (let i = 0; i < 6; i++) sNoise(c, b, { f: 300, t: .4 + Math.random() * 1.8, d: .3, v: .4 }); } },
      { id: 'rain', name: 'Rain', cat: 'alert', e: '🌧️', c: '#3b82f6', d: 4, play: (c, b) => { sNoise(c, b, { type: 'highpass', f: 900, t: 0, d: 3.9, v: .18, a: .5, hold: 2.8 }); for (let i = 0; i < 40; i++) sTone(c, b, { f: 2400 + Math.random() * 2600, f2: 900, t: Math.random() * 3.6, d: .04, v: .05 }); } },
      { id: 'phone', name: 'Phone ring', cat: 'alert', e: '☎️', c: '#10b981', d: 2.6, play: (c, b) => [0, 1.4].forEach(t => [440, 480].forEach(f => sTone(c, b, { f, t, d: 1, v: .12, hold: .9, vib: [20, 6] }))) },
      { id: 'doorbell', name: 'Doorbell', cat: 'alert', e: '🚪', c: '#f472b6', d: 2.2, play: (c, b) => { sTone(c, b, { f: N(76), t: 0, d: 1.4, v: .3 }); sTone(c, b, { f: N(76) * 2.01, t: 0, d: .6, v: .05 }); sTone(c, b, { f: N(72), t: .6, d: 1.6, v: .3 }); sTone(c, b, { f: N(72) * 2.01, t: .6, d: .7, v: .05 }); } },
      { id: 'camera', name: 'Camera', cat: 'alert', e: '📸', c: '#71717a', d: .35, play: (c, b) => { sNoise(c, b, { type: 'bandpass', f: 3000, q: 1, t: 0, d: .04, v: .6 }); sNoise(c, b, { type: 'bandpass', f: 2000, q: 1, t: .09, d: .06, v: .5 }); } },
      { id: 'kaching', name: 'Cash register', cat: 'alert', e: '💰', c: '#16a34a', d: 1.4, play: (c, b) => { sNoise(c, b, { type: 'bandpass', f: 2500, q: 2, t: 0, d: .05, v: .5 }); sNoise(c, b, { type: 'bandpass', f: 1800, q: 2, t: .08, d: .06, v: .4 }); [2093, 2637, 3136].forEach(f => sTone(c, b, { f, t: .16, d: 1.1, v: .1 })); } },
      { id: 'notify', name: 'Notification', cat: 'alert', e: '🔔', c: '#0ea5e9', d: .6, play: (c, b) => { sTone(c, b, { f: N(81), t: 0, d: .3, v: .25 }); sTone(c, b, { f: N(88), t: .1, d: .45, v: .25 }); } },
      { id: 'ticktock', name: 'Tick tock', cat: 'alert', e: '🕰️', c: '#a8a29e', d: 3.2, play: (c, b) => { for (let i = 0; i < 8; i++) sNoise(c, b, { type: 'bandpass', f: i % 2 ? 1500 : 2400, q: 6, t: i * .4, d: .03, v: .7 }); } },
      { id: 'sonar', name: 'Sonar ping', cat: 'alert', e: '📡', c: '#0d9488', d: 2.4, play: (c, b) => { sTone(c, b, { f: 1180, t: 0, d: 2.2, v: .25, a: .005 }); sTone(c, b, { f: 1180, t: .35, d: 1.5, v: .06 }); } }
    ];
    const SFX_KEYS = '1234567890QWERTYUIOPASDFGHJKLZXCVBNM';
    let sfxVisible = [];

    function sfxFavs() { return store.json('nx_sfx_favs', []); }
    function sfxAll() { return SFX_LIST.concat(SFX.custom); }
    function sfxFind(id) { return sfxAll().find(s => s.id === id); }
    function sfxStop(id) {
      const p = SFX.playing.get(id);
      if (!p) return;
      try { p.bus.gain.cancelScheduledValues(0); p.bus.gain.setTargetAtTime(0, getAudioCtx().currentTime, .02); } catch (e) {}
      const bus = p.bus; setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 120);
      if (p.src) try { p.src.stop(); } catch (e) {}
      clearTimeout(p.timer);
      SFX.playing.delete(id);
      const el = document.querySelector(`.sfx-pad[data-id="${CSS.escape(id)}"]`);
      if (el) el.classList.remove('playing');
    }
    function sfxStopAll() { [...SFX.playing.keys()].forEach(sfxStop); }
    async function sfxPlay(id) {
      const s = sfxFind(id);
      if (!s) return;
      const c = sfxCtx();
      if (c.state === 'suspended') await c.resume();
      if (!SFX.overlap) sfxStopAll(); else sfxStop(id);
      const bus = c.createGain(); bus.connect(SFX.master);
      let dur = s.d, src = null;
      if (s.url) {
        const a = new Audio(); a.preload = 'auto'; a.src = s.url; a.volume = SFX.volume;
        try { await a.play(); } catch (e) { showToast("That link wouldn't play. It may be blocked or not a sound file."); return; }
        dur = isFinite(a.duration) && a.duration > 0 ? a.duration : (s.d || 3);
        src = { stop: () => { a.pause(); a.src = ''; } };
        a.addEventListener('ended', () => { if (SFX.playing.get(id)?.src === src) sfxStop(id); });
      } else if (s.custom) {
        try {
          let buf = SFX.buffers.get(s.id);
          if (!buf) { buf = await c.decodeAudioData(await s.blob.arrayBuffer()); SFX.buffers.set(s.id, buf); }
          src = c.createBufferSource(); src.buffer = buf; src.connect(bus); src.start(); dur = buf.duration;
        } catch (e) { showToast("That sound couldn't be played"); return; }
      } else s.play(c, bus);
      const el = document.querySelector(`.sfx-pad[data-id="${CSS.escape(id)}"]`);
      if (el) { el.classList.remove('playing'); void el.offsetWidth; el.style.setProperty('--dur', dur + 's'); el.classList.add('playing'); }
      const timer = setTimeout(() => { if (SFX.playing.get(id)?.bus === bus) { SFX.playing.delete(id); el && el.classList.remove('playing'); try { bus.disconnect(); } catch (e) {} } }, dur * 1000 + 200);
      SFX.playing.set(id, { bus, src, timer });
      store.set('nx_sfx_last', id);
    }
    function sfxToggleFav(id, ev) {
      ev && ev.stopPropagation();
      const f = sfxFavs(); const i = f.indexOf(id);
      i >= 0 ? f.splice(i, 1) : f.unshift(id);
      store.setJson('nx_sfx_favs', f);
      renderSfx();
    }
    function sfxSetCat(cat) { SFX.cat = cat; renderSfx(); }
    function sfxSetVolume(v) {
      SFX.volume = v; store.set('nx_sfx_vol', v);
      if (SFX.master) SFX.master.gain.value = v;
      const s = $('sfx-vol'); if (s) s.style.setProperty('--val', (v * 100) + '%');
    }
    function sfxToggleOverlap() {
      SFX.overlap = !SFX.overlap; store.set('nx_sfx_overlap', SFX.overlap ? '1' : '0');
      $('sfx-overlap').classList.toggle('on', SFX.overlap);
      showToast(SFX.overlap ? 'Sounds can play over each other' : 'A new sound stops the others');
    }
    function sfxRandom() { const list = sfxVisible.length ? sfxVisible : SFX_LIST; sfxPlay(list[Math.floor(Math.random() * list.length)].id); }
    function renderSfx() {
      const grid = $('sfx-grid'); if (!grid) return;
      $('sfx-chips').innerHTML = SFX_CATS.map(([k, l]) => `<button class="chip ${SFX.cat === k ? 'active' : ''}" onclick="sfxSetCat('${k}')">${l}</button>`).join('');
      const favs = sfxFavs(), q = SFX.q.toLowerCase();
      let list = sfxAll();
      if (SFX.cat === 'fav') list = favs.map(sfxFind).filter(Boolean);
      else if (SFX.cat === 'mine') list = SFX.custom;
      else if (SFX.cat !== 'all') list = list.filter(s => s.cat === SFX.cat);
      if (q) list = list.filter(s => s.name.toLowerCase().includes(q));
      sfxVisible = list;
      if (!list.length) {
        grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${SFX.cat === 'fav' ? 'Tap the ☆ on any pad to keep it here.' : SFX.cat === 'mine' ? 'Record a sound or add an audio file and it will show up here.' : 'No sounds match that.'}</div>`;
        return;
      }
      grid.innerHTML = list.map((s, i) => {
        const key = SFX_KEYS[i] || '';
        const fav = favs.includes(s.id);
        return `<div class="sfx-pad ${SFX.playing.has(s.id) ? 'playing' : ''}" data-id="${escapeHtml(s.id)}" style="--pc:${s.c}" role="button" tabindex="0" aria-label="${escapeHtml(s.name)}">
          <button class="sfx-star ${fav ? 'on' : ''}" data-star="${escapeHtml(s.id)}" aria-label="Favourite">${fav ? '★' : '☆'}</button>
          ${key ? `<kbd>${key}</kbd>` : ''}
          <span class="sfx-emoji">${s.e}</span>
          <span class="sfx-name">${escapeHtml(s.name)}</span>
          ${s.custom ? `<span class="sfx-mine"><button data-rename="${escapeHtml(s.id)}">Rename</button><button data-del="${escapeHtml(s.id)}">Delete</button></span>` : ''}
          <span class="sfx-bar"></span>
        </div>`;
      }).join('');
    }

    /* ---- your own sounds (IndexedDB) ---- */
    const SfxDB = {
      db: null,
      open() {
        if (this.db) return Promise.resolve(this.db);
        return new Promise((res, rej) => {
          if (!window.indexedDB) return rej(new Error('Storage unavailable'));
          const r = indexedDB.open('neon-nexus-sfx', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('sounds', { keyPath: 'id' });
          r.onsuccess = () => { this.db = r.result; res(this.db); };
          r.onerror = () => rej(r.error);
        });
      },
      async all() { const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction('sounds').objectStore('sounds').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); },
      async put(rec) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('sounds', 'readwrite'); tx.objectStore('sounds').put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); },
      async del(id) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('sounds', 'readwrite'); tx.objectStore('sounds').delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
    };
    const MINE_COLORS = ['#5eead4', '#a78bfa', '#f472b6', '#fbbf24', '#60a5fa', '#34d399', '#fb7185'];
    function recToSound(r, i) { return { id: r.id, name: r.name, cat: 'mine', e: r.emoji || (r.url ? '🔗' : '🎙️'), c: MINE_COLORS[i % MINE_COLORS.length], d: r.duration || 3, custom: true, blob: r.blob, url: r.url, rec: r }; }
    async function sfxLoadCustom() {
      try { SFX.custom = (await SfxDB.all()).sort((a, b) => a.added - b.added).map(recToSound); } catch (e) { SFX.custom = SFX.custom || []; }
    }
    async function sfxAddBlob(blob, name, emoji) {
      const rec = { id: 'mine-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (name || 'My sound').slice(0, 40), emoji, blob, added: Date.now() };
      try { const c = sfxCtx(); const buf = await c.decodeAudioData(await blob.arrayBuffer()); rec.duration = buf.duration; SFX.buffers.set(rec.id, buf); }
      catch (e) { showToast("That file isn't audio this browser can play"); return; }
      if (rec.duration > 30) { showToast('Sounds can be up to 30 seconds long'); return; }
      try { await SfxDB.put(rec); } catch (e) { SFX.custom.push(recToSound(rec, SFX.custom.length)); }
      await sfxLoadCustom();
      if (!SFX.custom.some(s => s.id === rec.id)) SFX.custom.push(recToSound(rec, SFX.custom.length));
      SFX.cat = 'mine'; renderSfx();
      showToast('Added "' + rec.name + '"');
    }
    async function sfxAddFiles(files) {
      for (const f of [...files].slice(0, 20)) {
        if (f.size > 8 * 1024 * 1024) { showToast(f.name + ' is too big (8 MB max)'); continue; }
        await sfxAddBlob(f, f.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' '), '🎵');
      }
    }
    async function sfxAddLink() {
      const input = $('sfx-link-url');
      let url = input.value.trim();
      if (!url) { showToast('Paste a link to a sound file first'); return; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      let u; try { u = new URL(url); } catch (e) { showToast("That isn't a valid link"); return; }
      if (u.protocol !== 'https:' && u.protocol !== 'http:') { showToast("That isn't a valid link"); return; }
      if (!/\.(mp3|wav|ogg|oga|m4a|aac|opus|webm|flac)(\?|#|$)/i.test(u.pathname + u.search)) {
        showToast('Use the link to the sound file itself (ending in .mp3 or similar), not the page it is on');
        return;
      }
      // Check it plays before saving it.
      const a = new Audio(); a.preload = 'metadata'; a.src = u.href;
      const ok = await new Promise(res => { const t = setTimeout(() => res(false), 10000); a.onloadedmetadata = () => { clearTimeout(t); res(true); }; a.onerror = () => { clearTimeout(t); res(false); }; });
      if (!ok) { showToast("That link wouldn't load as a sound. It may be blocked on this network."); return; }
      if (a.duration > 60) { showToast('Link sounds can be up to 60 seconds long'); return; }
      const guess = decodeURIComponent(u.pathname.split('/').pop() || 'Sound').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ').trim();
      const name = prompt('Name this sound', guess.slice(0, 40) || 'Sound');
      if (name === null) return;
      const rec = { id: 'link-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (name || guess || 'Sound').slice(0, 40), url: u.href, duration: a.duration, added: Date.now() };
      try { await SfxDB.put(rec); } catch (e) {}
      await sfxLoadCustom();
      if (!SFX.custom.some(s => s.id === rec.id)) SFX.custom.push(recToSound(rec, SFX.custom.length));
      input.value = '';
      SFX.cat = 'mine'; renderSfx();
      showToast('Added "' + rec.name + '"');
    }
    async function sfxRename(id) {
      const s = sfxFind(id); if (!s || !s.custom) return;
      const name = prompt('Name this sound', s.name);
      if (!name) return;
      s.rec.name = name.trim().slice(0, 40);
      try { await SfxDB.put(s.rec); } catch (e) {}
      await sfxLoadCustom(); renderSfx();
    }
    async function sfxDelete(id) {
      const s = sfxFind(id); if (!s || !s.custom) return;
      if (!confirm('Delete "' + s.name + '"?')) return;
      sfxStop(id);
      try { await SfxDB.del(id); } catch (e) {}
      SFX.buffers.delete(id);
      SFX.custom = SFX.custom.filter(x => x.id !== id);
      renderSfx();
    }
    async function sfxToggleRecord() {
      const btn = $('sfx-rec');
      if (SFX.rec) { SFX.rec.stop(); return; }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { showToast("This browser can't record audio"); return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { showToast('Microphone access was blocked'); return; }
      const chunks = [];
      const mr = new MediaRecorder(stream);
      SFX.rec = mr;
      const started = Date.now();
      mr.ondataavailable = e => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        clearInterval(SFX.recTimer); clearTimeout(SFX.recLimit);
        SFX.rec = null; btn.classList.remove('rec'); btn.innerHTML = icon('mic') + 'Record';
        if (Date.now() - started < 300 || !chunks.length) return;
        const name = prompt('Name your sound', 'Recording ' + (SFX.custom.length + 1));
        if (name === null) return;
        await sfxAddBlob(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), name || 'Recording', '🎙️');
      };
      mr.start();
      btn.classList.add('rec');
      const tick = () => { btn.innerHTML = '<span class="rec-dot"></span>Stop ' + ((Date.now() - started) / 1000).toFixed(1) + 's'; };
      tick(); SFX.recTimer = setInterval(tick, 100);
      SFX.recLimit = setTimeout(() => { if (SFX.rec === mr) mr.stop(); }, 15000);
    }
    function sfxKey(e) {
      if (e.key === 'Escape') { sfxStopAll(); return true; }
      const k = e.key.length === 1 ? e.key.toUpperCase() : '';
      const i = k ? SFX_KEYS.indexOf(k) : -1;
      if (i >= 0 && sfxVisible[i]) { e.preventDefault(); if (!e.repeat) sfxPlay(sfxVisible[i].id); return true; }
      if (e.key === ' ') { e.preventDefault(); sfxStopAll(); return true; }
      return false;
    }
    async function initSfx() {
      const grid = $('sfx-grid');
      grid.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        const star = e.target.closest('[data-star]'); if (star) { e.preventDefault(); sfxToggleFav(star.dataset.star, e); return; }
        if (e.target.closest('[data-rename]')) { e.preventDefault(); sfxRename(e.target.closest('[data-rename]').dataset.rename); return; }
        if (e.target.closest('[data-del]')) { e.preventDefault(); sfxDelete(e.target.closest('[data-del]').dataset.del); return; }
        const pad = e.target.closest('.sfx-pad'); if (pad) { e.preventDefault(); sfxPlay(pad.dataset.id); }
      });
      grid.addEventListener('keydown', e => { const pad = e.target.closest('.sfx-pad'); if (pad && (e.key === 'Enter')) { e.preventDefault(); sfxPlay(pad.dataset.id); } });
      grid.addEventListener('contextmenu', e => { const pad = e.target.closest('.sfx-pad'); if (pad) { e.preventDefault(); sfxStop(pad.dataset.id); } });
      $('sfx-search').addEventListener('input', e => { SFX.q = e.target.value.trim(); renderSfx(); });
      const vol = $('sfx-vol'); vol.value = Math.round(SFX.volume * 100); vol.style.setProperty('--val', vol.value + '%');
      vol.addEventListener('input', () => sfxSetVolume(vol.value / 100));
      $('sfx-overlap').classList.toggle('on', SFX.overlap);
      const fi = $('sfx-file'); fi.onchange = () => { sfxAddFiles(fi.files); fi.value = ''; };
      const panel = $('section-sounds');
      panel.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
      panel.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) { e.preventDefault(); sfxAddFiles(e.dataTransfer.files); } });
      await sfxLoadCustom();
      renderSfx();
    }
