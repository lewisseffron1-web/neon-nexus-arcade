/* Block Arena browser shell.
   The game itself (world, physics, combat, items, bots, models) runs in Rust (arena.wasm).
   This file only draws what Rust builds, passes input in, and shows the HUD, inventory and menus. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const STORE = 'blockarena_';
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(STORE + k)); return v == null ? d : { ...d, ...v }; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch (e) {} };

  // ---------------------------------------------------------------- settings and binds
  const DEFAULT_SETTINGS = { armorAppearance: 0, biome: 0, pack: 0, trim: false, lighting: 0, fog: 35, wind: 50, musicVolume: 0, menuVolume: 50, windAudio: false, clouds: true, foliage: true, weather: 0, weatherStrength: 55, ambientVolume: 40, stepVolume: 45, stepSurface: 0, footsteps: true, fov: 70, render: 96, ao: true, particles: true, bob: true, screenShake: true, vignette: true, res: 100, gui: 0, fps: false, sens: 100, invert: false, toggleSprint: false, toggleSneak: false, brightness: 100, dummyArmor: true, dummyMoves: false, volume: 70, difficulty: 1, shaders: 2, dummies: 3, map: 0, time: 1, maxFps: 1 };
  const DEFAULT_BINDS = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sneak: 'ShiftLeft', sprint: 'ControlLeft', attack: 'Mouse0', use: 'Mouse2', inventory: 'KeyE', offhand: 'KeyF', view: 'F5', refill: 'KeyR', hot1: 'Digit1', hot2: 'Digit2', hot3: 'Digit3', hot4: 'Digit4', hot5: 'Digit5', hot6: 'Digit6', hot7: 'Digit7', hot8: 'Digit8', hot9: 'Digit9', chat: 'KeyT' };
  const BIND_NAMES = { forward: 'Walk forward', back: 'Walk back', left: 'Strafe left', right: 'Strafe right', jump: 'Jump', sneak: 'Sneak', sprint: 'Sprint', attack: 'Attack', use: 'Use item', inventory: 'Inventory', offhand: 'Swap off hand', view: 'Camera view', refill: 'Refill kit (practice)', hot1: 'Hotbar 1', hot2: 'Hotbar 2', hot3: 'Hotbar 3', hot4: 'Hotbar 4', hot5: 'Hotbar 5', hot6: 'Hotbar 6', hot7: 'Hotbar 7', hot8: 'Hotbar 8', hot9: 'Hotbar 9', chat: 'Chat (online)' };
  let S = load('settings', DEFAULT_SETTINGS);
  let B = load('binds', DEFAULT_BINDS);

  // ---------------------------------------------------------------- wasm
  let ex, mem, defs;
  const f32 = (ptr, len) => new Float32Array(mem.buffer, ptr, len);
  const u32 = (ptr, len) => new Uint32Array(mem.buffer, ptr, len);

  async function boot() {
    let inst;
    try { inst = (await WebAssembly.instantiateStreaming(fetch('arena.wasm'), {})).instance; }
    catch (e) { const buf = await (await fetch('arena.wasm')).arrayBuffer(); inst = (await WebAssembly.instantiate(buf, {})).instance; }
    ex = inst.exports; mem = ex.memory;
    ex.init((Math.random() * 1e9) | 0);
    defs = JSON.parse(new TextDecoder().decode(new Uint8Array(mem.buffer, ex.defs_ptr(), ex.defs_len())));
    S = { ...DEFAULT_SETTINGS, ...cleanSettings(S) };
    await loadBlockTextures();
    captureWorldPalette();
    await loadCharacterAppearance();
    await loadDecorativeIcons();
    await loadInventoryArtwork();
    await loadArmorArtwork();
    await loadHudArtwork();
    applyArmorAppearance();
    initGL(); initIcons(); applySkin(); applySettings(); buildInventory(); buildMenus();
    startWaterAnimation();
    $('loading').remove();
    showMenu('main');
    requestAnimationFrame(loop);
  }

  // World tiles are loaded before the atlas is uploaded. Animated PNGs use their first frame.
  async function loadBlockTextures() {
    const names = ['grass_block_top','grass_block_side','dirt','stone','cobblestone','oak_log','oak_log_top','oak_leaves','oak_planks','basalt_side','gravel','mossy_cobblestone','sand','short_grass','cobweb','water_still'];
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await Promise.all(names.map(async (name, tile) => {
      try {
        const image = new Image();
        image.src = 'textures/' + name + '.png';
        await image.decode();
        let overlay;
        if (tile === 1) {
          overlay = new Image();
          overlay.src = 'textures/grass_block_side_overlay.png';
          await overlay.decode();
        }
        ctx.clearRect(0, 0, 32, 32);
        ctx.imageSmoothingEnabled = false;
        const frame = Math.min(image.naturalWidth, image.naturalHeight);
        ctx.drawImage(image, 0, 0, frame, frame, 0, 0, 32, 32);
        const pixels = ctx.getImageData(0, 0, 32, 32).data;
        if (overlay) {
          ctx.clearRect(0, 0, 32, 32);
          ctx.drawImage(overlay, 0, 0, 32, 32);
          const layer = ctx.getImageData(0, 0, 32, 32).data;
          for (let i = 0; i < pixels.length; i += 4) {
            const a = layer[i + 3] / 255;
            for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(pixels[i + c] * (1 - a) + layer[i + c] * [0.56, 0.76, 0.34][c] * a);
          }
        }
        const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
        const tint = tile === 0 || tile === 7 || tile === 13 || tile === 15;
        const factors = tile === 15 ? [0.38, 0.57, 0.95] : tile === 7 ? [0.48, 0.70, 0.30] : [0.56, 0.76, 0.34];
        for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
          const src = (y * 32 + x) * 4, dst = (y * 512 + tile * 32 + x) * 4;
          for (let c = 0; c < 4; c++) atlas[dst + c] = tint && c < 3 ? Math.round(pixels[src + c] * factors[c]) : pixels[src + c];
        }
      } catch (error) { console.warn('Could not load block texture', name, error); }
    }));
  }

  // Animate the water tile using the frames in water_still.png (one frame per two ticks).
  async function startWaterAnimation() {
    try {
      const image = new Image();
      image.src = 'textures/water_still.png';
      await image.decode();
      const size = image.naturalWidth;
      const count = Math.floor(image.naturalHeight / size);
      if (!size || count < 2) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      const frames = [];
      for (let frame = 0; frame < count; frame++) {
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(image, 0, frame * size, size, size, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        for (let i = 0; i < data.length; i += 4) {
          data[i] = Math.round(data[i] * 0.38);
          data[i + 1] = Math.round(data[i + 1] * 0.57);
          data[i + 2] = Math.round(data[i + 2] * 0.95);
        }
        frames.push(data);
      }
      const start = performance.now();
      setInterval(() => {
        if (document.hidden || gl.isContextLost()) return;
        const frame = Math.floor((performance.now() - start) / 100) % frames.length;
        const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 15 * 32, 0, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, frames[frame]);
        gl.bindTexture(gl.TEXTURE_2D, previous);
      }, 100);
    } catch (error) { console.warn('Water animation unavailable', error); }
  }

  // Apply the supplied wide-player skin to the shared character tiles.
  // The player's custom skin remains editable in the existing skin maker.
  async function loadCharacterAppearance() {
    const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
    try {
      const image = new Image();
      image.src = 'textures/steve-wide.png';
      await image.decode();
      if (image.naturalWidth !== 64 || image.naturalHeight !== 64) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const skin = ctx.getImageData(0, 0, 64, 64).data;
      // Shared tiles for skin, face, hair, shirt, trousers, shoes and head faces.
      const regions = [
        [48, 44, 20, 4, 12], [49, 8, 8, 8, 8], [50, 8, 0, 8, 8],
        [51, 20, 20, 8, 12], [52, 4, 20, 4, 12], [53, 4, 28, 4, 4],
        [60, 16, 8, 8, 8], [61, 24, 8, 8, 8], [62, 44, 20, 4, 12]
      ];
      for (const [tile, sx, sy, w, h] of regions) {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
          const src = ((sy + Math.floor(y * h / 32)) * 64 + sx + Math.floor(x * w / 32)) * 4;
          const dst = (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32 + x) * 4;
          for (let c = 0; c < 4; c++) atlas[dst + c] = skin[src + c];
        }
      }
    } catch (error) { console.warn('Player skin unavailable', error); }
    // Pixel-sized dark metallic shading for cosmetic armour.
    for (const tile of [54, 56]) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const px = x >> 1, py = y >> 1;
      const noise = ((px * 17 + py * 31 + px * py * 7) % 13) - 6;
      const rim = px === 0 || py === 0 ? 22 : px === 15 || py === 15 ? -15 : 0;
      const band = py === 3 || py === 11 ? 8 : 0;
      const slit = tile === 56 && py >= 7 && py <= 8 && px >= 2 && px <= 13 && px !== 7 && px !== 8;
      const base = slit ? [30, 25, 35] : [75, 66, 80];
      const dst = (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32 + x) * 4;
      for (let c = 0; c < 3; c++) atlas[dst + c] = Math.max(0, Math.min(255, base[c] + noise + rim + band));
      atlas[dst + 3] = 255;
    }
  }

  // Food and building icons use the same pixel art as the world textures.
  async function loadDecorativeIcons() {
    const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
    const at = (tile, x, y) => (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32 + x) * 4;
    try {
      const image = new Image();
      image.src = 'textures/golden_apple.png';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, 32, 32);
      const pixels = ctx.getImageData(0, 0, 32, 32).data;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const src = (y * 32 + x) * 4, dst = at(28, x, y);
        for (let c = 0; c < 4; c++) atlas[dst + c] = pixels[src + c];
      }
    } catch (error) { console.warn('Food icon unavailable', error); }
    // Draw an isometric plank block using the new plank tile.
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const dst = at(40, x, y);
      atlas.fill(0, dst, dst + 4);
      const fx = x + 0.5, fy = y + 0.5, dx = fx - 16, dy = fy - 3;
      const tu = (dx / 13 + dy / 7) / 2, tv = (dy / 7 - dx / 13) / 2;
      let u, v, shade;
      if (tu >= 0 && tu < 1 && tv >= 0 && tv < 1) { u = tu; v = tv; shade = 1; }
      else if (fx < 16) { u = (fx - 3) / 13; v = (fy - 10 - 7 * u) / 14; shade = 0.78; }
      else { u = (fx - 16) / 13; v = (fy - 17 + 7 * u) / 14; shade = 0.6; }
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const src = at(8, Math.floor(u * 32), Math.floor(v * 32));
      for (let c = 0; c < 3; c++) atlas[dst + c] = Math.round(atlas[src + c] * shade);
      atlas[dst + 3] = 255;
    }
  }

  // Keep the original tiles so changing packs never accumulates colour adjustments.
  let worldPalette, appliedPalette = '';
  function captureWorldPalette() {
    worldPalette = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 32 * 4).slice();
  }
  function applyWorldPalette() {
    if (!worldPalette || !gl || !atlasTex) return;
    const key = S.biome + ':' + S.pack + ':' + S.trim;
    if (key === appliedPalette) return;
    appliedPalette = key;
    const row = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 32 * 4);
    row.set(worldPalette);
    const biome = {
      1: { 0: [190, 207, 214], 1: [150, 170, 180], 7: [135, 165, 169], 13: [173, 194, 194] },
      2: { 0: [178, 153, 77], 1: [155, 116, 68], 2: [177, 131, 82], 7: [142, 141, 62], 13: [179, 159, 80] },
      3: { 0: [79, 156, 49], 1: [74, 128, 42], 7: [61, 130, 40], 13: [80, 158, 48] }
    }[S.biome] || {};
    for (let y = 0; y < 32; y++) for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4, tile = x >> 5, target = biome[tile];
      let r = row[i], g = row[i + 1], b = row[i + 2];
      if (target) {
        const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 130;
        const amount = tile === 1 ? 0.25 : 0.78;
        r = r * (1 - amount) + target[0] * lum * amount;
        g = g * (1 - amount) + target[1] * lum * amount;
        b = b * (1 - amount) + target[2] * lum * amount;
      }
      if (S.pack) {
        const lum = r * 0.3 + g * 0.59 + b * 0.11;
        const sat = S.pack === 1 ? 0.78 : 1.22;
        const contrast = S.pack === 1 ? 0.94 : 1.05;
        r = (lum + (r - lum) * sat - 128) * contrast + 128;
        g = (lum + (g - lum) * sat - 128) * contrast + 128;
        b = (lum + (b - lum) * sat - 128) * contrast + 128;
      }
      // Decorative bands on stone and planks for building projects.
      const tx = x % 32;
      if (S.trim && (tile === 3 || tile === 8)) {
        const border = y < 2 || y > 29 || tx < 2 || tx > 29;
        const accent = (tx >= 13 && tx <= 18 && (y === 5 || y === 26));
        const k = border ? 0.72 : accent ? 1.25 : 1;
        r *= k; g *= k; b *= k;
      }
      row[i] = Math.max(0, Math.min(255, r)); row[i + 1] = Math.max(0, Math.min(255, g)); row[i + 2] = Math.max(0, Math.min(255, b));
    }
    const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 32, gl.RGBA, gl.UNSIGNED_BYTE, row);
    gl.bindTexture(gl.TEXTURE_2D, previous);
  }

  // Shared atlas icons feed both the inventory and the hotbar.
  async function loadInventoryArtwork() {
    const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    const loadImage = async name => {
      const img = new Image(); img.src = 'textures/' + name; await img.decode(); return img;
    };
    const writeTile = tile => {
      const data = ctx.getImageData(0, 0, 32, 32).data;
      for (let y = 0; y < 32; y++) {
        const dst = (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32) * 4;
        atlas.set(data.subarray(y * 32 * 4, (y + 1) * 32 * 4), dst);
      }
    };
    for (const [tile, name] of [[27, 'totem.png'], [33, 'steak.png'], [37, 'cobweb_icon.png']]) {
      try {
        const img = await loadImage(name);
        ctx.clearRect(0, 0, 32, 32); ctx.drawImage(img, 0, 0, 32, 32); writeTile(tile);
      } catch (error) { console.warn('Icon unavailable', name, error); }
    }
    try {
      const bottle = await loadImage('splash_potion.png'), overlay = await loadImage('potion_overlay.png');
      for (const [tile, colour] of [[29, [200, 60, 48]], [30, [110, 178, 58]]]) {
        ctx.clearRect(0, 0, 32, 32); ctx.drawImage(overlay, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32);
        for (let i = 0; i < data.data.length; i += 4) for (let c = 0; c < 3; c++) data.data[i + c] = Math.round(data.data[i + c] * colour[c] / 255);
        ctx.putImageData(data, 0, 0); ctx.drawImage(bottle, 0, 0, 32, 32); writeTile(tile);
      }
    } catch (error) { console.warn('Potion artwork unavailable', error); }
    try {
      const shield = await loadImage('shield_base.png');
      ctx.clearRect(0, 0, 32, 32);
      ctx.save();
      ctx.beginPath(); ctx.moveTo(5, 3); ctx.lineTo(27, 3); ctx.lineTo(27, 23);
      ctx.lineTo(21, 23); ctx.lineTo(21, 27); ctx.lineTo(16, 30);
      ctx.lineTo(11, 27); ctx.lineTo(11, 23); ctx.lineTo(5, 23); ctx.closePath(); ctx.clip();
      ctx.drawImage(shield, 1, 1, 10, 20, 5, 3, 22, 27);
      ctx.restore(); writeTile(34);
    } catch (error) { console.warn('Shield artwork unavailable', error); }
  }

  // Cosmetic equipment layers. The appearance setting leaves item statistics unchanged.
  const armorArt = {};
  let currentArmor = -1;
  async function loadArmorArtwork() {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    const image = async name => {
      const img = new Image(); img.src = 'textures/' + name + '.png'; await img.decode(); return img;
    };
    const crop = (img, x, y, w, h) => {
      ctx.clearRect(0, 0, 32, 32); ctx.drawImage(img, x, y, w, h, 0, 0, 32, 32);
      return ctx.getImageData(0, 0, 32, 32).data;
    };
    try {
      for (const material of ['netherite', 'diamond']) {
        const [body, legs] = await Promise.all([image('armor_' + material), image('leggings_' + material)]);
        const tiles = {
          54: crop(body, 20, 20, 8, 12),
          56: crop(body, 8, 8, 8, 8),
          138: crop(legs, 4, 20, 4, 12),
          139: crop(body, 4, 28, 4, 4),
          140: crop(body, 0, 8, 8, 8)
        };
        const parts = ['helmet', 'chestplate', 'leggings', 'boots'];
        for (let i = 0; i < parts.length; i++) tiles[20 + i] = crop(await image(material + '_' + parts[i]), 0, 0, 16, 16);
        armorArt[material] = tiles;
      }
      const wing = await image('elytra_wings');
      armorArt.wing = crop(wing, 32, 0, 16, 22);
      armorArt.wingIcon = crop(await image('elytra'), 0, 0, 16, 16);
    } catch (error) { console.warn('Equipment artwork unavailable', error); }
  }
  function applyArmorAppearance() {
    if (currentArmor === S.armorAppearance) return;
    const tiles = armorArt[S.armorAppearance === 1 ? 'diamond' : 'netherite'];
    if (!tiles || !ex) return;
    currentArmor = S.armorAppearance;
    const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
    const write = (tile, data) => {
      if (!data) return;
      for (let y = 0; y < 32; y++) {
        const dst = (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32) * 4;
        atlas.set(data.subarray(y * 128, (y + 1) * 128), dst);
      }
    };
    for (const [tile, data] of Object.entries(tiles)) write(+tile, data);
    write(55, armorArt.wing); write(24, armorArt.wingIcon);
    if (gl && atlasTex) {
      const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      gl.bindTexture(gl.TEXTURE_2D, previous);
      if (sheetCanvas) initIcons();
    }
  }

  const hudArt = {};
  async function loadHudArtwork() {
    const names = ['heart_full','heart_half','heart_empty','heart_gold','heart_gold_half','food_full','food_half','food_empty','armor_full','armor_half','armor_empty','xp_back','xp_fill'];
    await Promise.all(names.map(async name => {
      try {
        const img = new Image(); img.src = 'textures/hud_' + name + '.png';
        await img.decode(); hudArt[name] = img;
      } catch (error) { console.warn('HUD artwork unavailable', name, error); }
    }));
  }

  // ---------------------------------------------------------------- WebGL
  const gl = $('gl').getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  let prog, worldBuf, dynBuf, worldCount = 0, worldVer = -1, uMat, uCam, uFog, uFogOn, uFogCol, uTime, uShade, uCamF, uSkyShade;
  let uFogStrength, uTint;
  let skyProg, skyVao, uSkyInv, uSkyCam, uSkyTime, uSunset, uSkySunset, uSun, uNight, uSkySun, uSkyNight, uClouds, uWind;
  const VS = `#version 300 es
  in vec3 aPos; in vec2 aUv; in vec4 aCol;
  uniform mat4 uMat; uniform vec3 uCam; uniform float uTime; uniform float uWind;
  out vec2 vUv; out vec4 vCol; out float vDist; out vec3 vW;
  void main() {
    vec3 p = aPos; vec4 c = aCol;
    // alpha 1.25 marks the tops of grass plants: let them sway in the wind
    if (uWind > 0.0 && c.a > 1.1 && c.a < 1.5) { c.a = 1.0; float w = uTime * 1.7 + p.x * 0.6 + p.z * 0.45; p.x += sin(w) * 0.07 * uWind; p.z += cos(w * 0.8) * 0.05 * uWind; }
    if (c.a > 1.1 && c.a < 1.5) c.a = 1.0;
    gl_Position = uMat * vec4(p, 1.0); vUv = aUv; vCol = c; vDist = length(p - uCam); vW = p;
  }`;
  const FS = `#version 300 es
  precision mediump float;
  in vec2 vUv; in vec4 vCol; in float vDist; in vec3 vW;
  uniform sampler2D uTex; uniform float uFog; uniform float uFogOn; uniform float uFogStrength; uniform vec3 uTint; uniform vec3 uFogCol; uniform highp float uTime; uniform float uShade; uniform vec3 uCamF; uniform float uSunset; uniform vec3 uSun; uniform float uNight;
  out vec4 o;
  void main() {
    vec4 t = texture(uTex, vUv);
    if (t.a < 0.4) discard;
    float a = vCol.a;
    vec3 c = t.rgb * vCol.rgb;
    if (a > 1.5) {
      // enchantment glint: two purple streaks sliding across the item at different angles
      a -= 2.0;
      vec2 l = fract(vUv * 16.0);
      float s1 = fract((l.x + l.y) * 0.5 - uTime * 0.32);
      float s2 = fract((l.x * 0.35 - l.y) * 0.5 - uTime * 0.21);
      float b = pow(1.0 - abs(s1 - 0.5) * 2.0, 7.0) + pow(1.0 - abs(s2 - 0.5) * 2.0, 9.0) * 0.7;
      c += vec3(0.45, 0.2, 0.8) * (0.09 + b * 0.95);
    }
    float f = uFogOn > 0.5 ? clamp((vDist - uFog * 0.5) / (uFog * 0.5), 0.0, 1.0) : 0.0;
    if (uFogOn > 0.5) f = max(f, (1.0 - exp(-vDist * 0.025)) * uFogStrength);
    vec3 fogc = uFogCol;
    vec3 sd = uSun; // sunlight, or moonlight at night
    if (uShade > 2.5) {
      // Fabulous: real sun direction on every face (warm lit side, cool shade), shiny rippling water
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      vec3 toCam = normalize(uCamF - vW);
      if (dot(n, toCam) < 0.0) n = -n;
      float diff = max(dot(n, sd), 0.0);
      c *= mix(vec3(0.74, 0.8, 0.98), vec3(1.14, 1.05, 0.9), diff);
      if (a > 0.5 && a < 0.95 && n.y > 0.9) {
        float rip = sin(vW.x * 3.1 + uTime * 2.0) * sin(vW.z * 2.7 - uTime * 1.6);
        vec3 r = reflect(-toCam, normalize(n + vec3(rip * 0.04, 0.0, rip * 0.03)));
        float fres = 0.25 + 0.6 * pow(1.0 - max(dot(n, toCam), 0.0), 3.0);
        c = mix(c, mix(vec3(0.62, 0.78, 0.98), vec3(0.3, 0.5, 0.9), max(r.y, 0.0)), fres);
        c += vec3(1.0, 0.92, 0.75) * pow(max(dot(r, sd), 0.0), 60.0) * 1.4;
        a = min(a + fres * 0.25, 0.95);
      }
    }
    if (uShade > 0.5) {
      // shaders: warm sunlight, cool shade, richer colour, soft haze that glows toward the sun, filmic tone curve
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(lum), c, 1.22);
      c *= mix(vec3(0.78, 0.86, 1.08), vec3(1.12, 1.03, 0.88), smoothstep(0.12, 0.6, lum));
      c *= 1.05;
      c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
      if (uShade > 1.5) {
        vec3 vd = normalize(vW - uCamF);
        float sunAmt = pow(max(dot(vd, normalize(sd * vec3(1.0, 0.25, 1.0))), 0.0), 6.0);
        fogc = mix(vec3(0.74, 0.83, 0.95), vec3(1.0, 0.86, 0.64), sunAmt * 0.8);
        if (uFogOn > 0.5) f = max(f, (1.0 - exp(-vDist * (uShade > 2.5 ? 0.011 : 0.008))) * 0.38);
      }
    }
    // sunset (title screen): orange light and haze
    c *= mix(vec3(1.0), vec3(1.08, 0.82, 0.68), uSunset * 0.7);
    fogc = mix(fogc, vec3(1.0, 0.62, 0.38), uSunset * 0.8);
    // night: dim blue light, dark haze that matches the night sky
    c *= mix(vec3(1.0), vec3(0.34, 0.38, 0.58), uNight);
    fogc *= mix(vec3(1.0), vec3(0.1, 0.12, 0.24), uNight);
    o = vec4(mix(c * uTint, fogc, f), a * t.a);
  }`;
  // sky: gradient, a square sun and slow blocky clouds, drawn behind everything
  const SKY_VS = `#version 300 es
  in vec2 p; out vec2 vP;
  void main() { vP = p; gl_Position = vec4(p, 0.99999, 1.0); }`;
  const SKY_FS = `#version 300 es
  precision highp float;
  in vec2 vP; uniform mat4 uInv; uniform vec3 uCam; uniform float uTime; uniform vec3 uHor; uniform float uShade; uniform float uSunset; uniform vec3 uSun; uniform float uNight; uniform float uClouds;
  float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { v += vn(p) * a; p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  out vec4 o;
  bool cloud(vec2 c) { return hash(c) * 0.55 + hash(floor(c / 4.0)) * 0.45 > 0.62; }
  // night: darken the sky, then add blocky stars and a square moon opposite the sun
  vec3 night(vec3 col, vec3 d, vec3 sd) {
    if (uNight <= 0.0) return col;
    col *= mix(vec3(1.0), vec3(0.1, 0.12, 0.24), uNight);
    if (d.y <= 0.0) return col;
    vec3 c = floor(d * 90.0);
    float h = hash(c.xy + c.z * 37.17);
    if (h > 0.996) col += vec3(0.85, 0.88, 1.0) * uNight * (0.45 + 0.55 * fract(h * 931.0)) * smoothstep(0.0, 0.15, d.y);
    vec3 md = -sd; float m = dot(d, md);
    if (m > 0.0) {
      vec3 su = normalize(cross(md, vec3(0.0, 0.0, 1.0))); vec3 sv = cross(su, md);
      vec2 q = vec2(dot(d, su), dot(d, sv)) / m;
      if (max(abs(q.x), abs(q.y)) < 0.06) col = mix(vec3(0.86, 0.88, 0.93), vec3(0.6, 0.62, 0.7), step(0.72, hash(floor(q * 40.0))));
      col += vec3(0.5, 0.55, 0.75) * pow(m, 40.0) * 0.25 * uNight;
    }
    return col;
  }
  void main() {
    vec4 w = uInv * vec4(vP, 1.0, 1.0);
    vec3 d = normalize(w.xyz / w.w - uCam);
    vec3 sd = uSun;
    vec3 zen = mix(vec3(0.27, 0.49, 0.92), vec3(0.2, 0.22, 0.5), uSunset);
    vec3 hor = mix(uHor, mix(vec3(0.95, 0.55, 0.45), vec3(1.0, 0.55, 0.2), pow(max(dot(normalize(d.xz + 1e-4), normalize(sd.xz)), 0.0), 2.0)), uSunset);
    vec3 col = d.y > 0.0 ? mix(hor, zen, pow(clamp(d.y * (1.4 + uSunset * 1.2), 0.0, 1.0), 0.7)) : mix(hor, hor * 0.82, clamp(-d.y * 4.0, 0.0, 1.0));
    float sdot = dot(d, sd);
    if (sdot > 0.0 && d.y > 0.0) {
      vec3 su = normalize(cross(sd, vec3(0.0, 0.0, 1.0))); vec3 sv = cross(su, sd);
      vec2 q = vec2(dot(d, su), dot(d, sv)) / sdot;
      float m = max(abs(q.x), abs(q.y));
      if (m < 0.075 + uSunset * 0.04) col = mix(mix(vec3(1.0, 0.96, 0.7), vec3(1.0, 0.55, 0.2), uSunset), mix(vec3(1.0, 1.0, 0.92), vec3(1.0, 0.8, 0.45), uSunset), step(m, 0.05 + uSunset * 0.03));
      col += vec3(1.0, 0.9, 0.6) * pow(sdot, 48.0) * 0.3;
      col += vec3(1.0, 0.5, 0.2) * pow(sdot, 6.0) * 0.5 * uSunset;
    }
    if (uShade > 1.5) {
      // warm glow near the sun, soft fluffy clouds lit from the sun side
      col = mix(col, vec3(1.0, 0.88, 0.66), pow(max(sdot, 0.0), 5.0) * 0.45);
      if (d.y > 0.02) {
        float t = (110.0 - uCam.y) / d.y;
        vec2 cp = (uCam.xz + d.xz * t) / 90.0 + vec2(uTime * 0.006, 0.0);
        float n = fbm(cp); float cov = smoothstep(0.48, 0.72, n);
        float lit = clamp(0.65 + (fbm(cp + vec2(0.05, 0.05) * sd.xz) - n) * -6.0, 0.4, 1.15);
        vec3 cc = mix(vec3(0.66, 0.7, 0.8), vec3(1.0, 0.96, 0.9), lit);
        cc = mix(cc, mix(vec3(0.55, 0.4, 0.5), vec3(1.0, 0.68, 0.45), lit), uSunset);
        if (uShade > 2.5) col += vec3(1.0, 0.85, 0.6) * pow(max(sdot, 0.0), 3.0) * 0.12; // soft sun bloom
        col = mix(col, cc, cov * (1.0 - smoothstep(300.0, 1400.0, t)) * 0.95);
      }
      o = vec4(night(col, d, sd), 1.0); return;
    }
    if (d.y > 0.02) {
      float t = (92.0 - uCam.y) / d.y;
      vec2 cp = uCam.xz + d.xz * t + vec2(uTime * 0.9, 0.0);
      vec2 g = cp / 12.0; vec2 cell = floor(g);
      if (uClouds > 0.5 && cloud(cell)) {
        float fade = 1.0 - smoothstep(250.0, 900.0, t);
        vec2 fr = fract(g);
        // shade only the outside edge of each cloud, not the seams between its cells
        float e = 1.0;
        if (!cloud(cell + vec2(-1.0, 0.0))) e = min(e, fr.x);
        if (!cloud(cell + vec2(1.0, 0.0))) e = min(e, 1.0 - fr.x);
        if (!cloud(cell + vec2(0.0, -1.0))) e = min(e, fr.y);
        if (!cloud(cell + vec2(0.0, 1.0))) e = min(e, 1.0 - fr.y);
        vec3 cc = mix(vec3(0.84, 0.87, 0.93), vec3(1.0), smoothstep(0.0, 0.07, e));
        col = mix(col, cc, 0.82 * fade);
      }
    }
    o = vec4(night(col, d, sd), 1.0);
  }`;
  const SKY = [0.68, 0.82, 0.99];
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function initGL() {
    if (!gl) { $('loading').textContent = 'Your browser needs WebGL 2 to run Block Arena.'; throw new Error('no webgl2'); }
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    gl.useProgram(prog);
    uMat = gl.getUniformLocation(prog, 'uMat'); uCam = gl.getUniformLocation(prog, 'uCam'); uFog = gl.getUniformLocation(prog, 'uFog'); uFogOn = gl.getUniformLocation(prog, 'uFogOn'); uFogStrength = gl.getUniformLocation(prog, 'uFogStrength'); uTint = gl.getUniformLocation(prog, 'uTint'); uFogCol = gl.getUniformLocation(prog, 'uFogCol'); uTime = gl.getUniformLocation(prog, 'uTime'); uShade = gl.getUniformLocation(prog, 'uShade'); uSunset = gl.getUniformLocation(prog, 'uSunset'); uCamF = gl.getUniformLocation(prog, 'uCamF'); uSun = gl.getUniformLocation(prog, 'uSun'); uNight = gl.getUniformLocation(prog, 'uNight');
    gl.uniform3fv(uFogCol, SKY);
    skyProg = gl.createProgram(); gl.attachShader(skyProg, sh(gl.VERTEX_SHADER, SKY_VS)); gl.attachShader(skyProg, sh(gl.FRAGMENT_SHADER, SKY_FS)); gl.linkProgram(skyProg);
    gl.useProgram(skyProg);
    uSkyInv = gl.getUniformLocation(skyProg, 'uInv'); uSkyCam = gl.getUniformLocation(skyProg, 'uCam'); uSkyTime = gl.getUniformLocation(skyProg, 'uTime'); uSkyShade = gl.getUniformLocation(skyProg, 'uShade'); uSkySunset = gl.getUniformLocation(skyProg, 'uSunset'); uSkySun = gl.getUniformLocation(skyProg, 'uSun'); uSkyNight = gl.getUniformLocation(skyProg, 'uNight'); uClouds = gl.getUniformLocation(skyProg, 'uClouds'); uWind = gl.getUniformLocation(prog, 'uWind');
    gl.uniform3fv(gl.getUniformLocation(skyProg, 'uHor'), SKY);
    skyVao = gl.createVertexArray(); gl.bindVertexArray(skyVao);
    const skyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(skyProg, 'p'); gl.enableVertexAttribArray(pl); gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.useProgram(prog);
    worldBuf = gl.createBuffer(); dynBuf = gl.createBuffer();
    const tex = gl.createTexture(); atlasTex = tex; gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ATLAS, ATLAS, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(mem.buffer, ex.atlas_ptr(), ATLAS * ATLAS * 4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  function invert4(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null; det = 1 / det;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ]);
  }
  function bindAttribs(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const st = 36;
    const a = (name, n, off) => { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, off); };
    a('aPos', 3, 0); a('aUv', 2, 12); a('aCol', 4, 20);
  }
  function resize() {
    const c = $('gl'), h = $('hud');
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * S.res / 100;
    const w = Math.max(1, Math.round(innerWidth * dpr)), hh = Math.max(1, Math.round(innerHeight * dpr));
    if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
    const hd = Math.min(window.devicePixelRatio || 1, 2);
    const hw = Math.round(innerWidth * hd), hhh = Math.round(innerHeight * hd);
    if (h.width !== hw || h.height !== hhh) { h.width = hw; h.height = hhh; }
  }

  // ---------------------------------------------------------------- icons (cut from Rust's texture sheet)
  const icons = [];
  const TILE = 32, ATLAS = TILE * 16; // texture sheet: 16x16 tiles of 32 pixels (matches tex.rs)
  let sheetCanvas, atlasTex;
  // ---------------------------------------------------------------- skin maker: colours and hair style, painted by Rust into your own skin tiles
  const SKIN_DEFAULT = { skin: '#ce9c7c', hair: '#463020', eyes: '#2e4c96', shirt: '#3c82e0', pants: '#3c405c', shoes: '#302c32', style: 0 };
  const SKIN_PARTS = [['skin', 'Skin'], ['hair', 'Hair'], ['eyes', 'Eyes'], ['shirt', 'Shirt'], ['pants', 'Trousers'], ['shoes', 'Shoes']];
  let skin = { ...SKIN_DEFAULT, ...load('skin', {}) };
  function applySkin() {
    const hex = v => /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : 0;
    ex.set_skin(...SKIN_PARTS.map(([k]) => hex(skin[k])), skin.style | 0);
    // Use the supplied pixel skin for the default appearance. Custom colours keep the skin maker output.
    if (Object.keys(SKIN_DEFAULT).every(k => skin[k] === SKIN_DEFAULT[k])) {
      const atlas = new Uint8Array(mem.buffer, ex.atlas_ptr(), 512 * 512 * 4);
      for (const tile of [48, 49, 50, 51, 52, 53, 60, 61, 62]) {
        for (let y = 0; y < 32; y++) {
          const src = (((tile / 16 | 0) * 32 + y) * 512 + (tile % 16) * 32) * 4;
          const destTile = tile + 64;
          const dst = (((destTile / 16 | 0) * 32 + y) * 512 + (destTile % 16) * 32) * 4;
          atlas.copyWithin(dst, src, src + 32 * 4);
        }
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ATLAS, ATLAS, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(mem.buffer, ex.atlas_ptr(), ATLAS * ATLAS * 4));
    const src = new Uint8ClampedArray(mem.buffer, ex.atlas_ptr(), ATLAS * ATLAS * 4).slice();
    sheetCanvas.getContext('2d').putImageData(new ImageData(src, ATLAS, ATLAS), 0, 0);
  }
  function drawSkinPreview() {
    const c = $('skin-prev'), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, c.width, c.height);
    const u = 10, ox = 20, part = (t, px, py, w, h) => x.drawImage(sheetCanvas, (t % 16) * TILE, Math.floor(t / 16) * TILE, TILE, TILE, ox + px * u, py * u, w * u, h * u);
    const O = 64; // SKIN_OFF in tex.rs
    part(49 + O, 4, 0, 8, 8);                                         // face
    part(51 + O, 4, 8, 8, 12);                                        // shirt
    part(62 + O, 0, 8, 4, 12); part(62 + O, 12, 8, 4, 12);            // arms
    part(52 + O, 4, 20, 4, 10); part(52 + O, 8, 20, 4, 10);           // legs
    part(53 + O, 4, 30, 4, 2); part(53 + O, 8, 30, 4, 2);             // shoes
  }
  function renderSkin() {
    const box = $('skin-opts'); box.innerHTML = '';
    for (const [k, label] of SKIN_PARTS) {
      const l = document.createElement('label'); l.className = 'mcb skin-row'; l.textContent = label + ' ';
      const inp = document.createElement('input'); inp.type = 'color'; inp.value = skin[k];
      inp.oninput = () => { skin[k] = inp.value; save('skin', skin); applySkin(); drawSkinPreview(); };
      l.appendChild(inp); box.appendChild(l);
    }
    const st = document.createElement('button'); st.className = 'mcb';
    const names = ['Short hair', 'Long hair', 'Buzz cut'];
    st.textContent = 'Hair: ' + names[skin.style | 0];
    st.onclick = () => { skin.style = ((skin.style | 0) + 1) % 3; save('skin', skin); applySkin(); renderSkin(); };
    const rs = document.createElement('button'); rs.className = 'mcb'; rs.textContent = 'Reset';
    rs.onclick = () => { skin = { ...SKIN_DEFAULT }; save('skin', skin); applySkin(); renderSkin(); };
    box.append(st, rs);
    drawSkinPreview();
  }
  function initIcons() {
    sheetCanvas = document.createElement('canvas'); sheetCanvas.width = ATLAS; sheetCanvas.height = ATLAS;
    const cx = sheetCanvas.getContext('2d');
    const src = new Uint8ClampedArray(mem.buffer, ex.atlas_ptr(), ATLAS * ATLAS * 4).slice();
    cx.putImageData(new ImageData(src, ATLAS, ATLAS), 0, 0);
    for (let id = 0; id < defs.items.length; id++) {
      const t = 16 + id, c = document.createElement('canvas'); c.width = TILE; c.height = TILE;
      c.getContext('2d').drawImage(sheetCanvas, (t % 16) * TILE, Math.floor(t / 16) * TILE, TILE, TILE, 0, 0, TILE, TILE);
      icons[id] = c.toDataURL();
    }
  }
  function drawIcon(ctx, id, x, y, size) { const t = 16 + id; ctx.drawImage(sheetCanvas, (t % 16) * TILE, Math.floor(t / 16) * TILE, TILE, TILE, x, y, size, size); }

  // ---------------------------------------------------------------- inventory data
  const SLOTS = 46, OFFHAND = 40, ARMOR = 36, CRAFT = 41;
  function stackAt(arr, i) { const a = arr[i * 2], e = arr[i * 2 + 1]; const id = a & 255, count = (a >> 8) & 255, used = a >>> 16; const ench = []; for (let k = 0; k < 10; k++) ench.push((e >>> (k * 3)) & 7); return { id, count, used, ench }; }
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  function itemName(s) { return defs.items[s.id] ? defs.items[s.id].name : ''; }
  function enchLines(s) { const out = []; s.ench.forEach((l, k) => { if (l > 0) out.push(defs.ench[k] + (k === 7 || k === 8 ? '' : ' ' + ROMAN[l])); }); return out; }

  // ---------------------------------------------------------------- input
  const keys = new Set();
  let locked = false, invOpen = false, menuOpen = true, view = 0, sprintToggled = false, sneakToggled = false, rebinding = null, hoverSlot = -1;
  // double-tap forward to sprint (like holding the sprint key), until forward is let go
  let fwdUpAt = -1e9, tapSprint = false;
  const isDown = act => keys.has(B[act]);
  function inputBits() {
    if (!locked || invOpen || menuOpen || chatOpen) return 0;
    let b = 0;
    if (isDown('forward')) b |= 1; if (isDown('back')) b |= 2; if (isDown('left')) b |= 4; if (isDown('right')) b |= 8;
    if (isDown('jump')) b |= 16; if (S.toggleSneak ? sneakToggled : isDown('sneak')) b |= 32;
    if (tapSprint || (S.toggleSprint ? sprintToggled : isDown('sprint'))) b |= 64;
    if (isDown('use')) b |= 128;
    if (isDown('attack')) b |= 256; // held: breaks the block you're looking at
    return b;
  }
  function press(code) {
    if (rebinding) { finishRebind(code); return true; }
    if (invOpen) {
      if (code === B.inventory) { closeInventory(); return true; }
      for (let n = 1; n <= 9; n++) if (code === B['hot' + n] && hoverSlot >= 0) { ex.inv_hotkey(hoverSlot, n - 1); return true; }
      if (code === B.offhand && hoverSlot >= 0) { ex.inv_hotkey(hoverSlot, OFFHAND); return true; }
      return false;
    }
    if (menuOpen || !locked) return false;
    if (code === B.attack) { ex.action(1, 0); return true; }
    if (code === B.inventory) { openInventory(); return true; }
    if (code === B.offhand) { ex.action(3, 0); return true; }
    if (code === B.view) { view = (view + 1) % 3; ex.set_option(7, view); return true; }
    if (code === B.refill) { ex.action(4, 0); toast('Kit refilled'); return true; }
    if (code === B.chat) { if (net.live && !net.watch) openChat(); else toast('Chat works in online matches'); return true; }
    if (code === B.sprint && S.toggleSprint) { sprintToggled = !sprintToggled; return true; }
    if (code === B.sneak && S.toggleSneak) { sneakToggled = !sneakToggled; return true; }
    for (let n = 1; n <= 9; n++) if (code === B['hot' + n]) { ex.action(2, n - 1); return true; }
    return keys.has(code);
  }
  addEventListener('keydown', e => {
    if (chatOpen) return; // the chat box handles its own keys
    if (replayOn) { if (e.code === 'Escape' || e.code === 'KeyP') stopReplay(); e.preventDefault(); return; }
    if (e.code === 'KeyP' && !menuOpen && !invOpen && !rebinding && mode >= 0) { startReplay(); return; }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (rebinding) { rebinding = null; renderControls(); }
      else if (invOpen) closeInventory();
      else if (menuOpen) { if (menuWhich !== 'main') showMenu('main'); else if (mode >= 0) hideMenu(); }
      else { document.exitPointerLock(); showMenu('main'); }
      return;
    }
    const was = keys.has(e.code);
    keys.add(e.code);
    if (!was && e.code === B.forward) tapSprint = performance.now() - fwdUpAt < 300;
    if (!was && press(e.code)) e.preventDefault();
    if (locked || e.code === 'F5' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === B.forward) { fwdUpAt = performance.now(); tapSprint = false; } });
  addEventListener('blur', () => { keys.clear(); tapSprint = false; });
  // fullscreen also locks the keyboard where the browser allows it, so Ctrl+W can't close the tab mid-fight
  function goFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const p = el.requestFullscreen ? el.requestFullscreen() : null;
    const after = () => { try { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(() => {}); } catch (e) {} };
    if (p && p.then) p.then(after).catch(() => toast('Fullscreen is not available here')); else after();
  }
  document.addEventListener('fullscreenchange', () => { const b = $('btn-full'); if (b) b.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; if (!document.fullscreenElement) { try { navigator.keyboard && navigator.keyboard.unlock && navigator.keyboard.unlock(); } catch (e) {} } });
  const glc = $('gl');
  glc.addEventListener('mousedown', e => {
    if (menuOpen || replayOn) return;
    if (!locked) { lock(); return; }
    if (mode === 7) { ex.spectate_switch(); sfx('click'); return; }
    if (kc) return;
    const code = 'Mouse' + e.button;
    keys.add(code); press(code); e.preventDefault();
  });
  addEventListener('mouseup', e => { keys.delete('Mouse' + e.button); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => {
    if (!locked || invOpen || menuOpen) return;
    // some browsers send a sudden huge jump with pointer lock: ignore those
    if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
    const k = 0.0022 * S.sens / 100;
    ex.look(-e.movementX * k, e.movementY * k * (S.invert ? -1 : 1));
  });
  addEventListener('wheel', e => { if (locked && !invOpen && !menuOpen) ex.action(5, e.deltaY > 0 ? 1 : -1); }, { passive: true });
  function lock() { try { const r = glc.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => glc.requestPointerLock()); } catch (e) { glc.requestPointerLock(); } }
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === glc;
    if (locked) { $('click-hint').classList.add('hidden'); }
    else { keys.clear(); if (!invOpen && !menuOpen && !replayOn && !chatOpen) showMenu('main'); }
  });

  // ---------------------------------------------------------------- menus
  let mode = -1, menuWhich = 'main';
  const MC_TITLES = { skin: 'Skin Maker', settings: 'Options', controls: 'Controls', profiles: 'Profiles and Leaderboard', online: 'Multiplayer', play: 'Singleplayer', help: 'How to Play' };
  function showMenu(which) {
    menuOpen = true; menuWhich = which; if (mode !== 4 && mode !== 7) ex.action(6, 1); // online can't pause
    $('menu').classList.remove('hidden');
    const title = MC_TITLES[which] || (mode >= 0 ? 'Game Menu' : '');
    $('menu').classList.add('mc'); $('menu').classList.toggle('title', mode < 0);
    $('title-logo').classList.toggle('hidden', !(mode < 0 && which === 'main'));
    $('t-ver').classList.toggle('hidden', mode >= 0); $('t-copy').classList.toggle('hidden', mode >= 0);
    $('btn-quit').textContent = mode >= 0 ? 'Quit to Title' : 'Quit Game';
    $('btn-ranked').textContent = `Ranked vs bot · your rating ${rating}`;
    $('btn-replay').classList.toggle('hidden', mode < 0);
    $('mc-title').classList.toggle('hidden', !title); $('mc-title').textContent = title;
    for (const id of ['main', 'play', 'skin', 'settings', 'controls', 'help', 'profiles', 'online']) $('menu-' + id).classList.toggle('hidden', id !== which);
    $('btn-back').classList.toggle('hidden', which === 'main');
    $('btn-resume').classList.toggle('hidden', mode < 0);
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', +b.dataset.mode === mode));
    document.querySelectorAll('#diff button').forEach(b => b.classList.toggle('on', +b.dataset.d === S.difficulty));
    document.querySelectorAll('#maps button').forEach(b => b.classList.toggle('on', +b.dataset.map === S.map));
    if (which === 'settings') renderSettings();
    if (which === 'controls') renderControls();
    if (which === 'profiles') renderProfiles();
    if (which === 'skin') renderSkin();
  }
  function hideMenu() { menuOpen = false; $('menu').classList.add('hidden'); $('t-ver').classList.add('hidden'); $('t-copy').classList.add('hidden'); ex.panorama(0, 0); ex.action(6, 0); lock(); }
  function buildMenus() {
    document.querySelectorAll('#maps button').forEach(b => b.onclick = () => { if (mode === 4) { toast('The room maker picks the map online'); return; } S.map = +b.dataset.map; save('settings', S); applySettings(); showMenu(menuWhich); });
    $('btn-online').onclick = () => { showMenu('online'); $('on-name').value = $('on-name').value || (authTok() && authTok().name) || ''; };
    $('on-create').onclick = () => netConnect('');
    $('on-join').onclick = () => netConnect($('on-code').value);
    $('on-watch').onclick = () => { if ($('on-code').value.trim()) netConnect($('on-code').value, true); else netStatus('Type the room code of the match you want to watch.'); };
    $('btn-replay').onclick = () => startReplay();
    $('btn-ranked').onclick = () => { netClose(); ranked = true; mode = 1; sendLayout(); ex.start(1, 1); chatLog.length = 0; renderChat(); hideMenu(); audio(); toast(`Ranked: mace kit vs a Normal bot (rated ${BOT_RATING}). Your rating: ${rating}`); };
    document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { netClose(); ranked = false; mode = +b.dataset.mode; sendLayout(); ex.start(mode, S.difficulty); chatLog.length = 0; renderChat(); hideMenu(); audio(); });
    document.querySelectorAll('#diff button').forEach(b => b.onclick = () => { S.difficulty = +b.dataset.d; save('settings', S); showMenu(menuWhich); if (mode === 1 || mode === 2) toast('Bot difficulty changes next match'); });
    $('btn-resume').onclick = () => { hideMenu(); };
    $('btn-single').onclick = () => showMenu('play');
    $('btn-skin').onclick = () => showMenu('skin');
    $('btn-quit').onclick = () => { if (mode < 0) { location.href = '/'; return; } netClose(); ranked = false; mode = -1; ex.start(0, S.difficulty); showMenu('main'); };
    drawLogo(); $('splash').textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
    $('btn-settings').onclick = () => showMenu('settings');
    $('btn-controls').onclick = () => showMenu('controls');
    $('btn-help').onclick = () => showMenu('help');
    $('btn-profiles').onclick = () => showMenu('profiles');
    $('btn-save-layout').onclick = saveLayout;
    $('btn-full').onclick = goFullscreen;
    $('btn-back').onclick = () => showMenu('main');
  }
  // ---------------------------------------------------------------- title screen logo: our own block letters, carved stone
  const SPLASHES = ['Written in Rust!', 'Now with shields!', 'Mind the void!', 'Smash!', 'Wind charge up!', 'Water bucket clutch!', 'Crossbows!', '20 ticks a second!', 'Also try the dummy!', 'Pop that totem!', 'Every pixel by hand!', 'Merry Christmas!', 'W-tap!', 'Pearl catch!', 'Axes beat shields!'];
  const GLYPHS = {
    B: ['XXXX.', 'X...X', 'XXXX.', 'X...X', 'X...X', 'XXXX.'], L: ['X....', 'X....', 'X....', 'X....', 'X....', 'XXXXX'],
    O: ['.XXX.', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'], C: ['.XXXX', 'X....', 'X....', 'X....', 'X....', '.XXXX'],
    K: ['X...X', 'X..X.', 'XXX..', 'X..X.', 'X...X', 'X...X'], A: ['.XXX.', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
    R: ['XXXX.', 'X...X', 'XXXX.', 'X..X.', 'X...X', 'X...X'], E: ['XXXXX', 'X....', 'XXXX.', 'X....', 'X....', 'XXXXX'],
    N: ['X...X', 'XX..X', 'X.X.X', 'X..XX', 'X...X', 'X...X'], U: ['X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
    S: ['.XXXX', 'X....', '.XXX.', '....X', '....X', 'XXXX.'], T: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..'],
    D: ['XXXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'XXXX.'], I: ['XXXXX', '..X..', '..X..', '..X..', '..X..', 'XXXXX'], ' ': ['...', '...', '...', '...', '...', '...']
  };
  function drawWord(x, text, cx, top, c, depth, face) {
    const px = []; let ox = 0;
    for (const ch of text) { const g = GLYPHS[ch]; g.forEach((row, y) => [...row].forEach((v, k) => { if (v === 'X') px.push([ox + k, y]); })); ox += g[0].length + 1; }
    const set = new Set(px.map(p => p + '')), has = (a, b) => set.has(a + ',' + b);
    const x0 = Math.round(cx - ((ox - 1) * c) / 2);
    let seed = text.length * 977; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    x.fillStyle = '#000'; for (const [i, j] of px) x.fillRect(x0 + i * c - 2, top + j * c - 2, c + 4 + depth, c + 4 + depth);
    for (let d = depth; d >= 1; d--) { x.fillStyle = `rgb(${50 + d * 3},${50 + d * 3},${54 + d * 3})`; for (const [i, j] of px) x.fillRect(x0 + i * c + d, top + j * c + d, c, c); }
    const s = Math.max(2, c >> 2);
    for (const [i, j] of px) {
      const X = x0 + i * c, Y = top + j * c;
      for (let a = 0; a < c; a += s) for (let b = 0; b < c; b += s) { const v = face + Math.round((rnd() - 0.5) * 34); x.fillStyle = `rgb(${v},${v},${v + 4})`; x.fillRect(X + a, Y + b, s, s); }
      x.fillStyle = 'rgba(255,255,255,.35)'; if (!has(i, j - 1)) x.fillRect(X, Y, c, s); if (!has(i - 1, j)) x.fillRect(X, Y, s, c);
      x.fillStyle = 'rgba(0,0,0,.3)'; if (!has(i, j + 1)) x.fillRect(X, Y + c - s, c, s); if (!has(i + 1, j)) x.fillRect(X + c - s, Y, s, c);
    }
  }
  function drawLogo() {
    const x = $('logo').getContext('2d'); x.clearRect(0, 0, 700, 130);
    drawWord(x, 'BLOCK ARENA', 345, 6, 10, 8, 150);
    drawWord(x, 'RUST EDITION', 345, 92, 4, 3, 205);
  }
  // [key, label, type, ...]: 'head' starts a section; 'range' min max step format; 'check'; 'cycle' [[value, text]]
  const ONOFF = v => v ? 'ON' : 'OFF';
  const SETTING_ROWS = [
    [null, 'Appearance packs', 'head'],
    ['armorAppearance', 'Armour appearance', 'cycle', [[0, 'Netherite'], [1, 'Diamond']]],
    ['biome', 'Biome colours', 'cycle', [[0, 'Classic'], [1, 'Snowy'], [2, 'Desert'], [3, 'Lush']]],
    ['trim', 'Decorative block patterns', 'check'],
    ['lighting', 'Lighting colours', 'cycle', [[0, 'Classic'], [1, 'Warm'], [2, 'Moonlight']]],
    ['pack', 'Resource pack', 'cycle', [[0, 'Original pixels'], [1, 'Soft colours'], [2, 'Vivid colours']]],
    ['fog', 'Atmospheric fog', 'range', 0, 100, 5, v => v + '%'],
    ['wind', 'Wind strength', 'range', 0, 100, 5, v => v + '%'],
    [null, 'Audio levels', 'head'],
    ['musicVolume', 'Ambient music', 'range', 0, 100, 5, v => v + '%'],
    ['menuVolume', 'Menu sounds', 'range', 0, 100, 5, v => v + '%'],
    [null, 'World & ambience', 'head'],
    ['weather', 'Weather', 'cycle', [[0, 'Clear'], [1, 'Rain'], [2, 'Snow'], [3, 'Thunderstorm']]],
    ['weatherStrength', 'Weather intensity', 'range', 0, 100, 5, v => v + '%'],
    ['windAudio', 'Wind ambience', 'check'],
    ['ambientVolume', 'Ambient volume', 'range', 0, 100, 5, v => v + '%'],
    ['clouds', 'Clouds', 'check'],
    ['foliage', 'Plant sway', 'check'],
    ['footsteps', 'Footsteps', 'check'],
    ['stepSurface', 'Footstep sound', 'cycle', [[0, 'Grass'], [1, 'Stone'], [2, 'Wood'], [3, 'Sand']]],
    ['stepVolume', 'Footstep volume', 'range', 0, 100, 5, v => v + '%'],
    [null, 'Video Settings', 'head'],
    ['shaders', 'Graphics', 'cycle', [[0, 'Off'], [1, 'Fast'], [2, 'Fancy'], [3, 'Fabulous!']]],
    ['render', 'Render Distance', 'range', 24, 160, 4, v => v + ' blocks'],
    ['time', 'Time of Day', 'cycle', [[1, 'Day and night'], [0, 'Always day'], [2, 'Always sunset'], [3, 'Always night']]],
    ['ao', 'Smooth Lighting', 'check'],
    ['fov', 'FOV', 'range', 50, 110, 1, v => v === 70 ? 'Normal' : String(v)],
    ['gui', 'GUI Scale', 'cycle', [[0, 'Auto'], [1, '1'], [2, '2'], [3, '3'], [4, '4']]],
    ['brightness', 'Brightness', 'range', 50, 150, 5, v => v === 100 ? 'Moody' : v > 100 ? 'Bright +' + (v - 100) + '%' : (v - 100) + '%'],
    ['particles', 'Particles', 'check', v => v ? 'All' : 'Minimal'],
    ['res', 'Resolution', 'range', 40, 100, 5, v => v + '%'],
    ['bob', 'View Bobbing', 'check'],
    ['screenShake', 'Hurt Shake', 'check'],
    ['vignette', 'Vignette', 'check'],
    ['maxFps', 'Max Framerate', 'cycle', [[1, 'VSync (screen rate)'], [0, 'Unlimited']]],
    ['fps', 'Show FPS', 'check'],
    [null, 'Mouse, Keys and Sound', 'head'],
    ['sens', 'Sensitivity', 'range', 20, 300, 5, v => v + '%'],
    ['invert', 'Invert Mouse', 'check'],
    ['toggleSprint', 'Sprint', 'check', v => v ? 'Toggle' : 'Hold'],
    ['toggleSneak', 'Sneak', 'check', v => v ? 'Toggle' : 'Hold'],
    ['volume', 'Volume', 'range', 0, 100, 5, v => v ? v + '%' : 'OFF'],
    [null, 'Practice Dummies', 'head'],
    ['dummies', 'Dummies', 'range', 1, 5, 1, v => String(v)],
    ['dummyArmor', 'Dummy Armour', 'check'],
    ['dummyMoves', 'Dummy Strafes', 'check'],
  ];
  function renderSettings() {
    const box = $('menu-settings'); box.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'mc-grid'; box.appendChild(grid);
    for (const [key, label, type, a, b, step, fmt] of SETTING_ROWS) {
      if (type === 'head') { const h = document.createElement('div'); h.className = 'mc-head'; h.textContent = label; grid.appendChild(h); continue; }
      if (type === 'range') {
        const wrap = document.createElement('label'); wrap.className = 'mcs';
        const inp = document.createElement('input'); inp.type = 'range'; inp.min = a; inp.max = b; inp.step = step; inp.value = S[key]; inp.setAttribute('aria-label', label);
        const knob = document.createElement('i'); knob.className = 'knob';
        const txt = document.createElement('span');
        const show = () => { txt.textContent = label + ': ' + fmt(S[key]); knob.style.left = `calc(${(S[key] - a) / (b - a) * 100}% - ${(S[key] - a) / (b - a) * 14}px)`; };
        inp.oninput = () => { S[key] = +inp.value; show(); applySettings(); save('settings', S); };
        show(); wrap.append(inp, knob, txt); grid.appendChild(wrap);
      } else {
        const btn = document.createElement('button'); btn.className = 'mcb';
        const text = () => type === 'check' ? label + ': ' + (a ? a(S[key]) : ONOFF(S[key])) : label + ': ' + (a.find(o => o[0] === S[key]) || a[0])[1];
        btn.textContent = text();
        btn.onclick = () => {
          if (type === 'check') S[key] = !S[key];
          else { const k = a.findIndex(o => o[0] === S[key]); S[key] = a[(k + 1) % a.length][0]; }
          btn.textContent = text(); applySettings(); save('settings', S); sfx('click');
        };
        grid.appendChild(btn);
      }
    }
    const reset = document.createElement('button'); reset.className = 'mcb'; reset.style.marginTop = '10px'; reset.textContent = 'Reset to defaults';
    reset.onclick = () => { S = { ...DEFAULT_SETTINGS, difficulty: S.difficulty }; save('settings', S); applySettings(); renderSettings(); };
    box.appendChild(reset);
  }

  // ---------------------------------------------------------------- kit layouts and public profiles
  let layouts = load('layouts', {});
  const kitName = () => mode === 2 ? 'sword' : 'mace';
  function sendLayout() {
    ex.set_layout(255, 0, 0);
    const l = layouts[kitName()];
    if (l) l.forEach(([id, en], k) => ex.set_layout(k, id, en >>> 0));
  }
  function saveLayout() {
    if (mode < 0) return;
    const inv = u32(ex.inv_ptr(), (SLOTS + 1) * 2);
    layouts[kitName()] = Array.from({ length: 41 }, (_, k) => [inv[k * 2] & 255, inv[k * 2 + 1] >>> 0]);
    save('layouts', layouts); sendLayout(); toast(`Saved your ${kitName()} kit layout. New kits use it.`); sfx('level');
  }
  const authTok = () => { try { const a = JSON.parse(localStorage.getItem('nx_auth')); return a && a.token ? a : null; } catch (e) { return null; } };
  async function papi(path, opts = {}) {
    const a = authTok();
    const r = await fetch(path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', ...(a ? { Authorization: 'Bearer ' + a.token } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'Server error (' + r.status + ')');
    return j;
  }
  // only known settings, right type, inside the slider's range: a shared profile can't black out someone's screen
  function cleanSettings(raw) {
    const out = {};
    for (const [k, v] of Object.entries(raw || {})) {
      if (!(k in DEFAULT_SETTINGS) || typeof v !== typeof DEFAULT_SETTINGS[k]) continue;
      const row = SETTING_ROWS.find(r => r[0] === k);
      if (typeof v === 'number') {
        if (!isFinite(v)) continue;
        out[k] = row && row[2] === 'range' ? Math.min(row[4], Math.max(row[3], v)) : row && row[2] === 'cycle' ? (row[3].some(o => o[0] === v) ? v : DEFAULT_SETTINGS[k]) : v;
      } else out[k] = v;
    }
    return out;
  }
  function applyProfile(p) {
    const keep = { difficulty: S.difficulty };
    S = { ...DEFAULT_SETTINGS, ...cleanSettings(p.settings), ...keep }; save('settings', S);
    if (p.binds && Object.keys(p.binds).length) { B = { ...DEFAULT_BINDS, ...p.binds }; save('binds', B); }
    if (p.layouts) { layouts = { ...p.layouts }; save('layouts', layouts); sendLayout(); }
    sentArmor = null; applySettings();
    toast(`Loaded ${p.name}'s profile. Kit layout applies to your next kit (press R in practice).`);
  }
  async function renderProfiles() {
    const box = $('menu-profiles'); box.innerHTML = '';
    const me = authTok();
    const note = document.createElement('div'); note.className = 'prof-note';
    note.textContent = me ? `Signed in as ${me.name || 'you'}. Saving shares your settings, keys and kit layouts with everyone.` : 'Sign in on the main LS Arcade page to share your own profile. Anyone can load one.';
    box.appendChild(note);
    if (me) {
      const row = document.createElement('div'); row.className = 'mc-grid';
      const saveB = document.createElement('button'); saveB.className = 'mcb'; saveB.textContent = 'Save my profile (public)';
      saveB.onclick = async () => { try { await papi('/api/arena/profile', { method: 'POST', body: { settings: S, binds: B, layouts } }); toast('Profile saved. Everyone can load it now.'); renderProfiles(); } catch (e) { toast(e.message); } };
      const delB = document.createElement('button'); delB.className = 'mcb'; delB.textContent = 'Delete my profile';
      delB.onclick = async () => { try { await papi('/api/arena/profile', { method: 'DELETE' }); toast('Profile deleted.'); renderProfiles(); } catch (e) { toast(e.message); } };
      row.append(saveB, delB); box.appendChild(row);
    }
    const tip = document.createElement('div'); tip.className = 'prof-note'; tip.textContent = 'Tip: open your inventory (E) in a match, move items where you like, then press "Save this slot layout".'; box.appendChild(tip);
    leaderboardHtml('arenasmash', 'Best smash (vs bot or player)', ' dmg').then(el => box.appendChild(el));
    leaderboardHtml('arenafast', 'Fastest win vs Hard bot', 's').then(el => box.appendChild(el));
    leaderboardHtml('arenarank', 'Ranked: peak rating', '').then(el => box.appendChild(el));
    const list = document.createElement('div'); list.textContent = 'Loading profiles…'; box.appendChild(list);
    try {
      const { profiles } = await papi('/api/arena/profiles');
      list.textContent = profiles.length ? '' : 'No public profiles yet. Be the first!';
      for (const pr of profiles) {
        const r = document.createElement('div'); r.className = 'prof-row';
        const n = document.createElement('b'); n.textContent = pr.name + "'s profile";
        const when = document.createElement('span'); when.textContent = new Date(pr.at).toLocaleDateString();
        const lb = document.createElement('button'); lb.className = 'mcb'; lb.textContent = 'Load';
        lb.onclick = async () => { try { const { profile } = await papi('/api/arena/profile?name=' + encodeURIComponent(pr.name)); applyProfile(profile); } catch (e) { toast(e.message); } };
        r.append(n, when, lb); list.appendChild(r);
      }
    } catch (e) { list.textContent = 'Profiles need the online site: ' + e.message; }
  }
  function keyLabel(code) {
    if (!code) return '—';
    if (code.startsWith('Mouse')) return ['Left click', 'Middle click', 'Right click', 'Mouse 4', 'Mouse 5'][+code.slice(5)] || code;
    return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Left', ' (L)').replace('Right', ' (R)');
  }
  function renderControls() {
    const box = $('menu-controls'); box.innerHTML = '';
    for (const act of Object.keys(DEFAULT_BINDS)) {
      const row = document.createElement('div'); row.className = 'set-row';
      const lab = document.createElement('label'); lab.textContent = BIND_NAMES[act];
      const btn = document.createElement('button'); btn.className = 'bind-btn' + (rebinding === act ? ' wait' : '');
      btn.textContent = rebinding === act ? 'Press a key…' : keyLabel(B[act]);
      btn.onclick = e => { e.stopPropagation(); if (performance.now() - rebindDone < 400) return; rebinding = act; renderControls(); };
      btn.onmousedown = e => { if (rebinding === act) { e.preventDefault(); finishRebind('Mouse' + e.button); } };
      row.append(lab, btn); box.appendChild(row);
    }
    const reset = document.createElement('button'); reset.className = 'mbtn small'; reset.style.marginTop = '10px'; reset.textContent = 'Reset controls';
    reset.onclick = () => { B = { ...DEFAULT_BINDS }; save('binds', B); renderControls(); };
    box.appendChild(reset);
  }
  let rebindDone = 0;
  function finishRebind(code) {
    const act = rebinding; rebinding = null; rebindDone = performance.now();
    for (const k of Object.keys(B)) if (B[k] === code && k !== act) B[k] = '';
    B[act] = code; save('binds', B); renderControls();
  }
  let sentArmor = null, sentDummies = null, sentMap = null;
  function applySettings() {
    if (!ex) return;
    applyWorldPalette();
    applyArmorAppearance();
    ex.set_option(1, S.ao ? 1 : 0); ex.set_option(2, S.particles ? 1 : 0); ex.set_option(5, S.render); ex.set_option(6, S.bob ? 1 : 0); ex.set_option(8, S.screenShake ? 1 : 0);
    if (sentArmor !== S.dummyArmor) { sentArmor = S.dummyArmor; ex.set_option(3, S.dummyArmor ? 1 : 0); }
    ex.set_option(4, S.dummyMoves ? 1 : 0);
    if (sentDummies !== S.dummies) { sentDummies = S.dummies; ex.set_option(9, S.dummies); }
    if (sentMap !== S.map && mode !== 4) { sentMap = S.map; ex.set_option(10, S.map); }
    if (master) master.gain.value = S.volume / 100 * 0.5;
    $('gl').style.filter = S.brightness !== 100 ? `brightness(${S.brightness / 100})` : '';
    resize();
  }

  // ---------------------------------------------------------------- inventory screen
  const slotEls = [];
  function makeSlot(i, ghost) {
    const d = document.createElement('div'); d.className = 'slot'; d.dataset.slot = i; if (ghost) { d.dataset.ghost = ghost; d.classList.add('ghost'); }
    d.addEventListener('mousedown', e => { e.preventDefault(); ex.inv_click(i, e.button === 2 ? 1 : 0, e.shiftKey ? 1 : 0); sfx('click'); });
    d.addEventListener('mouseenter', () => { hoverSlot = i; });
    d.addEventListener('mouseleave', () => { if (hoverSlot === i) hoverSlot = -1; $('tooltip').classList.add('hidden'); });
    slotEls[i] = d; return d;
  }
  function buildInventory() {
    const ghosts = ['Helmet', 'Chest', 'Legs', 'Boots'];
    for (let k = 0; k < 4; k++) $('inv-armor').appendChild(makeSlot(ARMOR + k, ghosts[k]));
    $('inv-offhand').appendChild(makeSlot(OFFHAND, 'Off'));
    for (let k = 0; k < 4; k++) $('inv-craft').appendChild(makeSlot(CRAFT + k));
    $('inv-result').appendChild(makeSlot(CRAFT + 4));
    for (let k = 9; k < 36; k++) $('inv-main').appendChild(makeSlot(k));
    for (let k = 0; k < 9; k++) $('inv-hot').appendChild(makeSlot(k));
    addEventListener('mousemove', e => { if (!invOpen) return; const c = $('cursor-item'); c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; const t = $('tooltip'); t.style.left = (e.clientX + 14) + 'px'; t.style.top = (e.clientY - 8) + 'px'; });
  }
  function openInventory() { invOpen = true; $('inv').classList.remove('hidden'); document.exitPointerLock(); }
  function closeInventory() { invOpen = false; ex.inv_close(); $('inv').classList.add('hidden'); $('tooltip').classList.add('hidden'); hoverSlot = -1; lock(); }
  let lastInvSig = [];
  function renderInventory(inv) {
    for (let i = 0; i <= SLOTS; i++) {
      const sig = inv[i * 2] + ':' + inv[i * 2 + 1];
      if (lastInvSig[i] === sig) continue;
      lastInvSig[i] = sig;
      const s = stackAt(inv, i);
      const el = i === SLOTS ? $('cursor-item') : slotEls[i];
      if (!el) continue;
      el.querySelectorAll('img,.cnt,.dur').forEach(n => n.remove());
      el.classList.toggle('glint', s.ench.some(x => x > 0));
      if (s.id && s.count) {
        if (i < SLOTS) el.classList.remove('ghost');
        const img = document.createElement('img'); img.src = icons[s.id]; el.appendChild(img);
        if (s.count > 1) { const c = document.createElement('span'); c.className = 'cnt'; c.textContent = s.count; el.appendChild(c); }
        const dmax = defs.items[s.id].dur;
        if (dmax && s.used > 0 && i < SLOTS) { const f = Math.max(0, 1 - s.used / dmax); const bar = document.createElement('div'); bar.className = 'dur'; const fill = document.createElement('i'); fill.style.width = (f * 100) + '%'; fill.style.background = `hsl(${f * 120},90%,45%)`; bar.appendChild(fill); el.appendChild(bar); }
      } else if (i < SLOTS && el.dataset.ghost) el.classList.add('ghost');
    }
    const t = $('tooltip');
    if (hoverSlot >= 0) {
      const s = stackAt(inv, hoverSlot); const cur = stackAt(inv, SLOTS);
      if (s.id && s.count && !cur.id) {
        const lines = [`<div>${itemName(s)}</div>`];
        for (const l of enchLines(s)) lines.push(`<div class="ench">${l}</div>`);
        const dmax = defs.items[s.id].dur; if (dmax) lines.push(`<div class="dur">Durability: ${dmax - s.used} / ${dmax}</div>`);
        t.innerHTML = lines.join(''); t.classList.remove('hidden');
      } else t.classList.add('hidden');
    }
  }

  // ---------------------------------------------------------------- chat, banner, floating numbers
  const chatLog = [];
  function toast(msg) { chatLog.push({ msg, t: performance.now() }); if (chatLog.length > 7) chatLog.shift(); renderChat(); }
  function renderChat() {
    const box = $('chat'); box.innerHTML = '';
    const now = performance.now();
    for (const c of chatLog) { const age = chatOpen ? 0 : (now - c.t) / 1000; if (age > 8) continue; const d = document.createElement('div'); d.textContent = c.msg; d.style.opacity = age > 6 ? String(Math.max(0, (8 - age) / 2)) : '1'; box.appendChild(d); }
  }
  setInterval(renderChat, 500);
  // chat in online matches: T opens the box, Enter sends, Esc closes. Text goes through the match's
  // WebSocket to the other player and anyone watching, and is only ever shown as plain text.
  let chatOpen = false, chatSentAt = 0;
  function openChat() {
    chatOpen = true; keys.clear();
    const inp = $('chat-input'); inp.value = ''; inp.classList.remove('hidden');
    document.exitPointerLock(); setTimeout(() => inp.focus(), 0); renderChat();
  }
  function closeChat() { chatOpen = false; const inp = $('chat-input'); inp.blur(); inp.classList.add('hidden'); renderChat(); if (!menuOpen) lock(); }
  $('chat-input').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.code === 'Escape') { e.preventDefault(); closeChat(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const text = $('chat-input').value.trim().slice(0, 100);
    if (text && net.ws && net.live && !net.hold && performance.now() - chatSentAt > 600) {
      chatSentAt = performance.now();
      net.ws.send(JSON.stringify({ t: 'chat', x: text }));
      toast('<You> ' + text);
    }
    closeChat();
  });
  const chatText = x => String(x == null ? '' : x).slice(0, 100);
  let bannerTimer = 0;
  function banner(big, small, ms = 1400, color = '#fff') { $('banner').classList.remove('hidden'); $('banner-big').textContent = big; $('banner-big').style.color = color; $('banner-small').textContent = small || ''; clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.add('hidden'), ms); }
  const floats = [];
  let totemFlashTime = 0, myDeathT = -1e9;

  // ---------------------------------------------------------------- sound (made in code, no files)
  let actx, master;
  function audio() { if (actx) return; try { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.gain.value = S.volume / 100 * 0.5; master.connect(actx.destination); } catch (e) {} }
  function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    if (!actx) return; const t = actx.currentTime + delay;
    const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  let noiseBuf;
  function noise(dur, vol = 0.3, freq = 1200, q = 0.8, delay = 0, sweep = 0) {
    if (!actx) return; const t = actx.currentTime + delay;
    if (!noiseBuf) { noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = actx.createBufferSource(); s.buffer = noiseBuf; const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t + dur); f.Q.value = q;
    const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  // breaking blocks: soft earth, hollow wood or sharp stone, louder when the block breaks
  function digSound(block, broke) {
    const soft = [1, 2, 6, 9, 11, 12].includes(block), wood = block === 5 || block === 7;
    const f = soft ? 500 : wood ? 750 : 1500, v = broke ? 0.45 : 0.18;
    noise(broke ? 0.22 : 0.08, v, f * (0.9 + Math.random() * 0.2), soft ? 0.8 : 2);
    if (wood) tone(broke ? 160 : 220, 0.07, 'triangle', v * 0.4, -40);
    if (broke && !soft) noise(0.15, 0.25, f * 2, 1.5, 0.03);
  }
  function sfx(n) {
    switch (n) {
      case 'hit': noise(0.09, 0.6, 1100, 1.2); noise(0.16, 0.4, 250, 0.8); tone(160, 0.12, 'square', 0.14, -90); break;
      case 'hurt': noise(0.15, 0.4, 600, 1); tone(220, 0.15, 'sawtooth', 0.12, -120); break;
      case 'crit': noise(0.1, 0.5, 2800, 2); noise(0.18, 0.35, 600, 1); tone(1100, 0.1, 'triangle', 0.18, 500); break;
      case 'block': noise(0.08, 0.6, 700, 3); tone(240, 0.12, 'square', 0.16, -80); tone(120, 0.15, 'sine', 0.3); break;
      case 'shieldoff': noise(0.25, 0.6, 500, 1); tone(300, 0.3, 'sawtooth', 0.15, -250); noise(0.1, 0.4, 2000, 2, 0.05); break;
      case 'load': noise(0.06, 0.3, 1600, 4); tone(500, 0.05, 'square', 0.08, 0, 0.0); noise(0.05, 0.35, 2600, 4, 0.12); break;
      case 'shoot': noise(0.12, 0.45, 2200, 1.5, 0, -1200); tone(180, 0.1, 'square', 0.1, -80); break;
      case 'arrow': noise(0.07, 0.5, 1300, 2); tone(90, 0.08, 'sine', 0.3); break;
      case 'place': noise(0.12, 0.3, 900, 1.5); break;
      case 'bucket': noise(0.4, 0.4, 1800, 0.8, 0, -1200); noise(0.25, 0.2, 4000, 1, 0.1); break;
      case 'smash': tone(70, 0.6, 'sine', 0.9, -45); tone(45, 0.5, 'sine', 0.6, -20); noise(0.5, 0.7, 300, 0.6, 0, -200); noise(0.2, 0.45, 1800, 1); noise(0.08, 0.6, 5000, 1); break;
      case 'burst': noise(0.6, 0.5, 400, 0.7, 0, 1800); tone(180, 0.4, 'sine', 0.2, 400); break;
      case 'wind': noise(0.45, 0.45, 500, 0.6, 0, 1500); break;
      case 'pearl': tone(500, 0.25, 'sine', 0.25, 700); tone(1200, 0.2, 'triangle', 0.1, -500, 0.05); break;
      case 'totem': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.5, 'triangle', 0.2, 0, i * 0.05)); noise(0.6, 0.3, 3000, 1.5, 0, 2000); tone(130, 0.4, 'sine', 0.35, 200); break;
      case 'eat': for (let i = 0; i < 3; i++) noise(0.06, 0.25, 1500, 2, i * 0.08); tone(300, 0.18, 'sine', 0.1, -100, 0.25); break;
      case 'splash': noise(0.35, 0.4, 3500, 1.2); tone(1400, 0.1, 'triangle', 0.1, 400); break;
      case 'level': [784, 988, 1175].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, 0, i * 0.08)); break;
      case 'xp': tone(1100 + Math.random() * 500, 0.12, 'sine', 0.12); break;
      case 'break': noise(0.3, 0.5, 2500, 1); tone(400, 0.2, 'square', 0.12, -300); break;
      case 'swing': noise(0.1, 0.12, 1400, 0.7, 0, 600); break;
      case 'throw': noise(0.12, 0.15, 1800, 0.8, 0, 900); break;
      case 'beep': tone(660, 0.15, 'square', 0.12); break;
      case 'go': tone(990, 0.35, 'square', 0.14); break;
      case 'fall': tone(90, 0.18, 'sine', 0.4, -30); noise(0.12, 0.3, 400, 1); break;
      case 'rocket': noise(0.6, 0.35, 900, 0.5, 0, -500); break;
      case 'equip': noise(0.15, 0.3, 2200, 3); tone(700, 0.08, 'square', 0.06); break;
      case 'click': if (S.menuVolume) tone(1200, 0.03, 'square', 0.05 * S.menuVolume / 50); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'square', 0.1, 0, i * 0.12)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'square', 0.1, 0, i * 0.15)); break;
    }
  }

  // ---------------------------------------------------------------- events from Rust
  const who = i => i === 0 ? 'You' : mode === 4 ? (net.opp || 'Opponent') : mode === 7 ? (net.names[i - 1] || 'Player') : mode === 5 && i === 1 ? 'Your ally' : mode === 6 ? 'Bot ' + i : (mode === 0 ? 'Dummy' : 'Bot');
  const evlog = [];
  function handleEvents() {
    const n = ex.events_len(); if (!n) return;
    const e = f32(ex.events_ptr(), n).slice();
    for (let k = 0; k < e.length; k += 6) { evlog.push(Array.from(e.slice(k, k + 6), v => +v.toFixed(2))); if (evlog.length > 80) evlog.shift(); }
    for (let k = 0; k < e.length; k += 6) {
      const kind = e[k], x = e[k + 1], y = e[k + 2], z = e[k + 3], a = e[k + 4], b = e[k + 5];
      switch (kind) {
        case 1: sfx(b === 0 ? 'hurt' : 'hit'); if (b !== 0 && a > 0) floats.push({ x, y, z, text: a.toFixed(1), t: performance.now(), col: '#ffdf6b' }); break;
        case 2: sfx('smash'); toast(`SMASH! ${a.toFixed(1)} damage from ${b.toFixed(1)} blocks`); break;
        case 3: sfx('crit'); break;
        case 4: sfx('totem'); toast(`${who(b)} popped a totem!`); if (b === 0) { totemFlashTime = performance.now(); banner('TOTEM POPPED', 'Swap a new one into your off hand', 1200, '#ffd75a'); } break;
        case 5: sfx('pearl'); break;
        case 6: sfx('wind'); break;
        case 7: sfx('eat'); break;
        case 8: sfx('splash'); break;
        case 9: if (a === 1) toast(`${who(b)} fell into the void`); if (b === 0) myDeathT = performance.now(); else if (mode >= 5) toast(`${who(b)} is out`); break;
        case 10: if (b === 0) sfx('level'); break;
        case 11: sfx('break'); toast(`${b === 0 ? 'Your' : who(b) + "'s"} ${defs.items[a] ? defs.items[a].name : 'item'} broke!`); break;
        case 12: sfx('swing'); break;
        case 13: sfx(a === 20 ? 'shoot' : 'throw'); break;
        case 14: if (a > 0) { banner(String(a), 'Get ready', 900); sfx('beep'); } else { banner('FIGHT!', '', 700, '#b9f27c'); sfx('go'); } break;
        case 15: {
          if (mode === 7) { banner(`${net.names[a] || 'Player'} wins the round`, 'Click to switch who you follow', 2600, '#b9f27c'); sfx('win'); break; }
          const won = a === 0; sfx(won ? 'win' : 'lose');
          if (ranked && (mode === 1 || mode === 4)) rate(won, mode === 4 ? net.oppRating : BOT_RATING);
          if (!won && (mode === 1 || mode === 2 || mode === 5 || mode === 6) && performance.now() - myDeathT < 1500 && startKillcam()) { banner('YOU LOSE', '', 1200, '#ff7b7b'); break; }
          banner(won ? 'YOU WIN' : 'YOU LOSE', 'Next round in 3 seconds · P to watch the replay', 2600, won ? '#b9f27c' : '#ff7b7b');
          roundOver(won); break;
        }
        case 16: sfx('fall'); break;
        case 17: sfx('xp'); break;
        case 18: sfx('burst'); break;
        case 19: sfx('rocket'); break;
        case 21: sfx('equip'); break;
        case 22: toast('Dummy reset. Keep hitting!'); break;
        case 24: sfx('block'); break;
        case 25: sfx('shieldoff'); if (b === 0) toast('An axe knocked your shield down!'); break;
        case 26: sfx('load'); break;
        case 27: sfx(a === 14 ? 'bucket' : 'place'); break;
        case 29: digSound(a, b === 1); break;
        case 28: sfx('arrow'); if (a > 0) floats.push({ x, y, z, text: a.toFixed(0), t: performance.now(), col: '#ffdf6b' }); break;
      }
    }
  }

  // ---------------------------------------------------------------- HUD (2D canvas)
  const hud = $('hud').getContext('2d');
  const HEART = ['..XX.XX..', '.XxxXxxX.', 'XxwxxxxxX', 'XxxxxxxxX', 'XxxxxxxxX', '.XxxxxxX.', '..XxxxX..', '...XxX...', '....X....'];
  const FOOD = ['.....XXX.', '....XxxwX', '...XxxxxX', '...XxxxxX', '..XXxxxX.', '.XwXXXX..', 'XwX......', '.XX......', '.........'];
  const SHIELD = ['XXXXXXXXX', 'XwxxxxxxX', 'XxxxxxxxX', 'XxxxxxxxX', '.XxxxxxX.', '.XxxxxxX.', '..XxxxX..', '...XxX...', '....X....'];
  function pix(map, x, y, s, fill, part, outline = '#1a0c10', hi = 'rgba(255,255,255,.75)') {
    const kind = map === HEART ? (fill === '#f3c82f' ? 'heart_gold' : 'heart') : map === FOOD ? 'food' : map === SHIELD ? 'armor' : '';
    if (kind) {
      const name = kind + (part >= 1 ? (kind === 'heart_gold' ? '' : '_full') : part > 0 ? '_half' : '');
      const empty = hudArt[(kind === 'heart_gold' ? 'heart' : kind) + '_empty'];
      const sprite = hudArt[name];
      if (empty && (part === 0 || sprite)) {
        hud.imageSmoothingEnabled = false;
        hud.drawImage(empty, x, y, 9 * s, 9 * s);
        if (part > 0) hud.drawImage(sprite, x, y, 9 * s, 9 * s);
        return;
      }
    }

    for (let r = 0; r < map.length; r++) for (let c = 0; c < map[r].length; c++) {
      const ch = map[r][c]; if (ch === '.') continue;
      let col = ch === 'X' ? outline : ch === 'w' ? hi : fill;
      if (ch !== 'X' && c >= part * 9) col = 'rgba(30,20,25,.85)';
      hud.fillStyle = col; hud.fillRect(x + c * s, y + r * s, s, s);
    }
  }
  function project(m, x, y, z) {
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return null;
    return [(cx / cw * 0.5 + 0.5) * hud.canvas.width, (1 - (cy / cw * 0.5 + 0.5)) * hud.canvas.height, cw];
  }
  // effect icons (8x8, drawn here): sword, arrow, heart with a plus, golden heart
  const FX_ICONS = {
    strength: ['......XX', '.....XwX', '....XxX.', 'X..XxX..', '.XXxX...', '..XX....', '.XxXX...', 'XX..X...'],
    speed: ['...XX...', '..XwwX..', '.XxxxxX.', 'XXXxxXXX', '..XxxX..', '..XxxX..', '..XxxX..', '..XXXX..'],
    regen: ['.XX..XX.', 'XxwXXxxX', 'XxxxxxxX', 'XxxwwxxX', '.XxwwxX.', '..XxxX..', '...XX...', '........'],
    absorb: ['.XX..XX.', 'XwxXXxxX', 'XxxxxxxX', 'XxxxxxxX', '.XxxxxX.', '..XxxX..', '...XX...', '........'],
  };
  let lastFx = [];
  const fmtShort = t => { const s = Math.ceil(t / 20); return s >= 60 ? Math.floor(s / 60) + 'm' : s + 's'; };
  const fmtTime = t => { const s = Math.ceil(t / 20); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  let fpsShow = 0, fpsFrames = 0, fpsT = 0, vignette = null;
  let lastH = null;
  function drawHud(h, inv, mats) {
    lastH = h;
    const W = hud.canvas.width, H = hud.canvas.height;
    hud.clearRect(0, 0, W, H);
    if (replayOn) return;
    if (kc) { hud.textAlign = 'center'; hud.font = 'bold 22px ui-monospace, monospace'; hud.fillStyle = 'rgba(0,0,0,.5)'; hud.fillRect(W / 2 - 170, 14, 340, 56); hud.fillStyle = '#ff7b7b'; hud.fillText('KILL CAM', W / 2, 38); hud.font = '14px ui-monospace, monospace'; hud.fillStyle = '#fff'; hud.fillText(`How ${who(h[76] | 0)} got you`, W / 2, 60); return; }
    hud.imageSmoothingEnabled = true; hud.imageSmoothingQuality = "high";
    if (S.vignette) {
      if (!vignette || vignette.w !== W || vignette.h !== H) {
        const g = hud.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.32)');
        vignette = { w: W, h: H, g };
      }
      hud.fillStyle = vignette.g; hud.fillRect(0, 0, W, H);
    }
    const gs = S.gui || Math.max(1, Math.min(4, Math.floor(Math.min(W / 320, H / 240))));
    const health = h[0], absorb = h[1], armor = h[2], level = h[3], xpProg = h[4], sel = h[5], charge = h[6], pearlCd = h[7], windCd = h[8], useProg = h[9], fall = h[10];
    const state = h[12], mode = h[17], alive = h[26], hurt = h[25];
    // totem pop screen overlay
    const flashElapsed = (performance.now() - totemFlashTime) / 1000;
    if (flashElapsed < 1.5) {
      hud.save();
      if (flashElapsed < 0.12) {
        hud.fillStyle = `rgba(255, 215, 90, ${0.55 * (1 - flashElapsed / 0.12)})`;
        hud.fillRect(0, 0, W, H);
      } else {
        const t = (flashElapsed - 0.12) / 1.38;
        const a = 0.35 * (1 - t) * (1 - t);
        hud.fillStyle = `rgba(255, 215, 90, ${a})`;
        hud.fillRect(0, 0, W, H);
        const r = Math.max(W, H) * 0.7 * t;
        const ra = 0.4 * (1 - t);
        hud.strokeStyle = `rgba(100, 220, 100, ${ra})`;
        hud.lineWidth = 6 * gs * (1 - t);
        hud.beginPath(); hud.arc(W / 2, H / 2, r, 0, Math.PI * 2); hud.stroke();
        if (t < 0.6) {
          const r2 = Math.max(W, H) * 0.5 * t * 1.3;
          hud.strokeStyle = `rgba(255, 230, 120, ${0.3 * (1 - t / 0.6)})`;
          hud.lineWidth = 3 * gs * (1 - t / 0.6);
          hud.beginPath(); hud.arc(W / 2, H / 2, r2, 0, Math.PI * 2); hud.stroke();
        }
      }
      if (flashElapsed < 0.9 && sheetCanvas) {
        const t = flashElapsed / 0.9;
        const sz = 48 * gs * (0.3 + t * 0.7);
        hud.globalAlpha = (1 - t * t) * 0.9;
        drawIcon(hud, 11, W / 2 - sz / 2, H / 2 - sz / 2 - t * 50 * gs, sz);
        hud.globalAlpha = 1;
      }
      hud.restore();
    }
    // labels over other players and floating damage numbers
    hud.textAlign = 'center';
    const ln = ex.labels_len();
    if (ln) {
      const L = f32(ex.labels_ptr(), ln);
      for (let k = 0; k < ln; k += 10) {
        const p = project(mats, L[k], L[k + 1], L[k + 2]); if (!p) continue;
        const fs = 6 * gs + 6; // one fixed size, near or far
        hud.font = `bold ${fs}px ui-monospace, monospace`;
        const name = L[k + 6] ? 'Dummy' : mode === 4 ? (net.opp || 'Opponent') : mode === 7 ? (net.names[L[k + 9] - 1] || 'Player') : mode === 5 && L[k + 8] === 0 ? 'Ally · ' + ['Easy', 'Normal', 'Hard'][h[43]] : mode === 6 ? 'Bot ' + (L[k + 9] | 0) : 'Bot · ' + ['Easy', 'Normal', 'Hard'][h[43]];
        const hp = `${(L[k + 3] / 2).toFixed(1)}❤${L[k + 4] > 0 ? ' +' + (L[k + 4] / 2).toFixed(0) : ''}${L[k + 6] ? '' : '  totems ' + (L[k + 7] | 0)}`;
        const w = Math.max(hud.measureText(name).width, hud.measureText(hp).width) + 12;
        hud.fillStyle = 'rgba(0,0,0,.4)'; hud.fillRect(p[0] - w / 2, p[1] - fs * 2.4, w, fs * 2.3);
        hud.fillStyle = '#fff'; hud.fillText(name, p[0], p[1] - fs * 1.35);
        hud.fillStyle = L[k + 3] > 10 ? '#7dff8a' : L[k + 3] > 5 ? '#ffd75a' : '#ff6b6b'; hud.fillText(hp, p[0], p[1] - fs * 0.3);
      }
    }
    const now = performance.now();
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; const age = (now - f.t) / 1000; if (age > 1.1) { floats.splice(i, 1); continue; }
      const p = project(mats, f.x, f.y + age * 0.8, f.z); if (!p) continue;
      hud.font = `bold ${10 * gs}px ui-monospace, monospace`; hud.globalAlpha = Math.min(1, (1.1 - age) * 2);
      hud.fillStyle = '#000'; hud.fillText(f.text, p[0] + gs, p[1] + gs); hud.fillStyle = f.col; hud.fillText(f.text, p[0], p[1]); hud.globalAlpha = 1;
    }
    if (!alive) return;
    // crosshair and attack indicator
    const cx = W / 2, cy = H / 2;
    hud.fillStyle = h[35] ? 'rgba(255,120,120,.95)' : 'rgba(255,255,255,.85)';
    hud.fillRect(cx - 7 * gs / 1.5, cy - gs / 2, 14 * gs / 1.5, gs); hud.fillRect(cx - gs / 2, cy - 7 * gs / 1.5, gs, 14 * gs / 1.5);
    if (charge < 1) { hud.fillStyle = 'rgba(0,0,0,.5)'; hud.fillRect(cx - 8 * gs, cy + 9 * gs, 16 * gs, 2 * gs); hud.fillStyle = '#fff'; hud.fillRect(cx - 8 * gs, cy + 9 * gs, 16 * gs * charge, 2 * gs); }
    // smash meter when holding a mace in the air
    const held = stackAt(inv, sel | 0);
    if (held.id === 1 && fall > 1.5) {
      const bonus = (fall <= 3 ? 4 * fall : fall <= 8 ? 12 + 2 * (fall - 3) : 22 + (fall - 8)) + 0.5 * held.ench[1] * fall;
      hud.font = `bold ${8 * gs}px ui-monospace, monospace`; hud.fillStyle = '#000'; hud.fillText(`SMASH +${bonus.toFixed(0)}`, cx + gs, cy + 22 * gs + gs); hud.fillStyle = '#ffd75a'; hud.fillText(`SMASH +${bonus.toFixed(0)}`, cx, cy + 22 * gs);
    }
    if (useProg > 0) { hud.fillStyle = 'rgba(0,0,0,.5)'; hud.fillRect(cx - 12 * gs, cy + 14 * gs, 24 * gs, 2 * gs); hud.fillStyle = '#ffd75a'; hud.fillRect(cx - 12 * gs, cy + 14 * gs, 24 * gs * useProg, 2 * gs); }
    // hotbar
    const slot = 20 * gs, hbW = slot * 9, hx = (W - hbW) / 2, hy = H - slot - 2 * gs;
    hud.fillStyle = 'rgba(20,20,20,.30)'; hud.fillRect(hx - gs, hy - gs, hbW + 2 * gs, slot + 2 * gs);
    for (let k = 0; k < 9; k++) {
      const x = hx + k * slot;
      hud.fillStyle = 'rgba(55,55,55,.35)'; hud.fillRect(x, hy, slot, slot);
      hud.fillStyle = 'rgba(190,190,190,.65)'; hud.fillRect(x, hy, slot, gs); hud.fillRect(x, hy, gs, slot);
      hud.fillStyle = 'rgba(30,30,30,.65)'; hud.fillRect(x, hy + slot - gs, slot, gs); hud.fillRect(x + slot - gs, hy, gs, slot);

      drawStack(stackAt(inv, k), x + 2 * gs, hy + 2 * gs, 16 * gs, gs, k === (sel | 0) ? 0 : -1, pearlCd, windCd);
    }
    hud.strokeStyle = '#fff'; hud.lineWidth = 2 * gs; hud.strokeRect(hx + (sel | 0) * slot - gs, hy - gs, slot + 2 * gs, slot + 2 * gs);
    // off hand
    const off = stackAt(inv, OFFHAND);
    hud.fillStyle = 'rgba(0,0,0,.45)'; hud.fillRect(hx - slot - 8 * gs, hy - gs, slot + 2 * gs, slot + 2 * gs);
    if (off.id) drawStack(off, hx - slot - 6 * gs, hy + gs, 16 * gs, gs, -1, pearlCd, windCd);
    // xp bar
    const xy = hy - 7 * gs;
    hud.fillStyle = 'rgba(0,0,0,.6)'; hud.fillRect(hx, xy, hbW, 4 * gs); hud.fillStyle = '#7ddf3c'; hud.fillRect(hx, xy, hbW * Math.min(1, xpProg), 4 * gs);
    if (hudArt.xp_back && hudArt.xp_fill) {
      hud.imageSmoothingEnabled = false;
      hud.drawImage(hudArt.xp_back, hx, xy, hbW, 4 * gs);
      hud.save(); hud.beginPath(); hud.rect(hx, xy, hbW * Math.min(1, xpProg), 4 * gs); hud.clip();
      hud.drawImage(hudArt.xp_fill, hx, xy, hbW, 4 * gs); hud.restore();
    }
    if (level > 0) { hud.font = `bold ${8 * gs}px ui-monospace, monospace`; hud.fillStyle = '#000'; hud.fillText(level, W / 2 + gs, xy - gs); hud.fillStyle = '#9dff5a'; hud.fillText(level, W / 2, xy - 2 * gs); }
    // hunger on the right (drumsticks fill from the right), saturation as a gold rim, exhaustion as a faint bar
    const food = h[50], sat = h[51], exh = h[52], frow = xy - 11 * gs;
    hud.fillStyle = 'rgba(255,255,255,.18)'; hud.fillRect(hx + hbW - 80 * gs * Math.min(1, exh / 4), frow + 9 * gs, 80 * gs * Math.min(1, exh / 4), gs);
    for (let k = 0; k < 10; k++) {
      const v = food - k * 2, sv = sat - k * 2;
      const shakeF = food <= 0 && Math.floor(now / 50) % 3 === 0 ? gs : 0;
      pix(FOOD, hx + hbW - (k + 1) * 8 * gs, frow + shakeF, gs, '#c57a3c', v >= 2 ? 1 : v >= 1 ? 0.5 : 0, sv >= 1 ? '#ffd23a' : '#1a0c10');
    }
    // hearts and absorption on the left, armour above them
    const hs = gs, hrow = frow, shake = health <= 4 ? 1 : 0;
    const regen = h[22] > 0;
    for (let k = 0; k < 10; k++) {
      const v = health - k * 2; const part = v >= 2 ? 1 : v >= 1 ? 0.5 : 0;
      const bob = (regen && Math.floor(now / 60) % 10 === k) ? -2 * gs : (shake ? (Math.random() * 2 - 1) * gs : 0);
      pix(HEART, hx + k * 8 * hs, hrow + bob, hs, '#e8262e', part, hurt > 0 && Math.floor(now / 80) % 2 ? '#fff' : '#1a0c10');
    }
    for (let k = 0; k < Math.ceil(absorb / 2) && k < 10; k++) { const v = absorb - k * 2; pix(HEART, hx + k * 8 * hs, hrow - 10 * gs, hs, '#f3c82f', v >= 2 ? 1 : 0.5); }
    const arow = hrow - (absorb > 0 ? 20 : 10) * gs;
    if (armor > 0) for (let k = 0; k < 10; k++) { const v = armor - k * 2; pix(SHIELD, hx + k * 8 * hs, arow, hs, '#c6c3d6', v >= 2 ? 1 : v >= 1 ? 0.5 : 0, '#26222e'); }
    // effects
    const fx = [];
    if (h[18] > 0) fx.push(['Strength ' + ROMAN[h[18]], h[19], '#ff6b6b', FX_ICONS.strength]);
    if (h[20] > 0) fx.push(['Speed ' + ROMAN[h[20]], h[21], '#7cc8ff', FX_ICONS.speed]);
    if (h[22] > 0) fx.push(['Regeneration ' + ROMAN[h[22]], h[23], '#ff9ce6', FX_ICONS.regen]);
    if (h[24] > 0) fx.push(['Absorption', h[24], '#ffd75a', FX_ICONS.absorb]);
    hud.textAlign = 'center';
    fx.forEach(([n, t, c, icon], i) => {
      const bx = W - (i + 1) * 26 * gs, by = 3 * gs, sz = 24 * gs;
      hud.fillStyle = '#2b2b2b'; hud.fillRect(bx, by, sz, sz); hud.strokeStyle = t < 200 && Math.floor(now / 250) % 2 ? '#fff' : '#5ac8d8'; hud.lineWidth = gs; hud.strokeRect(bx + gs / 2, by + gs / 2, sz - gs, sz - gs);
      pix(icon, bx + 3 * gs, by + 2 * gs, 2 * gs, c, 1, '#111', 'rgba(255,255,255,.8)');
      hud.font = `${6 * gs}px ui-monospace, monospace`; hud.fillStyle = '#000'; hud.fillText(fmtShort(t), bx + sz / 2 + gs / 2, by + sz - gs / 2); hud.fillStyle = '#ddd'; hud.fillText(fmtShort(t), bx + sz / 2, by + sz - gs);
    });
    lastFx = fx;
    // score / round
    hud.textAlign = 'center';
    if (mode === 1 || mode === 2 || mode === 4) {
      hud.font = `bold ${8 * gs}px ui-monospace, monospace`;
      const txt = `You ${h[14]} – ${h[15]} ${mode === 4 ? (net.opp || 'Opponent') : 'Bot'}`;
      const w = hud.measureText(txt).width + 16 * gs; hud.fillStyle = 'rgba(0,0,0,.45)'; hud.fillRect(W / 2 - w / 2, 4 * gs, w, 12 * gs);
      hud.fillStyle = '#fff'; hud.fillText(txt, W / 2, 13 * gs);
      hud.font = `${6 * gs}px ui-monospace, monospace`; hud.fillStyle = '#ddd';
      hud.fillText((mode === 4 ? `Your totems: ${h[31] | 0}   Their pops: ${h[29] | 0}` : `Your totems: ${h[31] | 0}   Bot totems: ${h[41] | 0}`) + (ranked ? `   ·   Rating ${rating}` : ''), W / 2, 24 * gs);
    } else if (mode >= 5) {
      hud.font = `bold ${8 * gs}px ui-monospace, monospace`;
      const n0 = net.names[0] || 'Player 1', n1 = net.names[1] || 'Player 2';
      const txt = mode === 5 ? `Your team ${h[14]} – ${h[15]} Bots` : mode === 6 ? `Free-for-all · wins ${h[14]} · bots won ${h[15]}` : `${n0} ${h[14]} – ${h[15]} ${n1}`;
      const sub = mode === 5 ? `Enemies left ${h[67] | 0} · your team alive ${h[68] | 0}` : mode === 6 ? `Bots left ${h[67] | 0}` : `${n0} ${(h[70] / 2).toFixed(1)}❤ (${h[72] | 0} pops)   ${n1} ${(h[73] / 2).toFixed(1)}❤ (${h[75] | 0} pops) · watching ${h[69] === 2 ? n1 : n0}`;
      const w = hud.measureText(txt).width + 16 * gs; hud.fillStyle = 'rgba(0,0,0,.45)'; hud.fillRect(W / 2 - w / 2, 4 * gs, w, 12 * gs);
      hud.fillStyle = '#fff'; hud.fillText(txt, W / 2, 13 * gs);
      hud.font = `${6 * gs}px ui-monospace, monospace`; hud.fillStyle = '#ddd'; hud.fillText(sub, W / 2, 24 * gs);
    } else if (mode === 0) {
      hud.font = `${6 * gs}px ui-monospace, monospace`; hud.fillStyle = 'rgba(0,0,0,.45)'; const t = `Practice dummy · total damage ${h[36].toFixed(1)} · R refills your kit`; const w = hud.measureText(t).width + 12 * gs; hud.fillRect(W / 2 - w / 2, 4 * gs, w, 10 * gs); hud.fillStyle = '#fff'; hud.fillText(t, W / 2, 11 * gs);
    }
    if (h[66] || h[65] > 0 || h[64]) { // shield and crossbow state under the crosshair
      hud.textAlign = 'center'; hud.font = `${5 * gs}px ui-monospace, monospace`;
      hud.fillStyle = h[65] > 0 ? '#ff9b9b' : '#e8e8e8';
      hud.fillText([h[66] ? 'Blocking' : '', h[65] > 0 ? `Shield down ${(h[65] / 20).toFixed(1)}s` : '', h[64] ? 'Crossbow loaded' : ''].filter(Boolean).join(' · '), W / 2, H / 2 + 16 * gs);
    }
    if (S.fps) { hud.textAlign = 'left'; hud.font = `${6 * gs}px ui-monospace, monospace`; hud.fillStyle = '#fff'; hud.fillText(`${fpsShow} fps · speed ${h[34].toFixed(1)} b/s · fall ${fall.toFixed(1)}`, 6 * gs, 10 * gs); }
  }
  let glintPhase = 0;
  function drawStack(s, x, y, size, gs, selIdx, pearlCd, windCd) {
    if (!s.id || !s.count) return;
    drawIcon(hud, s.id, x, y, size);
    if (s.ench.some(v => v > 0)) {
      hud.save(); hud.globalCompositeOperation = 'lighter';
      const t = (glintPhase % 3000) / 3000;
      const off = (t * 2.5 - 0.75) * size;
      const grad = hud.createLinearGradient(x + off, y + off, x + off + size * 0.5, y + off + size * 0.5);
      grad.addColorStop(0, 'rgba(197,140,255,0)'); grad.addColorStop(0.4, 'rgba(197,140,255,0.18)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.14)'); grad.addColorStop(0.6, 'rgba(197,140,255,0.18)'); grad.addColorStop(1, 'rgba(197,140,255,0)');
      hud.fillStyle = grad; hud.fillRect(x, y, size, size);
      hud.restore();
    }
    const cd = s.id === 9 ? pearlCd : s.id === 10 ? windCd : 0;
    if (cd > 0) { hud.fillStyle = 'rgba(255,255,255,.45)'; hud.fillRect(x, y + size * (1 - cd), size, size * cd); }
    const dmax = defs.items[s.id].dur;
    if (dmax && s.used > 0) { const f = Math.max(0, 1 - s.used / dmax); hud.fillStyle = '#000'; hud.fillRect(x + gs, y + size - 2 * gs, size - 2 * gs, 2 * gs); hud.fillStyle = `hsl(${f * 120},90%,45%)`; hud.fillRect(x + gs, y + size - 2 * gs, (size - 2 * gs) * f, gs); }
    if (s.count > 1) { hud.textAlign = 'right'; hud.font = `bold ${7 * gs}px ui-monospace, monospace`; hud.fillStyle = '#3f3f3f'; hud.fillText(s.count, x + size + gs * 1.5, y + size + gs * 1.5); hud.fillStyle = '#fff'; hud.fillText(s.count, x + size + gs / 2, y + size + gs / 2); hud.textAlign = 'center'; }
  }

  // ---------------------------------------------------------------- effects list in the inventory
  function iconCanvas(map, color) {
    const c = document.createElement('canvas'); c.width = 8; c.height = 8; const x = c.getContext('2d');
    map.forEach((row, r) => [...row].forEach((ch, k) => { if (ch === '.') return; x.fillStyle = ch === 'X' ? '#111' : ch === 'w' ? '#fff' : color; x.fillRect(k, r, 1, 1); }));
    return c;
  }
  let fxSig = '';
  function renderEffects() {
    const sig = lastFx.map(f => f[0] + fmtTime(f[1])).join('|'); if (sig === fxSig) return; fxSig = sig;
    const box = $('inv-effects'); box.innerHTML = '';
    for (const [n, t, c, icon] of lastFx) {
      const row = document.createElement('div'); row.className = 'fx-row';
      const txt = document.createElement('div'); txt.innerHTML = `<b></b><i></i>`; txt.firstChild.textContent = n; txt.lastChild.textContent = fmtTime(t);
      row.append(iconCanvas(icon, c), txt); box.appendChild(row);
    }
  }

  // ---------------------------------------------------------------- round stats and leaderboards
  let statsTimer = 0;
  function roundOver(won) {
    const h = lastH; if (!h) return;
    const rows = [['Hits landed', h[53]], ['Critical hits', h[54]], ['Smashes', h[55]], ['Best smash', h[56].toFixed(1)], ['Highest smash fall', h[57].toFixed(1) + ' blocks'], ['Damage dealt', h[36].toFixed(1)], ['Damage taken', h[58].toFixed(1)], ['Totems you popped', h[29] | 0], ['Fight time', (h[59] / 20).toFixed(1) + 's']];
    $('stats').innerHTML = `<div class="st-h">Round stats · P to watch the replay</div><table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`;
    $('stats').classList.remove('hidden'); clearTimeout(statsTimer); statsTimer = setTimeout(() => $('stats').classList.add('hidden'), 3400);
    if (won && (mode === 1 || mode === 2) && h[43] === 2) submitScore('arenafast', Math.max(3, Math.round(h[59] / 20)));
  }
  let bestSmash = +(localStorage.getItem(STORE + 'bestSmash') || 0), smashSent = 0;
  function trackBest() {
    // best smash counts only against a fighting bot or a real player (dummies can't fight back)
    if (!lastH || !(mode === 1 || mode === 2 || mode === 4)) return;
    const v = Math.round(lastH[56]);
    if (v > bestSmash && performance.now() - smashSent > 3000) { bestSmash = v; smashSent = performance.now(); try { localStorage.setItem(STORE + 'bestSmash', v); } catch (e) {} toast(`New best smash: ${v}!`); submitScore('arenasmash', Math.min(400, v)); }
  }
  function submitScore(board, value) { if (authTok()) papi('/api/score', { method: 'POST', body: { board, value } }).catch(() => {}); }
  async function leaderboardHtml(board, title, unit) {
    try {
      const j = await papi('/api/leaderboard?board=' + board);
      const rows = j.top.slice(0, 10).map(r => `<div class="prof-row"><b></b><span>${r.value}${unit}</span></div>`);
      const box = document.createElement('div'); box.innerHTML = `<div class="mc-head">${title}</div>` + (rows.join('') || '<div class="prof-note">No scores yet.</div>');
      j.top.slice(0, 10).forEach((r, k) => { box.querySelectorAll('b')[k].textContent = `#${r.rank} ${r.name}`; });
      return box;
    } catch (e) { const d = document.createElement('div'); d.className = 'prof-note'; d.textContent = title + ': needs the online site.'; return d; }
  }

  // ---------------------------------------------------------------- replay of the last 10 seconds
  let replayOn = false, rpPos = 0, rpN = 0, rpPlay = true, rpSpeed = 1, rpFromMenu = false, orbit = [0.6, 0.35, 6], dragging = null;
  function startReplay() {
    if (mode === 4 || mode === 7) { toast('No replays in online matches (the fight keeps going)'); return; }
    if (kc) return;
    rpN = ex.replay_start(); if (!rpN) { toast('Nothing to replay yet'); return; }
    replayOn = true; rpPos = 0; rpPlay = true; rpFromMenu = menuOpen;
    $('menu').classList.add('hidden'); menuOpen = false; $('stats').classList.add('hidden');
    $('rp-seek').max = rpN - 1; $('replay').classList.remove('hidden'); $('click-hint').classList.add('hidden');
    orbit = [lastH ? lastH[48] + 2.4 : 0.6, 0.35, 6]; ex.replay_orbit(...orbit);
    document.exitPointerLock();
  }
  function stopReplay() { replayOn = false; ex.replay_stop(); $('replay').classList.add('hidden'); if (rpFromMenu) showMenu('main'); }
  function replayTick(dt) {
    if (rpPlay) { rpPos += dt / 50 * rpSpeed; if (rpPos >= rpN - 1) { rpPos = rpN - 1; rpPlay = false; $('rp-play').textContent = 'Play'; } }
    ex.replay_seek(rpPos | 0); $('rp-seek').value = rpPos | 0; $('rp-time').textContent = ((rpPos - rpN) / 20).toFixed(1) + 's';
  }
  $('rp-play').onclick = () => { if (rpPos >= rpN - 1) rpPos = 0; rpPlay = !rpPlay; $('rp-play').textContent = rpPlay ? 'Pause' : 'Play'; };
  $('rp-seek').oninput = () => { rpPos = +$('rp-seek').value; rpPlay = false; $('rp-play').textContent = 'Play'; };
  $('rp-speed').onclick = () => { rpSpeed = rpSpeed === 1 ? 0.25 : rpSpeed === 0.25 ? 0.5 : 1; $('rp-speed').textContent = rpSpeed + 'x'; };
  $('rp-exit').onclick = stopReplay;
  $('gl').addEventListener('mousedown', e => { if (replayOn) dragging = [e.clientX, e.clientY]; });
  addEventListener('mouseup', () => { dragging = null; });
  addEventListener('mousemove', e => { if (!replayOn || !dragging) return; orbit[0] -= (e.clientX - dragging[0]) * 0.01; orbit[1] = Math.max(-1.3, Math.min(1.3, orbit[1] + (e.clientY - dragging[1]) * 0.01)); dragging = [e.clientX, e.clientY]; ex.replay_orbit(...orbit); });
  addEventListener('wheel', e => { if (replayOn) { orbit[2] = Math.max(2, Math.min(20, orbit[2] * (e.deltaY > 0 ? 1.1 : 0.9))); ex.replay_orbit(...orbit); } }, { passive: true });

  // ---------------------------------------------------------------- ranked: an Elo rating that moves after every ranked round
  // shortcut: the rating is worked out in the browser and trusted like the other arena scores; move it to the server if cheating shows up
  const BOT_RATING = 1000;
  let ranked = false, rating = +(localStorage.getItem(STORE + 'rating') || 1000);
  function rate(won, opp) {
    const expect = 1 / (1 + Math.pow(10, (opp - rating) / 400));
    const d = Math.round(24 * ((won ? 1 : 0) - expect));
    rating = Math.max(0, Math.min(4000, rating + d));
    try { localStorage.setItem(STORE + 'rating', rating); } catch (e) {}
    toast(`Rating ${rating} (${d >= 0 ? '+' : ''}${d})`);
    submitScore('arenarank', rating);
  }

  // ---------------------------------------------------------------- kill cam: the last 3 seconds through your killer's eyes
  let kc = null; // { pos, end, name }
  function startKillcam() {
    const from = ex.killcam_start(60); if (from < 0) return false;
    kc = { pos: from, end: from + 60 };
    return true;
  }
  function killcamTick(dt) {
    kc.pos += dt / 50; ex.replay_seek(kc.pos | 0);
    if (kc.pos >= kc.end - 1) { kc = null; ex.replay_stop(); roundOver(false); }
  }

  // ---------------------------------------------------------------- online 1v1 (WebSocket to the site's server, which passes messages on)
  const net = { ws: null, opp: '', live: false, lastSend: 0, watch: false, names: [], code: '', token: '', hold: false, since: 0, retry: 0, no: '' };
  function netStatus(t) { $('on-status').textContent = t; }
  function netClose() { clearTimeout(net.retry); netHold(''); if (net.ws) { const w = net.ws; net.ws = null; try { w.close(); } catch (e) {} } net.live = false; net.opp = net.code = net.token = ''; net.watch = false; }
  // the server is away (an update takes a few seconds): the fight stands still until both of you are back
  function netHold(why) { if (net.hold && !why) $('banner').classList.add('hidden'); net.hold = !!why; document.body.classList.toggle('reconnecting', net.hold); if (why) banner(why, 'The fight goes on in a moment', 60000); }
  function netEnd(why) { const live = net.live; netClose(); if (live) { toast(why); mode = 0; ex.start(0, S.difficulty); showMenu('main'); } }
  function netConnect(code, watch, back) {
    if (!back) { netClose(); net.watch = !!watch; } net.no = '';
    const name = $('on-name').value.trim() || 'Player';
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/arena/ws?name=' + encodeURIComponent(name) + '&code=' + encodeURIComponent(code.trim()) + (watch ? '&watch=1' : '') + (net.token ? '&token=' + net.token : ''));
    net.ws = ws; netStatus(back ? 'Reconnecting…' : 'Connecting…');
    const begin = m => {
      ex.set_option(10, m); mode = 4; ranked = true; net.oppRating = BOT_RATING; sendLayout(); ex.start(4, S.difficulty); net.live = true;
      ws.send(JSON.stringify({ t: 'rank', r: rating }));
      chatLog.length = 0; toast(`Fighting ${net.opp}! Win the round by taking them down.`); hideMenu(); audio();
    };
    const watchBegin = m => {
      ex.set_option(10, m); mode = 7; sendLayout(); ex.start(7, S.difficulty); net.live = true;
      toast(`Watching ${net.names[0]} vs ${net.names[1]} · click to switch who you follow`); hideMenu(); audio();
    };
    const netIn = (arr, n) => new Float32Array(mem.buffer, ex.net_in_ptr(), 32).set(arr.slice(0, n).map(Number));
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'error') net.no = m.error;
      else if (net.watch) {
        if (m.t === 'hello') { net.code = m.code; net.since = 0; netHold(''); }
        if (m.t === 'hello' || m.t === 'names') { net.names = (m.names || []).map(String); if (m.t === 'hello' && net.names.length === 2) watchBegin(Math.max(0, Math.min(3, m.map | 0))); else netStatus('Watching room ' + net.code + ' · waiting for the match to start…'); }
        else if (m.t === 'w' && (m.s === 0 || m.s === 1) && m.m) {
          const w = m.m;
          if (w.t === 'map') watchBegin(Math.max(0, Math.min(3, w.m | 0)));
          else if (w.t === 'chat') toast(`<${net.names[m.s] || 'Player'}> ${chatText(w.x)}`);
          else if (w.t === 's' && Array.isArray(w.s) && net.live) { netIn(w.s, 24); ex.net_watch(m.s, 0); }
          else if (w.t === 'e' && Array.isArray(w.e) && net.live) { netIn(w.e, 8); ex.net_watch(m.s, 1); }
        }
        else if (m.t === 'leave') netEnd('The match ended');
      }
      else if (m.t === 'hello' && net.live) { net.token = m.token; net.since = 0; netHold(`Waiting for ${net.opp}…`); }
      else if (m.t === 'back') { if (!net.live) begin(m.map); else if (net.hold) { netHold(''); banner('FIGHT!', '', 700, '#b9f27c'); sfx('go'); } }
      else if (m.t === 'hello') { net.code = m.code; net.token = m.token; net.since = 0; netStatus(`Room code: ${m.code} · send it to your friend (others can Watch with it). Waiting for them…`); if (m.names.length === 2) { net.opp = m.names[0]; netStatus('Joined! Waiting for the map…'); } }
      else if (m.t === 'join') { net.opp = m.name; ws.send(JSON.stringify({ t: 'map', m: S.map })); begin(S.map); }
      else if (m.t === 'map') begin(Math.max(0, Math.min(3, m.m | 0)));
      else if (m.t === 'chat') { toast(`<${net.opp || 'Opponent'}> ${chatText(m.x)}`); sfx('click'); }
      else if (m.t === 'rank') net.oppRating = Math.max(0, Math.min(4000, +m.r || BOT_RATING));
      else if (m.t === 's' && Array.isArray(m.s) && net.live) { netIn(m.s, 24); ex.net_recv(0); }
      else if (m.t === 'e' && Array.isArray(m.e) && net.live) { netIn(m.e, 8); ex.net_recv(1); }
      else if (m.t === 'leave') { netEnd(`${net.opp || 'Your opponent'} left the match`); netStatus(''); }
    };
    ws.onclose = () => {
      if (net.ws !== ws) return;
      net.since = net.since || performance.now();
      // only the server saying no is the end. It keeps our seat for 30 seconds once it's back.
      if (net.code && !net.no && performance.now() - net.since < 60000) { if (net.live) netHold('Reconnecting…'); netStatus('Reconnecting…'); net.retry = setTimeout(() => netConnect(net.code, net.watch, true), 700 + Math.random() * 600); return; }
      const why = net.no || 'Disconnected. Online 1v1 works on the live site.'; netEnd(net.watch ? 'Stopped watching' : 'Connection lost'); netStatus(why);
    };
  }
  function netTick(now) {
    if (mode !== 4 || !net.live || net.hold || !net.ws || net.ws.readyState !== 1) return;
    const n = ex.net_take(); const out = f32(ex.net_out_ptr(), n);
    for (let k = 24; k + 8 <= n; k += 8) net.ws.send(JSON.stringify({ t: 'e', e: Array.from(out.subarray(k, k + 8)) }));
    if (now - net.lastSend >= 50) { net.lastSend = now; net.ws.send(JSON.stringify({ t: 's', s: Array.from(out.subarray(0, 24), v => Math.round(v * 1000) / 1000) })); }
  }

  // ---------------------------------------------------------------- main loop
  let last = performance.now();
  // time of day: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight. A full day takes 10 minutes.
  const DAY_MS = 600000;
  let dayPhase = 0.06;
  const norm3 = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function skyState(dt) {
    if (mode < 0) return { sun: norm3([0.85, 0.12, 0.5]), sunset: 1, night: 0 }; // title screen
    const t = S.time | 0;
    if (t === 0) return { sun: norm3([0.32, 0.88, 0.36]), sunset: 0, night: 0 };
    if (t === 2) return { sun: norm3([0.85, 0.12, 0.5]), sunset: 1, night: 0 };
    if (t === 3) dayPhase = 0.75; else dayPhase = (dayPhase + dt / DAY_MS) % 1;
    const a = dayPhase * Math.PI * 2, sun = norm3([Math.cos(a) * 0.9, Math.sin(a), 0.4]);
    return { sun, sunset: Math.max(0, 1 - Math.abs(sun[1]) / 0.3), night: smooth(0.08, -0.22, sun[1]) };
  }
  // Unlimited framerate: the next frame starts as soon as this one is done (a message, not the
  // screen refresh), for less input delay. Hidden tabs go back to the screen rate.
  const frameMsg = new MessageChannel();
  frameMsg.port1.onmessage = () => loop(performance.now());
  function nextFrame() { if (S.maxFps === 0 && !document.hidden) frameMsg.port2.postMessage(0); else requestAnimationFrame(loop); }
  // Weather is drawn behind the HUD and menus. Particle positions wrap at screen edges.
  const weatherCanvas = document.createElement('canvas');
  weatherCanvas.id = 'world-weather';
  document.body.appendChild(weatherCanvas);
  const weatherCtx = weatherCanvas.getContext('2d');
  const weatherParticles = Array.from({ length: 240 }, (_, i) => ({
    x: ((i * 73 + 19) % 997) / 997,
    y: ((i * 151 + 41) % 991) / 991,
    speed: 0.65 + ((i * 37) % 100) / 150
  }));
  let weatherTime = 0, nextAmbient = 0, nextMusic = 0, nextThunder = 0, musicNote = 0, nextStep = 0, lastStepPos = null, stepDistance = 0;
  function updateWorldAmbience(now, dt, mats) {
    const active = mode >= 0 && !menuOpen && !invOpen && !document.hidden;
    const w = window.innerWidth, h = window.innerHeight;
    if (weatherCanvas.width !== w || weatherCanvas.height !== h) {
      weatherCanvas.width = w; weatherCanvas.height = h;
    }
    weatherCtx.clearRect(0, 0, w, h);
    if (active && S.weather && S.weatherStrength) {
      weatherTime += dt / 1000;
      const count = Math.round(weatherParticles.length * S.weatherStrength / 100);
      weatherCtx.fillStyle = S.weather !== 2 ? 'rgba(154,190,225,.48)' : 'rgba(245,250,255,.8)';
      for (let i = 0; i < count; i++) {
        const p = weatherParticles[i];
        const fall = S.weather !== 2 ? 0.95 : 0.17;
        const drift = S.weather !== 2 ? 0.12 : 0.05;
        const x = ((p.x + weatherTime * drift * p.speed) % 1) * w;
        const y = ((p.y + weatherTime * fall * p.speed) % 1) * h;
        if (S.weather !== 2) weatherCtx.fillRect(Math.floor(x), Math.floor(y), 1, 9 * p.speed);
        else weatherCtx.fillRect(Math.floor(x + Math.sin(weatherTime + i) * 8), Math.floor(y), 3, 3);
      }
    }
    if (!active || !locked) { lastStepPos = null; stepDistance = 0; }
    else {
      const x = mats[32], z = mats[34];
      if (lastStepPos) {
        const d = Math.hypot(x - lastStepPos[0], z - lastStepPos[1]);
        if (d < 2) stepDistance += d; else stepDistance = 0;
      }
      lastStepPos = [x, z];
      if (stepDistance >= 1.6 && now >= nextStep) {
        stepDistance = 0; nextStep = now + 180;
        if (S.footsteps && S.stepVolume && actx && S.volume) {
          const v = S.stepVolume / 100;
          const [freq, q, length] = [[540, 1.1, 0.11], [1500, 2, 0.075], [760, 2.5, 0.09], [900, 0.7, 0.14]][S.stepSurface] || [540, 1.1, 0.11];
          noise(length, 0.24 * v, freq * (0.9 + Math.random() * 0.2), q);
          noise(0.045, 0.09 * v, freq * 2, 1);
        }
      }
    }
    if (active && actx && S.volume && S.musicVolume && now >= nextMusic) {
      const notes = [261.63, 329.63, 392, 440, 392, 329.63, 293.66, 329.63];
      tone(notes[musicNote++ % notes.length], 1.2, 'sine', 0.10 * S.musicVolume / 100);
      nextMusic = now + 1300;
    }
    // Weather is visual only. Wind ambience is opt-in.
    if (active && actx && S.windAudio && S.ambientVolume && S.volume && now >= nextAmbient) {
      noise(1.5, 0.08 * S.ambientVolume / 100, 320 + Math.random() * 100, 0.5, 0, 100);
      nextAmbient = now + 1600;
    }
  }

  function loop(now) {
    nextFrame();
    const dt = Math.min(250, now - last); last = now;
    glintPhase = now;
    fpsFrames++; if (now - fpsT > 500) { fpsShow = Math.round(fpsFrames * 1000 / (now - fpsT)); fpsFrames = 0; fpsT = now; }
    resize();
    ex.set_input(inputBits());
    if (!net.hold) ex.step(dt);
    handleEvents();
    if (replayOn) replayTick(dt);
    if (kc) killcamTick(dt);
    netTick(now);
    trackBest();
    const c = $('gl');
    ex.frame(c.width / c.height, S.fov);
    // world mesh (rebuilt by Rust when smooth lighting changes)
    const ver = ex.world_version();
    if (ver !== worldVer) { worldVer = ver; gl.bindBuffer(gl.ARRAY_BUFFER, worldBuf); gl.bufferData(gl.ARRAY_BUFFER, f32(ex.world_ptr(), ex.world_len()), gl.STATIC_DRAW); worldCount = ex.world_len() / 9; }
    const mats = f32(ex.mats_ptr(), 48).slice();
    updateWorldAmbience(now, dt, mats);
    const sky = skyState(dt), light = sky.sun[1] >= 0 ? sky.sun : sky.sun.map(x => -x); // the moon lights the night
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(SKY[0], SKY[1], SKY[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const skyInv = invert4(mats.subarray(0, 16));
    if (skyInv) {
      gl.useProgram(skyProg); gl.bindVertexArray(skyVao); gl.depthMask(false);
      gl.uniformMatrix4fv(uSkyInv, false, skyInv); gl.uniform3f(uSkyCam, mats[32], mats[33], mats[34]); gl.uniform1f(uSkyTime, (now / 1000) % 10000); gl.uniform1f(uSkyShade, S.shaders); gl.uniform1f(uSkySunset, sky.sunset); gl.uniform3fv(uSkySun, sky.sun); gl.uniform1f(uSkyNight, sky.night); gl.uniform1f(uClouds, S.clouds ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true); gl.bindVertexArray(null); gl.useProgram(prog);
    }
    gl.uniform3fv(uTint, [[1, 1, 1], [1.12, 1.01, 0.86], [0.78, 0.86, 1.12]][S.lighting] || [1, 1, 1]);
    gl.uniform1f(uFogStrength, S.fog / 100);
    gl.uniform1f(uWind, S.foliage ? S.wind / 50 : 0);
    gl.uniform1f(uTime, (now / 1000) % 100);
    gl.uniformMatrix4fv(uMat, false, mats.subarray(0, 16)); gl.uniform3f(uCam, mats[32], mats[33], mats[34]); gl.uniform1f(uFog, mats[35]); gl.uniform1f(uFogOn, 1); gl.uniform1f(uShade, S.shaders); gl.uniform1f(uSunset, sky.sunset); gl.uniform3fv(uSun, light); gl.uniform1f(uNight, sky.night); gl.uniform3f(uCamF, mats[32], mats[33], mats[34]);
    bindAttribs(worldBuf); gl.drawArrays(gl.TRIANGLES, 0, worldCount);
    const dl = ex.dyn_len(), hand = ex.hand_start(), total = dl / 9;
    if (total) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf); gl.bufferData(gl.ARRAY_BUFFER, f32(ex.dyn_ptr(), dl), gl.DYNAMIC_DRAW);
      bindAttribs(dynBuf);
      if (hand > 0) gl.drawArrays(gl.TRIANGLES, 0, hand);
      if (total > hand) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(uMat, false, mats.subarray(16, 32)); gl.uniform1f(uFogOn, 0); gl.uniform3f(uCamF, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, hand, total - hand);
      }
    }
    const h = f32(ex.hud_ptr(), 80).slice();
    const inv = u32(ex.inv_ptr(), (SLOTS + 1) * 2).slice();
    if (mode < 0) { hud.clearRect(0, 0, hud.canvas.width, hud.canvas.height); if (menuOpen) ex.panorama(1, now / 1000 * 0.035); } else drawHud(h, inv, mats);
    if (invOpen) { renderEffects(); renderInventory(inv); $('inv-stats').innerHTML = `Armour ${h[2]}<br>Health ${(h[0] / 2).toFixed(1)}❤<br>Level ${h[3]}`; }
    if (!menuOpen && !locked && !invOpen && !replayOn) $('click-hint').classList.remove('hidden');
  }

  // used by the automated tests
  window.BlockArena = { exports: () => ex, setLocked: v => { locked = v; }, openInventory: () => openInventory(), closeInventory: () => closeInventory(), state: () => ({ locked, invOpen, menuOpen, mode, killcam: !!kc, fps: fpsShow }), events: () => evlog.slice(), bits: () => inputBits() };
  boot().catch(err => { console.error(err); const l = $('loading'); if (l) l.textContent = 'Block Arena could not start: ' + err.message; });
})();
