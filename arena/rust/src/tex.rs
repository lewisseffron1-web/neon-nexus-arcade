//! Every texture in the game, drawn in code into one 512x512 sheet of 32x32 tiles.
//! Row 0: blocks. Rows 1-2: item icons (tile 16 + item id). Row 3: player parts and particles.
//! Items are painted as smooth shapes (signed distance fields, 4x4 samples a pixel) so their
//! edges are soft and their parts read clearly, not a handful of blocky pixels.
use crate::math::*;

pub const TS: i32 = 32;
pub const SIZE: usize = 16 * TS as usize;
pub const T_SKIN: u32 = 48;
pub const T_FACE: u32 = 49;
pub const T_HAIR: u32 = 50;
pub const T_SHIRT: u32 = 51;
pub const T_PANTS: u32 = 52;
pub const T_SHOES: u32 = 53;
pub const T_ARMOR: u32 = 54;
pub const T_WINGS: u32 = 55;
pub const T_HELM_FRONT: u32 = 56;
pub const T_LEGGINGS: u32 = 138;
pub const T_BOOTS: u32 = 139;
pub const T_HELM_SIDE: u32 = 140;
pub const T_WHITE: u32 = 57;
pub const T_STAR: u32 = 58;
pub const T_PUFF: u32 = 59;
pub const T_HEAD_SIDE: u32 = 60;
pub const T_HEAD_BACK: u32 = 61;
pub const T_SLEEVE: u32 = 62;
pub const T_RING: u32 = 63;
/// 10 stages of cracks drawn over a block being broken (tiles 128-137)
pub const T_CRACK: u32 = 128;

pub struct Sheet { pub px: Vec<u8> }

type C = (u8, u8, u8, u8);
fn c(r: i32, g: i32, b: i32) -> C { (r.clamp(0, 255) as u8, g.clamp(0, 255) as u8, b.clamp(0, 255) as u8, 255) }
fn mix(a: C, b: C, t: f32) -> C {
    let t = t.clamp(0.0, 1.0); let f = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * t) as i32;
    c(f(a.0, b.0), f(a.1, b.1), f(a.2, b.2))
}
fn mul(a: C, k: f32) -> C { c((a.0 as f32 * k) as i32, (a.1 as f32 * k) as i32, (a.2 as f32 * k) as i32) }

// ---- shapes: signed distance, negative inside (tile space 0..32, y down) ----
fn circle(x: f32, y: f32, cx: f32, cy: f32, r: f32) -> f32 { ((x - cx).powi(2) + (y - cy).powi(2)).sqrt() - r }
fn ellipse(x: f32, y: f32, cx: f32, cy: f32, rx: f32, ry: f32) -> f32 { let (u, v) = ((x - cx) / rx, (y - cy) / ry); ((u * u + v * v).sqrt() - 1.0) * rx.min(ry) }
/// a capsule: a line from a to b, r thick on each side
fn seg(x: f32, y: f32, a: (f32, f32), b: (f32, f32), r: f32) -> f32 {
    let (px, py, bx, by) = (x - a.0, y - a.1, b.0 - a.0, b.1 - a.1);
    let h = ((px * bx + py * by) / (bx * bx + by * by)).clamp(0.0, 1.0);
    ((px - bx * h).powi(2) + (py - by * h).powi(2)).sqrt() - r
}
/// any polygon (points in order)
fn poly(x: f32, y: f32, pts: &[(f32, f32)]) -> f32 {
    let n = pts.len(); let mut d = f32::MAX; let mut inside = false;
    for i in 0..n {
        let (a, b) = (pts[i], pts[(i + n - 1) % n]);
        d = d.min(seg(x, y, a, b, 0.0));
        if (a.1 > y) != (b.1 > y) && x < (b.0 - a.0) * (y - a.1) / (b.1 - a.1) + a.0 { inside = !inside; }
    }
    if inside { -d } else { d }
}
/// light from the top left: brighter there, darker toward the bottom right, plus a bright rim just inside the edge
fn lit(base: C, x: f32, y: f32, d: f32) -> C {
    let k = 1.18 - (x + y) / 64.0 * 0.42;
    let rim = if d > -1.3 { 0.86 } else { 1.0 };
    mul(base, k * rim)
}

impl Sheet {
    fn idx(tile: u32, x: i32, y: i32) -> usize { let tx = (tile % 16) as usize * TS as usize + x as usize; let ty = (tile / 16) as usize * TS as usize + y as usize; (ty * SIZE + tx) * 4 }
    fn put(&mut self, tile: u32, x: i32, y: i32, col: C) {
        if !(0..TS).contains(&x) || !(0..TS).contains(&y) { return; }
        let i = Self::idx(tile, x, y);
        self.px[i] = col.0; self.px[i + 1] = col.1; self.px[i + 2] = col.2; self.px[i + 3] = col.3;
    }
    fn get(&self, tile: u32, x: i32, y: i32) -> C { let i = Self::idx(tile, x.rem_euclid(TS), y.rem_euclid(TS)); (self.px[i], self.px[i + 1], self.px[i + 2], self.px[i + 3]) }
    /// paint col over what's there with coverage a (0-1)
    fn blend(&mut self, tile: u32, x: i32, y: i32, col: C, a: f32) {
        if a <= 0.0 || !(0..TS).contains(&x) || !(0..TS).contains(&y) { return; }
        let e = self.get(tile, x, y); let ea = e.3 as f32 / 255.0;
        let oa = a + ea * (1.0 - a);
        let ch = |s: u8, d: u8| ((s as f32 * a + d as f32 * ea * (1.0 - a)) / oa.max(1e-4)) as u8;
        self.put(tile, x, y, (ch(col.0, e.0), ch(col.1, e.1), ch(col.2, e.2), (oa * 255.0) as u8));
    }
    /// Fill a shape, antialiased. col gets (x, y, distance) at the pixel centre.
    fn fill(&mut self, tile: u32, sdf: impl Fn(f32, f32) -> f32, col: impl Fn(f32, f32, f32) -> C) {
        for py in 0..TS { for px in 0..TS {
            let (cx, cy) = (px as f32 + 0.5, py as f32 + 0.5);
            let d0 = sdf(cx, cy);
            if d0 > 1.0 { continue; }
            let mut n = 0;
            for sy in 0..4 { for sx in 0..4 { if sdf(px as f32 + (sx as f32 + 0.5) / 4.0, py as f32 + (sy as f32 + 0.5) / 4.0) < 0.0 { n += 1; } } }
            if n > 0 { self.blend(tile, px, py, col(cx, cy, d0), n as f32 / 16.0); }
        }}
    }
    /// A soft dark line around the item so it reads against any background.
    fn outline(&mut self, tile: u32, col: C) {
        let a: Vec<f32> = (0..TS * TS).map(|k| self.get(tile, k % TS, k / TS).3 as f32 / 255.0).collect();
        let at = |x: i32, y: i32| if (0..TS).contains(&x) && (0..TS).contains(&y) { a[(y * TS + x) as usize] } else { 0.0 };
        for y in 0..TS { for x in 0..TS {
            let own = at(x, y); if own > 0.6 { continue; }
            let n = at(x - 1, y).max(at(x + 1, y)).max(at(x, y - 1)).max(at(x, y + 1)).max(0.6 * at(x - 1, y - 1).max(at(x + 1, y + 1)).max(at(x + 1, y - 1)).max(at(x - 1, y + 1)));
            if n > own { let k = Self::idx(tile, x, y); let e = (self.px[k], self.px[k + 1], self.px[k + 2], self.px[k + 3]);
                // put the line under what's there: blend the existing pixel over the outline
                let t = (n - own) * 0.95; self.put(tile, x, y, (0, 0, 0, 0)); self.blend(tile, x, y, col, t); if e.3 > 0 { self.blend(tile, x, y, (e.0, e.1, e.2, 255), e.3 as f32 / 255.0); } }
        }}
    }
    /// fill a tile from a palette: thresholds split a clumpy hash into shade bands
    fn shades(&mut self, tile: u32, pal: &[C], seed: u32, th: &[f32]) {
        for y in 0..TS { for x in 0..TS {
            let v = hashf(x, y, tile as i32, seed) * 0.55 + hashf(x / 2, y / 2, tile as i32, seed ^ 5) * 0.3 + hashf(x / 4, y / 4, tile as i32, seed ^ 9) * 0.15;
            let k = th.iter().take_while(|&&t| v > t).count();
            self.put(tile, x, y, pal[k]);
        }}
    }
    fn noise(&mut self, tile: u32, base: (i32, i32, i32), amt: i32, seed: u32) {
        for y in 0..TS { for x in 0..TS {
            let n = (hashf(x, y, tile as i32, seed) * 2.0 - 1.0) * amt as f32;
            let m = (hashf(x / 4, y / 4, tile as i32, seed ^ 7) * 2.0 - 1.0) * amt as f32 * 0.5;
            let d = (n + m) as i32;
            self.put(tile, x, y, c(base.0 + d, base.1 + d, base.2 + d));
        }}
    }
}

const K: C = (28, 22, 34, 255); // outline

// palettes
const NETH: C = (84, 74, 94, 255);
const IRON: C = (176, 178, 190, 255);
const WOOD: C = (146, 102, 60, 255);
const GOLD: C = (236, 188, 56, 255);

pub fn build() -> Sheet {
    let mut s = Sheet { px: vec![0; SIZE * SIZE * 4] };
    blocks(&mut s);
    items(&mut s);
    people(&mut s);
    cracks(&mut s);
    block_icon(&mut s, 16 + crate::items::PLANKS_ITEM as u32, crate::world::T_PLANKS, crate::world::T_PLANKS);
    s
}

/// Cracks spreading out from the middle: a few jagged lines, each stage shows more of them.
fn cracks(s: &mut Sheet) {
    let mut order = vec![f32::MAX; (TS * TS) as usize];
    for k in 0..7u32 {
        let mut a = k as f32 / 7.0 * core::f32::consts::TAU + hashf(k as i32, 0, 0, 77) * 0.8;
        let (mut x, mut y) = (16.0f32 + hashf(k as i32, 1, 0, 77) * 4.0 - 2.0, 16.0f32 + hashf(k as i32, 2, 0, 77) * 4.0 - 2.0);
        let start = hashf(k as i32, 3, 0, 77) * 0.25; // some lines start later
        for st in 0..26 {
            let (px, py) = (x as i32, y as i32);
            if (0..TS).contains(&px) && (0..TS).contains(&py) { let o = &mut order[(py * TS + px) as usize]; *o = o.min(start + st as f32 / 26.0 * 0.75); }
            a += (hashf(k as i32, st, 0, 78) - 0.5) * 0.9;
            x += a.cos(); y += a.sin();
        }
    }
    for stage in 0..10u32 {
        let lim = (stage + 1) as f32 / 10.0;
        for y in 0..TS { for x in 0..TS {
            if order[(y * TS + x) as usize] <= lim { s.put(T_CRACK + stage, x, y, (24, 22, 26, 255)); }
        }}
    }
}

/// An item icon that looks like a little block: top and two sides of a cube.
fn block_icon(s: &mut Sheet, tile: u32, top: u32, side: u32) {
    for y in 0..TS { for x in 0..TS {
        let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
        let (dx, dy) = (fx - 16.0, fy - 3.0);
        let (tu, tv) = ((dx / 13.0 + dy / 7.0) / 2.0, (dy / 7.0 - dx / 13.0) / 2.0);
        let (src, u, v, k) = if (0.0..1.0).contains(&tu) && (0.0..1.0).contains(&tv) { (top, tu, tv, 1.0) }
            else if fx < 16.0 { let u = (fx - 3.0) / 13.0; (side, u, (fy - 10.0 - 7.0 * u) / 14.0, 0.78) }
            else { let u = (fx - 16.0) / 13.0; (side, u, (fy - 17.0 + 7.0 * u) / 14.0, 0.6) };
        if !(0.0..1.0).contains(&u) || !(0.0..1.0).contains(&v) { continue; }
        let p = s.get(src, (u * TS as f32) as i32, (v * TS as f32) as i32);
        s.put(tile, x, y, mul(p, k));
    }}
    s.outline(tile, K);
}

fn blocks(s: &mut Sheet) {
    use crate::world::*;
    let t = TS;
    // grass top: meadow green in five shades
    let gpal = [c(78, 128, 52), c(92, 148, 60), c(106, 164, 70), c(120, 178, 80), c(136, 192, 92)];
    s.shades(T_GRASS_TOP, &gpal, 11, &[0.16, 0.34, 0.6, 0.84]);
    // dirt: brown, with dark and light specks and small stones
    let dpal = [c(94, 66, 44), c(118, 84, 58), c(134, 96, 67), c(150, 110, 78), c(170, 128, 92)];
    s.shades(T_DIRT, &dpal, 21, &[0.14, 0.36, 0.7, 0.88]);
    for i in 0..6 { let (x, y) = ((hash3(i, 0, 5, 22) % 30) as i32, (hash3(i, 1, 5, 22) % 30) as i32);
        for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1)] { s.put(T_DIRT, x + dx, y + dy, if dx + dy == 0 { c(150, 140, 128) } else { c(112, 104, 96) }); } }
    // grass side: dirt under a green lip that hangs down unevenly
    for y in 0..t { for x in 0..t { let p = s.get(T_DIRT, x, y); s.put(T_GRASS_SIDE, x, y, p); } }
    for x in 0..t {
        let hang = 6 + (hash3(x / 2, 0, 0, 77) % 4) as i32 + if hash3(x / 2, 1, 0, 77) % 4 == 0 { 4 } else { 0 } + (hash3(x, 2, 0, 77) % 2) as i32;
        for y in 0..hang { s.put(T_GRASS_SIDE, x, y, s.get(T_GRASS_TOP, x, y)); }
        s.put(T_GRASS_SIDE, x, hang - 1, gpal[0]); s.put(T_GRASS_SIDE, x, hang, c(80, 70, 40));
    }
    // stone: grey with soft darker smears and cracks
    let spal = [c(100, 100, 102), c(114, 114, 116), c(126, 126, 128), c(140, 140, 142)];
    s.shades(T_STONE, &spal, 31, &[0.16, 0.42, 0.84]);
    for i in 0..10 {
        let y = (hash3(i, 0, 1, 31) % 32) as i32; let x0 = (hash3(i, 1, 1, 31) % 32) as i32;
        let len = 4 + (hash3(i, 2, 1, 31) % 8) as i32;
        for d in 0..len { s.put(T_STONE, (x0 + d) % t, y, spal[0]); if d > 1 && d < len - 2 { s.put(T_STONE, (x0 + d) % t, (y + 1) % t, spal[1]); } }
    }
    // tall grass: thin curved blades of different heights, see-through between them
    for b in 0..13 {
        let x0 = 2.0 + ((b * 11 + (hash3(b, 0, 0, 13) % 5) as i32) % 28) as f32;
        let top = 4.0 + (hash3(b, 1, 0, 13) % 16) as f32;
        let lean = (hashf(b, 2, 0, 13) - 0.5) * 9.0;
        let col = gpal[1 + (b % 4) as usize];
        s.fill(T_PLANT, |x, y| {
            let tt = ((y - top) / (32.0 - top)).clamp(0.0, 1.0);
            let cx = x0 + lean * (1.0 - tt).powi(2);
            if y < top || y > 32.0 { 1.0 } else { (x - cx).abs() - (0.5 + tt * 1.0) }
        }, |_, y, _| mix(gpal[4], col, (y / 32.0) * 1.4));
    }
    // cobble: rounded stones (nearest-seed cells), darker gaps
    let cells: Vec<(i32, i32)> = (0..14).map(|i| ((hash3(i, 0, 2, 41) % 32) as i32, (hash3(i, 1, 2, 41) % 32) as i32)).collect();
    let cobble = |s: &mut Sheet, tile: u32, moss: bool| {
        for y in 0..t { for x in 0..t {
            let mut best = (999, 999, 0usize);
            for (k, &(cx, cy)) in cells.iter().enumerate() {
                let dx = (x - cx).abs().min(t - (x - cx).abs()); let dy = (y - cy).abs().min(t - (y - cy).abs());
                let d = dx * dx + dy * dy;
                if d < best.0 { best = (d, best.0, k); } else if d < best.1 { best.1 = d; }
            }
            let gap = (best.1 as f32).sqrt() - (best.0 as f32).sqrt();
            let edge = gap < 1.6;
            let shade = (hash3(best.2 as i32, 0, 0, 5) % 40) as i32 - 20 + (hashf(x, y, 9, 2) * 10.0) as i32 - (best.0 as f32).sqrt() as i32;
            let mut col = if edge { c(70, 70, 76) } else if gap < 3.0 { c(150 + shade, 150 + shade, 154 + shade) } else { c(130 + shade, 130 + shade, 134 + shade) };
            if moss && hashf(x / 3, y / 3, 3, 12) < 0.42 && !edge { let n = (hashf(x, y, 4, 1) * 20.0) as i32; col = c(78 + n, 122 + n, 62 + n); }
            s.put(tile, x, y, col);
        }}
    };
    cobble(s, T_COBBLE, false);
    cobble(s, T_MOSSY, true);
    // log side: vertical bark with ridges and knots
    for y in 0..t { for x in 0..t {
        let stripe = if (x + (hash3(x, y / 6, 0, 51) % 2) as i32) % 5 == 0 { -26 } else { 0 };
        let n = (hashf(x, y, 0, 52) * 16.0) as i32 - 8;
        let ridge = if (y + (hash3(x / 4, 0, 0, 53) % 5) as i32) % 9 == 0 { -14 } else { 0 };
        s.put(T_LOG_SIDE, x, y, c(104 + stripe + n + ridge, 78 + stripe + n + ridge, 48 + stripe + n + ridge));
    }}
    for i in 0..2 { let (kx, ky) = ((hash3(i, 7, 0, 54) % 22 + 5) as f32, (hash3(i, 8, 0, 54) % 22 + 5) as f32);
        s.fill(T_LOG_SIDE, |x, y| ellipse(x, y, kx, ky, 2.2, 3.0), |x, y, _| if circle(x, y, kx, ky, 1.0) < 0.0 { c(58, 40, 26) } else { c(78, 58, 36) }); }
    // log top: growth rings
    for y in 0..t { for x in 0..t {
        let d = ((x as f32 - 15.5).powi(2) + (y as f32 - 15.5).powi(2)).sqrt() + hashf(x, y, 1, 55) * 0.8;
        let col = if d > 14.0 { c(96, 72, 44) } else if (d as i32 / 2) % 2 == 0 { c(178, 142, 92) } else { c(152, 116, 72) };
        s.put(T_LOG_TOP, x, y, col);
    }}
    // leaves: clusters of small leaves with gaps, depth shading and highlights
    for y in 0..t { for x in 0..t {
        let h = hashf(x / 2, y / 2, 0, 61);
        if h < 0.16 { s.put(T_LEAVES, x, y, (0, 0, 0, 0)); continue; }
        let n = (hashf(x, y, 1, 62) * 30.0) as i32 - 15;
        let depth = (hashf(x / 4, y / 4, 2, 63) * 30.0) as i32 - 15;
        let bright = if hashf(x / 2, y / 2, 3, 64) > 0.86 && (x + y) % 3 == 0 { 34 } else { 0 };
        s.put(T_LEAVES, x, y, c(58 + n + depth + bright, 128 + n + depth + bright, 50 + n + depth));
    }}
    // planks: four boards with seams, grain and nails
    for y in 0..t { for x in 0..t {
        let board = y / 8; let off = (hash3(board, 0, 0, 71) % 32) as i32;
        let seam = y % 8 == 7 || (x + off) % 32 == 0;
        let grain = if ((x as f32 * 0.5 + (y % 8) as f32 * 0.3 + hash3(board, 1, 0, 73) as f32).sin() * 3.0) as i32 > 1 { -10 } else { 0 };
        let n = (hashf(x, y, 0, 72) * 10.0) as i32 - 5 + (board % 2) * 6 + grain;
        s.put(T_PLANKS, x, y, if seam { c(108, 78, 48) } else if y % 8 == 0 { c(186 + n, 148 + n, 96 + n) } else { c(170 + n, 132 + n, 82 + n) });
    }}
    for i in 0..4 { let nx = (hash3(i, 2, 0, 74) % 26 + 3) as f32; s.fill(T_PLANKS, |x, y| circle(x, y, nx, i as f32 * 8.0 + 3.5, 1.0), |_, _, _| c(90, 86, 94)); }
    // basalt: dark volcanic with columnar streaks
    s.noise(T_BASALT, (56, 52, 60), 10, 81);
    for i in 0..6 { let x = (hash3(i, 0, 1, 82) % 28 + 2) as i32; for y in 0..t { if (y + (hash3(x, i, 0, 83) % 5) as i32) % 9 < 2 { s.put(T_BASALT, x, y, c(40, 36, 46)); } } }
    // gravel: mixed round pebbles
    for y in 0..t { for x in 0..t {
        let h = hashf(x / 3, y / 3, 0, 91); let n = (hashf(x, y, 1, 92) * 20.0) as i32;
        let col = if h < 0.33 { c(110 + n, 104 + n, 100 + n) } else if h < 0.66 { c(140 + n, 132 + n, 126 + n) } else { c(92 + n, 86 + n, 84 + n) };
        s.put(T_GRAVEL, x, y, col);
    }}
    // sand: warm yellow with wind ripples
    s.noise(T_SAND, (218, 204, 152), 8, 101);
    for y in 0..t { for x in 0..t { if ((x as f32 * 0.4 + y as f32 * 0.25).sin() * 8.0) as i32 > 5 { let p = s.get(T_SAND, x, y); s.put(T_SAND, x, y, c(p.0 as i32 + 8, p.1 as i32 + 6, p.2 as i32 + 4)); } } }
    // cobweb (block tile and the item): thin threads from the middle, with rings
    for tile in [T_WEB, 16 + crate::items::COBWEB as u32] {
        s.fill(tile, |x, y| {
            let mut d = f32::MAX;
            for k in 0..8 { let a = k as f32 * core::f32::consts::PI / 4.0 + 0.2; d = d.min(seg(x, y, (16.0, 16.0), (16.0 + a.cos() * 17.0, 16.0 + a.sin() * 17.0), 0.45)); }
            let r = ((x - 16.0).powi(2) + (y - 16.0).powi(2)).sqrt();
            let wob = (y - 16.0).atan2(x - 16.0) * 4.0;
            for ring in [4.5f32, 8.5, 12.5] { d = d.min((r - ring - wob.sin() * 0.6).abs() - 0.4); }
            d
        }, |_, _, _| c(236, 236, 242));
    }
    // water: blue ripples; the mesh makes it see-through
    s.shades(T_WATER, &[c(40, 84, 200), c(52, 100, 214), c(66, 118, 226), c(96, 150, 240)], 77, &[0.35, 0.6, 0.85]);
    for y in 0..t { for x in 0..t { if ((x as f32 * 0.35 + (y as f32 * 0.7).sin() * 2.0).sin() * 10.0) as i32 > 8 { s.put(T_WATER, x, y, c(120, 170, 245)); } } }
}

fn items(s: &mut Sheet) {
    use crate::items::*;
    let it = |id: u8| 16 + id as u32;

    // 1 mace: wooden handle with a grip, heavy flanged steel head
    let t = it(MACE);
    s.fill(t, |x, y| seg(x, y, (5.5, 27.5), (18.0, 15.0), 1.7), |x, y, d| { let grip = ((x + y) * 1.1).sin() > 0.6 && x < 12.0; lit(if grip { c(80, 54, 34) } else { WOOD }, x, y, d) });
    s.fill(t, |x, y| circle(x, y, 4.8, 28.2, 2.0), |x, y, d| lit(NETH, x, y, d));
    s.fill(t, |x, y| {
        let mut d = circle(x, y, 21.0, 11.0, 6.4);
        for k in 0..6 { let a = k as f32 * core::f32::consts::PI / 3.0 + 0.3; d = d.min(poly(x, y, &[(21.0 + a.cos() * 5.0 - a.sin() * 2.2, 11.0 + a.sin() * 5.0 + a.cos() * 2.2), (21.0 + a.cos() * 10.0, 11.0 + a.sin() * 10.0), (21.0 + a.cos() * 5.0 + a.sin() * 2.2, 11.0 + a.sin() * 5.0 - a.cos() * 2.2)])); }
        d
    }, |x, y, d| { let r = circle(x, y, 19.5, 9.5, 0.0); lit(mix(c(232, 234, 242), IRON, r / 6.0), x, y, d) });
    s.fill(t, |x, y| circle(x, y, 21.0, 11.0, 2.4), |_, _, _| c(110, 112, 124));
    s.outline(t, K);

    // 2 sword: long netherite blade with a ridge, crossguard, wrapped grip, pommel
    let t = it(SWORD);
    s.fill(t, |x, y| poly(x, y, &[(10.5, 19.5), (25.5, 4.5), (28.5, 3.5), (27.5, 6.5), (12.5, 21.5)]), |x, y, d| { let ridge = ((x - y) - 6.0).abs() < 1.2; lit(if ridge { c(130, 120, 142) } else { NETH }, x, y, d) });
    s.fill(t, |x, y| seg(x, y, (7.5, 17.0), (15.0, 24.5), 1.7), |x, y, d| lit(c(64, 56, 72), x, y, d));
    s.fill(t, |x, y| seg(x, y, (10.5, 21.5), (5.5, 26.5), 1.4), |x, y, d| lit(if ((x + y) * 1.4).sin() > 0.3 { c(70, 48, 30) } else { c(110, 76, 46) }, x, y, d));
    s.fill(t, |x, y| circle(x, y, 4.6, 27.4, 2.0), |x, y, d| lit(c(64, 56, 72), x, y, d));
    s.outline(t, K);

    // 3 axe: long handle, broad netherite head with a bright edge
    let t = it(AXE);
    s.fill(t, |x, y| seg(x, y, (5.0, 28.0), (21.0, 8.0), 1.6), |x, y, d| lit(WOOD, x, y, d));
    s.fill(t, |x, y| poly(x, y, &[(15.0, 9.0), (19.0, 4.0), (25.0, 2.5), (29.5, 8.0), (28.0, 15.5), (23.0, 16.0), (19.5, 13.0)]), |x, y, d| {
        let edge = poly(x, y, &[(25.0, 2.5), (29.5, 8.0), (28.0, 15.5)]) > -2.2;
        lit(if edge { c(150, 140, 162) } else { NETH }, x, y, d)
    });
    s.outline(t, K);

    // 4-7 netherite armour: helmet, chestplate, leggings, boots
    let arm = |x: f32, y: f32, d: f32| { let trim = d > -1.6; lit(if trim { c(116, 104, 130) } else { NETH }, x, y, d) };
    let t = it(HELMET);
    s.fill(t, |x, y| { let dome = poly(x, y, &[(5.0, 25.0), (5.0, 13.0), (9.0, 7.0), (16.0, 5.0), (23.0, 7.0), (27.0, 13.0), (27.0, 25.0), (22.0, 25.0), (22.0, 17.0), (10.0, 17.0), (10.0, 25.0)]); dome }, arm);
    s.outline(t, K);
    let t = it(CHESTPLATE);
    s.fill(t, |x, y| poly(x, y, &[(4.0, 7.0), (11.0, 4.0), (16.0, 8.0), (21.0, 4.0), (28.0, 7.0), (29.0, 15.0), (24.0, 15.0), (24.0, 28.0), (8.0, 28.0), (8.0, 15.0), (3.0, 15.0)]), arm);
    s.fill(t, |x, y| seg(x, y, (16.0, 11.0), (16.0, 25.0), 0.7), |_, _, _| c(60, 52, 70));
    s.outline(t, K);
    let t = it(LEGGINGS);
    s.fill(t, |x, y| poly(x, y, &[(7.0, 4.0), (25.0, 4.0), (26.0, 29.0), (18.5, 29.0), (16.0, 13.0), (13.5, 29.0), (6.0, 29.0)]), arm);
    s.fill(t, |x, y| seg(x, y, (7.5, 7.5), (24.5, 7.5), 0.8), |_, _, _| c(60, 52, 70));
    s.outline(t, K);
    let t = it(BOOTS);
    for (ox, flip) in [(0.0f32, 1.0f32), (17.0, 1.0)] {
        let _ = flip;
        s.fill(t, |x, y| poly(x, y, &[(ox + 3.0, 10.0), (ox + 11.0, 10.0), (ox + 11.0, 21.0), (ox + 15.0, 23.5), (ox + 15.0, 28.0), (ox + 2.5, 28.0)]), arm);
    }
    s.outline(t, K);

    // 8 elytra: two pale membrane wings with ribs
    let t = it(WINGS);
    for side in [-1.0f32, 1.0] {
        let m = |x: f32| 16.0 + (x - 16.0) * side;
        s.fill(t, |x, y| poly(x, y, &[(m(17.0), 4.0), (m(28.0), 6.0), (m(29.0), 17.0), (m(25.0), 29.0), (m(21.0), 24.0), (m(17.5), 14.0)]), |x, y, d| {
            let rib = ((y - 4.0) * 0.55 + (x - 16.0).abs() * 0.15).sin().abs() < 0.12;
            lit(if rib { c(150, 146, 170) } else { c(206, 204, 222) }, x, y, d)
        });
    }
    s.outline(t, K);

    // 9 ender pearl: dark sea-green orb with a lighter swirl and a shine
    let t = it(PEARL);
    s.fill(t, |x, y| circle(x, y, 16.0, 16.0, 10.5), |x, y, d| {
        let r = circle(x, y, 13.0, 13.0, 0.0) / 14.0;
        let swirl = ((y - 16.0).atan2(x - 16.0) * 2.0 + circle(x, y, 16.0, 16.0, 0.0) * 0.6).sin() > 0.55;
        let base = mix(c(52, 150, 132), c(12, 52, 54), r);
        lit(if swirl { mul(base, 1.25) } else { base }, x, y, d)
    });
    s.fill(t, |x, y| ellipse(x, y, 12.0, 11.0, 3.0, 2.0), |_, _, _| (220, 255, 245, 255));
    s.outline(t, K);

    // 10 wind charge: a pale blue ball wrapped in a swirl
    let t = it(WIND);
    s.fill(t, |x, y| circle(x, y, 16.0, 16.0, 10.0), |x, y, d| lit(c(196, 222, 246), x, y, d));
    s.fill(t, |x, y| {
        let r = circle(x, y, 16.0, 16.0, 0.0); let a = (y - 16.0).atan2(x - 16.0);
        let arm = ((a * 1.0 - r * 0.55).sin()).abs() - 0.28;
        if r > 10.0 { 1.0 } else { arm * 3.0 }
    }, |_, _, _| c(118, 160, 214));
    s.fill(t, |x, y| circle(x, y, 16.0, 16.0, 2.6), |_, _, _| c(240, 250, 255));
    s.outline(t, K);

    // 11 totem: a small golden figure, arms out, green eyes
    let t = it(TOTEM);
    let gold = |x: f32, y: f32, d: f32| lit(GOLD, x, y, d);
    s.fill(t, |x, y| poly(x, y, &[(9.0, 3.0), (23.0, 3.0), (23.0, 13.0), (9.0, 13.0)]), gold);
    s.fill(t, |x, y| poly(x, y, &[(11.0, 13.0), (21.0, 13.0), (22.0, 26.0), (16.0, 29.5), (10.0, 26.0)]), gold);
    s.fill(t, |x, y| seg(x, y, (11.0, 15.5), (3.5, 20.0), 1.8).min(seg(x, y, (21.0, 15.5), (28.5, 20.0), 1.8)), gold);
    for ex in [13.0f32, 19.0] { s.fill(t, |x, y| poly(x, y, &[(ex - 1.6, 7.0), (ex + 1.6, 7.0), (ex + 1.6, 10.0), (ex - 1.6, 10.0)]), |_, _, _| c(70, 210, 120)); }
    s.fill(t, |x, y| seg(x, y, (13.0, 20.0), (19.0, 20.0), 0.6).min(seg(x, y, (14.0, 24.0), (18.0, 24.0), 0.6)), |_, _, _| c(176, 124, 24));
    s.outline(t, K);

    // 12 golden apple: shiny gold apple, brown stem, green leaf
    let t = it(APPLE);
    s.fill(t, |x, y| circle(x, y, 11.5, 18.0, 8.5).min(circle(x, y, 20.5, 18.0, 8.5)).min(ellipse(x, y, 16.0, 22.0, 9.0, 7.0)), |x, y, d| lit(mix(c(255, 236, 130), GOLD, circle(x, y, 10.0, 14.0, 0.0) / 12.0), x, y, d));
    s.fill(t, |x, y| ellipse(x, y, 10.5, 15.0, 2.2, 3.2), |_, _, _| (255, 252, 220, 255));
    s.fill(t, |x, y| seg(x, y, (16.0, 10.5), (17.5, 4.5), 1.0), |_, _, _| c(96, 66, 36));
    s.fill(t, |x, y| ellipse(x, y, 21.5, 6.0, 4.0, 2.2), |x, y, d| lit(c(90, 170, 60), x, y, d));
    s.outline(t, K);

    // 13/14/15 splash potions and the XP bottle: round glass bottle, cork, coloured liquid, shine
    for (id, liq) in [(STRENGTH, c(204, 46, 56)), (SPEED, c(92, 176, 236)), (XP, c(120, 220, 80))] {
        let t = it(id);
        s.fill(t, |x, y| circle(x, y, 16.0, 21.0, 9.0).min(poly(x, y, &[(13.0, 7.0), (19.0, 7.0), (19.5, 14.0), (12.5, 14.0)])), |_, _, _| (214, 228, 240, 255));
        s.fill(t, |x, y| circle(x, y, 16.0, 21.0, 7.6).max(14.0 - y), |x, y, d| lit(liq, x, y, d));
        s.fill(t, |x, y| poly(x, y, &[(12.5, 3.5), (19.5, 3.5), (19.5, 8.0), (12.5, 8.0)]), |x, y, d| lit(c(160, 116, 74), x, y, d));
        s.fill(t, |x, y| ellipse(x, y, 11.5, 19.0, 1.4, 3.0), |_, _, _| (255, 255, 255, 255));
        if id == XP { for (sx, sy) in [(19.0f32, 22.0f32), (14.0, 25.0)] { s.fill(t, |x, y| circle(x, y, sx, sy, 1.1), |_, _, _| c(240, 255, 170)); } }
        s.outline(t, K);
    }

    // 16 rocket: red paper tube with white bands, a cone, and a fuse
    let t = it(ROCKET);
    s.fill(t, |x, y| seg(x, y, (8.0, 24.0), (22.0, 10.0), 3.6), |x, y, d| { let band = ((x - y) * 0.5).sin() > 0.85; lit(if band { c(240, 240, 240) } else { c(200, 52, 58) }, x, y, d) });
    s.fill(t, |x, y| poly(x, y, &[(19.0, 8.0), (24.5, 13.5), (27.5, 4.5)]), |x, y, d| lit(c(238, 236, 228), x, y, d));
    s.fill(t, |x, y| seg(x, y, (6.0, 26.0), (2.5, 29.5), 0.6), |_, _, _| c(90, 80, 70));
    s.fill(t, |x, y| circle(x, y, 2.4, 29.6, 1.3), |_, _, _| c(255, 200, 80));
    s.outline(t, K);

    // 17 steak: cooked meat with a fat edge and a marbled middle, little bone
    let t = it(STEAK);
    s.fill(t, |x, y| ellipse(x, y, 15.0, 15.0, 11.5, 9.5).min(ellipse(x, y, 21.0, 21.0, 6.5, 5.5)), |x, y, d| {
        let fat = d > -2.0; let marb = ((x * 0.8).sin() + (y * 0.9).cos()) > 1.3;
        lit(if fat { c(196, 140, 96) } else if marb { c(158, 82, 52) } else { c(118, 58, 36) }, x, y, d)
    });
    s.fill(t, |x, y| seg(x, y, (24.0, 24.0), (28.5, 28.5), 1.3).min(circle(x, y, 29.0, 27.5, 1.5)).min(circle(x, y, 27.5, 29.0, 1.5)), |_, _, _| c(238, 232, 214));
    s.outline(t, K);

    // 18 shield: wooden planks in an iron rim, iron boss in the middle
    let t = it(SHIELD);
    let shape = |x: f32, y: f32| poly(x, y, &[(5.5, 3.0), (26.5, 3.0), (26.5, 17.0), (16.0, 29.5), (5.5, 17.0)]);
    s.fill(t, shape, |x, y, d| if d > -2.0 { lit(IRON, x, y, d) } else { lit(if (x as i32 / 4) % 2 == 0 { WOOD } else { c(126, 86, 50) }, x, y, d) });
    s.fill(t, |x, y| circle(x, y, 16.0, 14.0, 3.2), |x, y, d| lit(c(210, 212, 222), x, y, d));
    s.outline(t, K);

    // 19 crossbow: wooden stock, a curved bow across its front end, and the string pulled back
    let t = it(CROSSBOW);
    s.fill(t, |x, y| seg(x, y, (5.0, 27.0), (24.0, 8.0), 1.9), |x, y, d| lit(WOOD, x, y, d));
    let (bx, by, br) = (12.0f32, 20.0f32, 12.0f32);
    let (a0, a1) = (-100f32.to_radians(), 10f32.to_radians());
    s.fill(t, |x, y| { let a = (y - by).atan2(x - bx); if a < a0 || a > a1 { 1.0 } else { circle(x, y, bx, by, br).abs() - 1.5 } }, |x, y, d| lit(c(92, 64, 40), x, y, d));
    let (e0, e1) = ((bx + br * a0.cos(), by + br * a0.sin()), (bx + br * a1.cos(), by + br * a1.sin()));
    s.fill(t, |x, y| seg(x, y, e0, (14.0, 18.0), 0.45).min(seg(x, y, e1, (14.0, 18.0), 0.45)), |_, _, _| c(232, 230, 220));
    s.fill(t, |x, y| circle(x, y, 18.0, 14.0, 1.8), |x, y, d| lit(IRON, x, y, d));
    s.outline(t, K);

    // 20 arrow: thin shaft, steel head, white feathers
    let t = it(ARROW);
    s.fill(t, |x, y| seg(x, y, (6.0, 26.0), (23.0, 9.0), 0.8), |x, y, d| lit(WOOD, x, y, d));
    s.fill(t, |x, y| poly(x, y, &[(20.0, 8.0), (28.5, 3.5), (24.0, 12.0)]), |x, y, d| lit(IRON, x, y, d));
    s.fill(t, |x, y| poly(x, y, &[(5.0, 21.0), (10.0, 22.5), (9.5, 26.0), (4.0, 25.0)]).min(poly(x, y, &[(11.0, 27.0), (9.5, 22.5), (6.0, 22.0), (7.0, 28.0)])), |_, _, _| c(240, 240, 240));
    s.outline(t, K);

    // 22/23 bucket with and without water: shiny metal pail and handle
    for (id, inside) in [(WATER_BUCKET, c(56, 110, 222)), (BUCKET, c(70, 70, 82))] {
        let t = it(id);
        s.fill(t, |x, y| { let r = circle(x, y, 16.0, 13.0, 0.0); if y > 13.0 { 1.0 } else { (r - 11.0).abs() - 0.8 } }, |_, _, _| c(150, 150, 160));
        s.fill(t, |x, y| poly(x, y, &[(5.0, 12.0), (27.0, 12.0), (24.0, 28.0), (8.0, 28.0)]), |x, y, d| { let band = (y - 15.5).abs() < 0.8 || (y - 25.0).abs() < 0.8; lit(if band { c(120, 120, 132) } else { IRON }, x, y, d) });
        s.fill(t, |x, y| ellipse(x, y, 16.0, 12.5, 10.0, 2.4), |_, _, _| inside);
        s.outline(t, K);
    }
}

/// Your own skin (from the skin maker) lives SKIN_OFF tiles after the shared one the bots use.
pub const SKIN_OFF: u32 = 64;
pub type Rgb = (i32, i32, i32);
#[derive(Clone, Copy)]
pub struct Skin { pub skin: Rgb, pub hair: Rgb, pub eyes: Rgb, pub shirt: Rgb, pub pants: Rgb, pub shoes: Rgb, pub style: u32 }
pub const DEFAULT_SKIN: Skin = Skin { skin: (206, 156, 124), hair: (70, 48, 32), eyes: (46, 76, 150), shirt: (236, 236, 236), pants: (60, 64, 92), shoes: (48, 44, 50), style: 0 };
fn sc(k: Rgb, f: f32) -> C { c((k.0 as f32 * f) as i32, (k.1 as f32 * f) as i32, (k.2 as f32 * f) as i32) }

/// Skin, face, hair, shirt, sleeves, trousers and shoes. style: 0 short hair, 1 long hair, 2 buzz cut.
pub fn body(s: &mut Sheet, o: u32, k: &Skin) {
    let t = TS;
    let (skin, face, hair_t, side, back) = (T_SKIN + o, T_FACE + o, T_HAIR + o, T_HEAD_SIDE + o, T_HEAD_BACK + o);
    s.noise(skin, k.skin, 5, 111);
    for y in 0..t { for x in 0..t { let p = s.get(skin, x, y); s.put(face, x, y, p); s.put(side, x, y, p); } }
    for y in 0..t { for x in 0..t {
        let n = (hashf(x, y / 2, 3, 1) * 16.0) as i32 - 8;
        let base = if k.style == 2 { (k.skin.0 * 3 / 4 + k.hair.0 / 4, k.skin.1 * 3 / 4 + k.hair.1 / 4, k.skin.2 * 3 / 4 + k.hair.2 / 4) } else { k.hair };
        let hair = c(base.0 + n, base.1 + n, base.2 + n);
        s.put(hair_t, x, y, hair);
        if k.style == 2 { continue; }
        let fringe = 7 + (hash3(x / 3, 0, 0, 2) % 3) as i32;
        let long = k.style == 1;
        if y < fringe || (y < if long { 26 } else { 12 } && (x < 3 || x > 28)) { s.put(face, x, y, hair); }
        if y < 10 || (y < if long { 28 } else { 16 } && x > 19) { s.put(side, x, y, hair); }
        s.put(back, x, y, if y < 24 || long { hair } else { s.get(skin, x, y) });
    }}
    if k.style == 2 { for y in 0..t { for x in 0..t { let p = s.get(skin, x, y); s.put(back, x, y, if y < 6 { s.get(hair_t, x, y) } else { p }); } } }
    for ex in [9.0f32, 23.0] {
        s.fill(face, |x, y| ellipse(x, y, ex, 17.0, 3.0, 2.0), |_, _, _| c(250, 250, 250));
        s.fill(face, |x, y| circle(x, y, ex + if ex < 16.0 { 0.8 } else { -0.8 }, 17.0, 1.5), |_, _, _| c(k.eyes.0, k.eyes.1, k.eyes.2));
        s.fill(face, |x, y| seg(x, y, (ex - 3.0, 13.0), (ex + 3.0, 13.0), 0.7), |_, _, _| sc(k.hair, 1.1));
    }
    s.fill(face, |x, y| seg(x, y, (12.5, 25.0), (19.5, 25.0), 0.8), |_, _, _| c(k.skin.0 * 73 / 100, k.skin.1 * 59 / 100, k.skin.2 * 63 / 100));
    s.fill(face, |x, y| seg(x, y, (16.0, 18.0), (16.5, 21.5), 0.8), |_, _, _| sc(k.skin, 0.9));
    // the shared shirt is near-white so the team colour tints it
    let (shirt, sleeve, pants, shoes) = (T_SHIRT + o, T_SLEEVE + o, T_PANTS + o, T_SHOES + o);
    s.noise(shirt, k.shirt, 6, 121);
    s.fill(shirt, |x, y| ellipse(x, y, 16.0, 0.0, 6.0, 3.5), |_, _, _| sc(k.shirt, 0.83));
    for y in 0..t { for x in 0..t { let p = if y < 12 { s.get(shirt, x, y) } else { s.get(skin, x, y) }; s.put(sleeve, x, y, if y == 11 { sc(k.shirt, 0.85) } else { p }); } }
    s.noise(pants, k.pants, 6, 131);
    for y in 0..t { if y % 9 == 0 { for x in 0..t { s.put(pants, x, y, sc(k.pants, 0.87)); } } }
    s.noise(shoes, k.shoes, 5, 141);
}

fn people(s: &mut Sheet) {
    let t = TS;
    body(s, 0, &DEFAULT_SKIN);
    body(s, SKIN_OFF, &Skin { shirt: (60, 130, 224), ..DEFAULT_SKIN });
    // netherite plate: dark metal with a rim and rivets; the helmet front has an eye slit
    for y in 0..t { for x in 0..t {
        let n = (hashf(x, y, 0, 151) * 12.0) as i32 - 6;
        let edge = x < 2 || y < 2 || x > 29 || y > 29;
        let hi = x < 4 || y < 4;
        let col = if edge { c(48, 42, 58) } else if hi { c(110 + n, 100 + n, 124 + n) } else { c(82 + n, 74 + n, 96 + n) };
        s.put(T_ARMOR, x, y, col);
        s.put(T_HELM_FRONT, x, y, if (13..18).contains(&y) && (4..28).contains(&x) && !(14..18).contains(&x) { c(24, 20, 30) } else { col });
    }}
    for (rx, ry) in [(6.0f32, 6.0f32), (26.0, 6.0), (6.0, 26.0), (26.0, 26.0)] { s.fill(T_ARMOR, |x, y| circle(x, y, rx, ry, 1.2), |_, _, _| c(170, 150, 200)); }
    // wings: pale membrane with ribs
    for y in 0..t { for x in 0..t {
        let a = if x as f32 > 4.0 + y as f32 * 0.6 { 255 } else { 0 };
        let n = (hashf(x, y, 0, 161) * 14.0) as i32;
        let col = if y % 9 == 0 { c(150, 146, 166) } else { c(206 + n / 2, 204 + n / 2, 220 + n / 2) };
        s.put(T_WINGS, x, y, (col.0, col.1, col.2, a));
    }}
    // particles: plain white, a soft star, a round puff, a ring
    for y in 0..t { for x in 0..t { s.put(T_WHITE, x, y, (255, 255, 255, 255)); } }
    s.fill(T_STAR, |x, y| { let (u, v) = ((x - 16.0).abs(), (y - 16.0).abs()); (u.min(v) - 1.6 + (u.max(v) / 16.0) * 1.4).max(u.max(v) - 15.0) }, |_, _, _| c(255, 255, 255));
    s.fill(T_PUFF, |x, y| circle(x, y, 16.0, 16.0, 14.0), |_, _, _| c(255, 255, 255));
    s.fill(T_RING, |x, y| circle(x, y, 16.0, 16.0, 13.5).abs() - 2.0, |_, _, _| c(255, 255, 255));
}
